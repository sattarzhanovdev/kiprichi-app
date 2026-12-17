from urllib.parse import urlsplit

from rest_framework import serializers

from apps.accounts.services import role_label
from apps.core.models import AttributeDefinition, tr
from apps.core.utils import abs_url, lang_of, person_photo

from .models import Comment, Complex, Layout, Listing, Media, Property, Reel
from .services import usd_rate


def _req(ctx):
    return ctx.get("request")


def media_url(request, item):
    """public_media хранит абсолютные/относительные url; приводим к абсолютным."""
    u = item.get("url")
    if u and not u.startswith("http"):
        u = abs_url(request, u)
    p = item.get("poster")
    if p and not p.startswith("http"):
        p = abs_url(request, p)
    return {**item, "url": u, "poster": p}


def preview_url(request, url, size):
    if not url:
        return url
    parsed = urlsplit(url)
    if not parsed.path.startswith("/media/") or parsed.query or parsed.fragment:
        return url
    if request is None or parsed.netloc != urlsplit(abs_url(request, "/media/")).netloc:
        return url
    return f"{url}?preview={size}"


def author_block(listing, request):
    pro = listing.author_pro
    org = listing.organization
    if pro:
        name = pro.full_name or listing.author.name
        photo = person_photo(request, pro)
        subtitle = role_label(pro) + (f" · {org.name}" if org else "")
        pro_id = str(pro.id)
    else:
        name = listing.snapshot.get("contact_name") or listing.author.name or "Собственник"
        photo, subtitle, pro_id = person_photo(request, account=listing.author), "Собственник", None
    initials = "".join(p[0] for p in name.split()[:2]).upper() if name else "?"
    names = listing.coauthors.filter(membership__status="ACTIVE", membership__account__is_active=True,
                                     membership__account__is_blocked=False).values_list("membership__account__name", flat=True)
    return {"name": name, "photo": photo, "initials": initials, "type": listing.author_type,
            "coauthors": [name for name in names if name],
            "type_label": {"OWNER": "Собственник", "REALTOR": "Риелтор", "AGENCY": "Агентство",
                           "DEVELOPER": "Застройщик"}.get(listing.author_type, ""),
            "subtitle": subtitle, "verified": listing.is_verified, "pro_id": pro_id,
            "organization": org.name if org else None,
            "rating": float(pro.rating) if pro else None,
            "reviews_count": pro.reviews_count if pro else 0,
            "since": (pro.account.date_joined if pro else listing.author.date_joined).date()}


def whatsapp_allowed(account):
    """Настройка «Доступ к WhatsApp»: владелец может скрыть WhatsApp у всех своих объявлений."""
    return bool((account.settings or {}).get("whatsapp_access", True))


class ListingCardSerializer(serializers.ModelSerializer):
    """Карточка в списке (ListingCard, раздел 6.4)."""
    photos = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()
    district_name = serializers.SerializerMethodField()
    is_favorite = serializers.SerializerMethodField()
    is_promoted = serializers.BooleanField(read_only=True)
    price_kgs = serializers.SerializerMethodField()
    author_type_label = serializers.SerializerMethodField()
    category_code = serializers.CharField(source="category.code", default=None)
    price_dropped = serializers.SerializerMethodField()

    class Meta:
        model = Listing
        fields = ["id", "title", "price", "currency", "price_usd", "price_kgs", "price_m2_usd", "area", "rooms",
                  "floor", "floors_total", "deal_type", "category_code", "address", "district_name", "photos",
                  "is_favorite", "is_promoted", "is_verified", "author_type", "author_type_label", "has_video",
                  "lat", "lng", "published_at", "status", "price_dropped"]

    def get_photos(self, obj):
        req = _req(self.context)
        return [
            preview_url(req, media_url(req, m)["url"], "card") if m.get("kind") == "photo" else media_url(req, m)["url"]
            for m in obj.public_media if m.get("kind") in ("photo", "plan")
        ][:6]

    def get_address(self, obj):
        return obj.snapshot.get("address", "")

    def get_district_name(self, obj):
        return obj.district.name(lang_of(_req(self.context))) if obj.district else None

    def get_is_favorite(self, obj):
        favs = self.context.get("fav_ids")
        return str(obj.id) in favs if favs is not None else False

    def get_price_kgs(self, obj):
        return int(obj.price_usd * usd_rate())

    def get_author_type_label(self, obj):
        return {"OWNER": "Собственник", "REALTOR": "Риелтор", "AGENCY": "Агентство",
                "DEVELOPER": "Застройщик"}.get(obj.author_type, "")

    def get_price_dropped(self, obj):
        last = obj.price_history.order_by("-created_at").first() if obj.pk else None
        return bool(last and last.new_price < last.old_price)


class ListingDetailSerializer(ListingCardSerializer):
    media = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    characteristics = serializers.SerializerMethodField()
    key_params = serializers.SerializerMethodField()
    author = serializers.SerializerMethodField()
    complex = serializers.SerializerMethodField()
    city_name = serializers.SerializerMethodField()
    channels = serializers.SerializerMethodField()
    is_own = serializers.SerializerMethodField()
    has_report = serializers.SerializerMethodField()
    bargain = serializers.SerializerMethodField()
    location_approximate = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta(ListingCardSerializer.Meta):
        fields = ListingCardSerializer.Meta.fields + [
            "media", "description", "characteristics", "key_params", "author", "complex", "city_name", "channels",
            "views_count", "updated_at", "is_own", "has_report", "bargain", "property_id", "location_approximate",
            "comments_count"]

    def get_media(self, obj):
        req = _req(self.context)
        items = [media_url(req, item) for item in obj.public_media]
        for item in items:
            if item.get("kind") == "photo":
                item["preview_url"] = preview_url(req, item["url"], "detail")
        return items

    def get_description(self, obj):
        return obj.snapshot.get("description", "")

    def get_bargain(self, obj):
        return obj.snapshot.get("bargain", False)

    def _defs(self, obj):
        if not hasattr(self, "_defs_cache"):
            self._defs_cache = list(AttributeDefinition.objects.filter(category_id=obj.category_id)
                                    .prefetch_related("options"))
        return self._defs_cache

    def _value(self, d, v, lang):
        if d.type == "enum":
            o = next((o for o in d.options.all() if o.code == v), None)
            return tr(o.names, lang) if o else v
        if d.type == "multienum":
            opts = {o.code: tr(o.names, lang) for o in d.options.all()}
            return ", ".join(opts.get(x, x) for x in (v or []))
        if d.type == "bool":
            return "Да" if v else "Нет"
        return f"{v}{' ' + d.unit if d.unit else ''}"

    def get_characteristics(self, obj):
        lang = lang_of(_req(self.context))
        attrs = obj.snapshot.get("attributes", {})
        return [{"code": d.code, "label": tr(d.names, lang), "value": self._value(d, attrs[d.code], lang)}
                for d in self._defs(obj) if d.public and attrs.get(d.code) not in (None, "", [])]

    def get_key_params(self, obj):
        """Ключевые параметры плитками: 64 м² · 5/9 · Кирпич · 2021 (как в макете C-10)."""
        lang = lang_of(_req(self.context))
        a = obj.snapshot.get("attributes", {})
        out = []
        if a.get("area_total"):
            out.append({"value": f"{a['area_total']} м²", "label": "Общая"})
        elif a.get("land_area"):
            out.append({"value": f"{a['land_area']} сот.", "label": "Участок"})
        if a.get("floor") and a.get("floors_total"):
            out.append({"value": f"{a['floor']} / {a['floors_total']}", "label": "Этаж"})
        elif a.get("rooms"):
            out.append({"value": str(a["rooms"]), "label": "Комнат"})
        bt = next((d for d in self._defs(obj) if d.code == "building_type"), None)
        if bt and a.get("building_type"):
            out.append({"value": self._value(bt, a["building_type"], lang), "label": "Дом"})
        if a.get("year_built"):
            out.append({"value": str(a["year_built"]), "label": "Год"})
        return out[:4]

    def get_author(self, obj):
        return author_block(obj, _req(self.context))

    def get_complex(self, obj):
        return {"id": str(obj.complex.id), "name": obj.complex.name} if obj.complex else None

    def get_location_approximate(self, obj):
        if "location_approximate" in obj.snapshot:
            return bool(obj.snapshot["location_approximate"])
        return obj.property.hide_exact_address

    def get_city_name(self, obj):
        return obj.city.name(lang_of(_req(self.context))) if obj.city else None

    def get_channels(self, obj):
        channels = obj.channels or ["call"]
        if not whatsapp_allowed(obj.author):
            channels = [c for c in channels if c != "whatsapp"]
        return channels

    def get_comments_count(self, obj):
        return obj.comments.filter(status="PUBLISHED").count()

    def get_is_own(self, obj):
        req = _req(self.context)
        return bool(req and req.user.is_authenticated and req.user.id == obj.author_id)

    def get_has_report(self, obj):
        req = _req(self.context)
        if not (req and req.user.is_authenticated):
            return False
        from apps.billing.services import has_report

        return has_report(req.user, obj.id)


class MediaSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    poster_url = serializers.SerializerMethodField()

    class Meta:
        model = Media
        fields = ["id", "kind", "status", "url", "poster_url", "width", "height", "duration", "sort", "is_cover", "mime",
                  "size"]

    def get_url(self, obj):
        return abs_url(_req(self.context), obj.file.url) if obj.file else None

    def get_poster_url(self, obj):
        return abs_url(_req(self.context), obj.poster.url) if obj.poster else None


class PropertySerializer(serializers.ModelSerializer):
    """CRM-объект (владельцу — со всеми внутренними полями)."""
    media = serializers.SerializerMethodField()
    listing = serializers.SerializerMethodField()
    category_code = serializers.SlugRelatedField(source="category", slug_field="code", read_only=True)
    category_name = serializers.SerializerMethodField()
    district_name = serializers.CharField(source="district.name_ru", read_only=True, default=None)
    city_name = serializers.CharField(source="city.name_ru", read_only=True, default=None)
    responsible_name = serializers.CharField(source="responsible.name", read_only=True, default=None)
    leads_count = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = ["id", "category", "category_code", "category_name", "deal_type", "city", "city_name", "district",
                  "district_name", "complex", "address", "lat", "lng", "hide_exact_address", "attributes", "price",
                  "currency", "bargain", "title", "description", "business_status", "contact_name", "contact_phone",
                  "channels", "telegram", "owner_name", "owner_phone", "commission", "source", "exclusive",
                  "contract_until", "internal_notes", "tags", "completeness_pct", "responsible", "responsible_name",
                  "media", "listing", "leads_count", "created_at", "updated_at"]
        read_only_fields = ["completeness_pct", "created_at", "updated_at"]

    def get_media(self, obj):
        return MediaSerializer(obj.media.exclude(status="FAILED"), many=True, context=self.context).data

    def get_listing(self, obj):
        lst = getattr(obj, "listing", None)
        if not lst:
            return None
        return {"id": str(lst.id), "status": lst.status, "version": lst.version, "published_at": lst.published_at,
                "expires_at": lst.expires_at, "rejection_comment": lst.rejection_comment,
                "rejection_reason": tr(lst.rejection_reason.names) if lst.rejection_reason else None,
                "views_count": lst.views_count, "favorites_count": lst.favorites_count,
                "is_promoted": lst.is_promoted, "show_in_reels": lst.show_in_reels, "contact_mode": lst.contact_mode,
                "raised_at": lst.raised_at, "promoted_until": lst.promoted_until,
                "closing_source": lst.closing_source if not isinstance(self, PublicPropertySerializer) else {},
                "can_edit_coauthors": bool(_req(self.context) and _req(self.context).user.id == lst.author_id)}

    def get_category_name(self, obj):
        return tr(obj.category.names) if obj.category else None

    def get_leads_count(self, obj):
        return obj.lead_set.count() if hasattr(obj, "lead_set") else 0


class PublicPropertySerializer(PropertySerializer):
    """Для сотрудников без прав на внутренние поля / совместного доступа: без INTERNAL_FIELDS."""

    class Meta(PropertySerializer.Meta):
        fields = [f for f in PropertySerializer.Meta.fields if f not in Property.INTERNAL_FIELDS]


class ComplexSerializer(serializers.ModelSerializer):
    cover_url = serializers.SerializerMethodField()
    district_name = serializers.CharField(source="district.name_ru", default=None, read_only=True)
    developer = serializers.CharField(source="organization.name", default=None, read_only=True)
    layouts = serializers.SerializerMethodField()
    listings_count = serializers.SerializerMethodField()
    area_range = serializers.SerializerMethodField()
    floors_max = serializers.SerializerMethodField()
    buildings_count = serializers.SerializerMethodField()

    class Meta:
        model = Complex
        fields = ["id", "name", "address", "district_name", "lat", "lng", "klass", "description", "infrastructure",
                  "cover_url", "deadline", "price_m2_from", "developer", "layouts", "listings_count", "status",
                  "area_range", "floors_max", "buildings_count"]

    def get_cover_url(self, obj):
        return abs_url(_req(self.context), obj.cover.url) if obj.cover else None

    def get_layouts(self, obj):
        if not self.context.get("with_layouts"):
            return None
        req = _req(self.context)
        return [{"id": str(l.id), "rooms": l.rooms, "area_total": l.area_total, "area_living": l.area_living,
                 "area_kitchen": l.area_kitchen, "finishing": l.finishing, "price_from": l.price_from,
                 "units_free": l.units_free, "scheme_url": abs_url(req, l.scheme.url) if l.scheme else None}
                for l in obj.layouts.all()]

    def get_area_range(self, obj):
        areas = [l.area_total for l in obj.layouts.all() if l.area_total]
        return [min(areas), max(areas)] if areas else None

    def get_floors_max(self, obj):
        return max((b.floors for b in obj.buildings.all()), default=None)

    def get_buildings_count(self, obj):
        return len(obj.buildings.all())

    def get_listings_count(self, obj):
        return obj.listings.filter(status="PUBLISHED").count()


class ReelSerializer(serializers.ModelSerializer):
    video_url = serializers.SerializerMethodField()
    poster_url = serializers.SerializerMethodField()
    kind = serializers.CharField(source="media.kind")
    duration = serializers.FloatField(source="media.duration", read_only=True, default=None)
    author = serializers.SerializerMethodField()
    listing = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = Reel
        fields = ["id", "caption", "kind", "video_url", "poster_url", "author", "listing", "views", "saves",
                  "likes", "is_liked", "status", "rejection_comment", "created_at", "is_saved", "duration",
                  "comments_count"]

    def get_video_url(self, obj):
        m = obj.media
        return abs_url(_req(self.context), m.file.url) if m.file else None

    def get_poster_url(self, obj):
        m = obj.media
        if m.poster:
            return abs_url(_req(self.context), m.poster.url)
        return abs_url(_req(self.context), m.file.url) if m.kind == "photo" and m.file else None

    def get_author(self, obj):
        pro = obj.author_pro
        name = pro.full_name if pro else obj.author.name
        return {"name": name, "pro_id": str(pro.id) if pro else None,
                "initials": "".join(p[0] for p in (name or "?").split()[:2]).upper(),
                "subtitle": role_label(pro) if pro else "Собственник",
                "photo": person_photo(_req(self.context), pro, None if pro else obj.author)}

    def get_listing(self, obj):
        l = obj.listing
        if not l:
            return None
        return {"id": str(l.id), "title": l.title, "price": l.price, "currency": l.currency,
                "address": l.snapshot.get("address", "")}

    def get_comments_count(self, obj):
        return obj.comments.filter(status="PUBLISHED").count()

    def get_is_liked(self, obj):
        liked = self.context.get("liked_reels")
        return bool(liked is not None and str(obj.id) in liked)

    def get_is_saved(self, obj):
        favs = self.context.get("fav_ids")
        return bool(obj.listing_id and favs is not None and str(obj.listing_id) in favs)


class CommentSerializer(serializers.ModelSerializer):
    """Публичный вид комментария: имя и фото автора, без телефона."""
    author = serializers.SerializerMethodField()
    is_own = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "text", "author", "is_own", "can_delete", "created_at"]

    def get_author(self, obj):
        a = obj.author
        name = a.name or "Пользователь"
        return {"name": name, "initials": "".join(p[0] for p in name.split()[:2]).upper(),
                "photo": person_photo(_req(self.context), None, a),
                "is_author": a.id == self.context.get("owner_id")}

    def get_is_own(self, obj):
        user = _req(self.context).user
        return user.is_authenticated and obj.author_id == user.id

    def get_can_delete(self, obj):
        user = _req(self.context).user
        return user.is_authenticated and user.id in (obj.author_id, self.context.get("owner_id"))
