import io
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse
from django.utils import timezone
from PIL import Image
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import RoleProfile, Workspace
from apps.accounts.services import role_label
from apps.core.models import ConfigKey, ContentBlock, Dictionary, tr
from apps.core.pagination import CursorPagination
from apps.core.permissions import B2BAccess, IsAuthenticatedActive, org_perm, require_org_perm
from apps.core.utils import ApiError, abs_url, audit, idempotent, lang_of, notify, person_photo

from . import services
from .models import (Comment, Complaint, Complex, ComplexRequest, ContactEvent, Favorite, Listing, ListingEvent, Media,
                     PriceHistory, Property, PropertyHistory, Reel, SavedSearch, ViewHistory)
from .serializers import (CommentSerializer, ComplexSerializer, ListingCardSerializer, ListingDetailSerializer, MediaSerializer,
                          PropertySerializer, PublicPropertySerializer, ReelSerializer, whatsapp_allowed)


def fav_ids(request):
    if request.user.is_authenticated:
        return set(str(x) for x in Favorite.objects.filter(account=request.user, listing__isnull=False)
                   .values_list("listing_id", flat=True))
    return set()


def ctx(request):
    from .models import ReelLike

    liked = set(str(x) for x in ReelLike.objects.filter(account=request.user).values_list("reel_id", flat=True)) \
        if request.user.is_authenticated else set()
    return {"request": request, "fav_ids": fav_ids(request), "liked_reels": liked}


def paginate(request, qs, serializer_cls, context=None, view=None):
    p = CursorPagination()
    page = p.paginate_queryset(qs, request, view)
    return p, page, p.get_paginated_response(serializer_cls(page, many=True, context=context or {"request": request}).data)


# ===================== Каталог (публичный) =====================
class CatalogList(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = services.search_filter(services.visible_listings(), request.query_params)
        p, page, resp = paginate(request, qs, ListingCardSerializer, ctx(request), self)
        # показы для статистики (без автора)
        ListingEvent.objects.bulk_create([ListingEvent(listing=l, kind="impression",
                                                       account=request.user if request.user.is_authenticated else None)
                                          for l in page if not (request.user.is_authenticated and l.author_id == request.user.id)])
        return resp


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog_count(request):
    return Response({"count": services.search_filter(services.visible_listings(), request.query_params).count()})


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog_map(request):
    qs = services.search_filter(services.visible_listings(), request.query_params).filter(lat__isnull=False, lng__isnull=False)[:500]
    return Response([{"id": l.id, "lat": l.lat, "lng": l.lng, "price": l.price, "currency": l.currency,
                      "price_usd": l.price_usd, "title": l.title} for l in qs])


class CatalogDetail(APIView):
    permission_classes = [AllowAny]

    def get(self, request, pk):
        listing = Listing.objects.select_related("city", "district", "category", "author_pro", "organization",
                                                 "author", "complex", "property").filter(pk=pk).first()
        if not listing:
            raise ApiError("not_found", "Объявление не найдено", 404)
        own = request.user.is_authenticated and listing.author_id == request.user.id
        if listing.status != "PUBLISHED" and not own:
            if listing.status in ("ARCHIVED", "PAUSED"):
                data = {"id": listing.id, "status": "inactive", "title": listing.title,
                        "message": "Объявление больше не актуально"}
                return Response(data)
            raise ApiError("listing_unavailable", "Объявление недоступно", 404)
        services.record_event(listing, "view", request.user)
        if request.user.is_authenticated and not own:
            ViewHistory.objects.update_or_create(account=request.user, listing=listing,
                                                 defaults={"viewed_at": timezone.now()})
        return Response(ListingDetailSerializer(listing, context=ctx(request)).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog_similar(request, pk):
    l = Listing.objects.filter(pk=pk).first()
    if not l:
        raise ApiError("not_found", "Не найдено", 404)
    qs = services.visible_listings().filter(category_id=l.category_id, deal_type=l.deal_type, city_id=l.city_id) \
        .exclude(pk=l.pk)
    if l.price_usd:
        qs = qs.filter(price_usd__gte=l.price_usd * Decimal("0.7"), price_usd__lte=l.price_usd * Decimal("1.3"))
    if l.rooms:
        qs = qs.filter(rooms__in=[l.rooms - 1, l.rooms, l.rooms + 1])
    return Response(ListingCardSerializer(qs.order_by("-published_at")[:10], many=True, context=ctx(request)).data)


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog_price_history(request, pk):
    return Response([{"date": p.created_at, "old_price": p.old_price, "new_price": p.new_price, "currency": p.currency}
                     for p in PriceHistory.objects.filter(listing_id=pk).order_by("created_at")])


class ContactEventView(APIView):
    """C-12: событие контакта. С согласием — лид у автора (правило 11.3)."""
    permission_classes = [AllowAny]

    def post(self, request, pk):
        listing = Listing.objects.filter(pk=pk, status="PUBLISHED").select_related("property", "author").first()
        if not listing:
            raise ApiError("not_found", "Объявление не найдено", 404)
        kind = request.data.get("kind", "call_click")
        consent = bool(request.data.get("consent_transfer"))
        user = request.user if request.user.is_authenticated else None
        show_guest = ConfigKey.get("show_phone_to_guest", False)
        if kind == "reveal_phone" and not user and not show_guest:
            raise ApiError("not_authenticated", "Войдите, чтобы увидеть номер", 401)
        if consent and not user:
            raise ApiError("not_authenticated", "Войдите, чтобы передать контакт", 401)
        if user and user.id == listing.author_id:
            raise ApiError("own_listing", "Это ваше объявление", 422)
        if kind == "whatsapp_click" and not whatsapp_allowed(listing.author):
            raise ApiError("channel_unavailable", "Автор отключил связь через WhatsApp", 422)
        lead = None
        if consent:
            from apps.crm.services import lead_from_contact_event

            lead = lead_from_contact_event(listing, user, kind)
            from apps.rewards.services import track

            track(user, "contact_author")
        ContactEvent.objects.create(listing=listing, account=user, kind=kind, consent_given=consent, lead=lead)
        services.record_event(listing, kind, user)
        p = listing.property
        phone = p.contact_phone or listing.author.phone
        if listing.author_pro and listing.contact_mode == "SELF":
            phone = listing.author_pro.public_phone or phone
        url = f"https://kirpichi.kg/listing/{listing.id}"
        text = f"Здравствуйте! Нашёл ваше объявление в Кирпичах: {url}"
        return Response({
            "phone": phone, "lead_created": bool(lead),
            "whatsapp_url": f"https://wa.me/{phone.lstrip('+')}?text={text}" if whatsapp_allowed(listing.author) else None,
            "telegram_url": f"https://t.me/{p.telegram or (listing.author_pro.telegram if listing.author_pro else '')}".rstrip("/"),
            "share_text": text,
        })


@api_view(["GET"])
@permission_classes([AllowAny])
def catalog_home(request):
    """C-01: блоки главной. Порядок и видимость — из ContentBlock (HOME_BLOCK)."""
    city = request.query_params.get("city")
    base = services.visible_listings()
    if city:
        base = base.filter(city_id=city)
    c = ctx(request)
    blocks = []
    configured = list(ContentBlock.objects.filter(kind="HOME_BLOCK", is_active=True).order_by("sort"))
    codes = [b.code for b in configured] or ["reels", "new", "complexes", "realtor_banner", "quests_banner"]
    titles = {b.code: tr(b.title, lang_of(request)) for b in configured}
    for code in codes:
        if code == "reels":
            reels = Reel.objects.filter(status="PUBLISHED").select_related("media", "author_pro", "listing", "author")
            if city:
                reels = reels.filter(Q(city_id=city) | Q(city__isnull=True))
            data = ReelSerializer(reels.order_by("-created_at")[:8], many=True, context=c).data
            if data:
                blocks.append({"type": "reels", "title": titles.get(code, "Reels рядом с вами"), "items": data})
        elif code == "new":
            qs = services.search_filter(base, {})[:10]
            blocks.append({"type": "listings", "code": "new", "title": titles.get(code, "Новые объекты"),
                           "items": ListingCardSerializer(qs, many=True, context=c).data})
        elif code == "complexes":
            cx = Complex.objects.filter(status="PUBLISHED")
            if city:
                cx = cx.filter(city_id=city)
            data = ComplexSerializer(cx[:8], many=True, context=c).data
            if data:
                blocks.append({"type": "complexes", "title": titles.get(code, "Новостройки"), "items": data})
        elif code == "realtor_banner":
            blocks.append({"type": "banner", "code": "realtor", "title": titles.get(code, "Персональный риелтор"),
                           "subtitle": "Опишите задачу — подберём специалиста", "action": "Найти"})
        elif code == "quests_banner" and request.user.is_authenticated:
            blocks.append({"type": "banner", "code": "quests", "title": titles.get(code, "Получите кирпичи"),
                           "subtitle": "Выполняйте задания и тратьте бонусы на продвижение", "action": "Задания"})
    if "deals" not in codes:
        deals = _deals_block(base, c)
        if deals:
            blocks.append(deals)
    return Response({"blocks": blocks})


def _deals_block(base, c, limit=5):
    """«Максимальная скидка»: объявления, где последняя смена цены — снижение, по величине скидки."""
    drops = {}
    rows = (PriceHistory.objects.filter(listing__in=base).order_by("listing_id", "-created_at")
            .values("listing_id", "old_price", "new_price")[:500])
    for r in rows:
        if r["listing_id"] in drops:
            continue
        drops[r["listing_id"]] = r
    best = sorted(((lid, r) for lid, r in drops.items() if r["old_price"] and r["new_price"] < r["old_price"]),
                  key=lambda x: (x[1]["old_price"] - x[1]["new_price"]) / x[1]["old_price"], reverse=True)[:limit]
    if not best:
        return None
    by_id = {str(x.id): x for x in base.filter(id__in=[lid for lid, _ in best])}
    items = []
    for lid, r in best:
        listing = by_id.get(str(lid))
        if not listing:
            continue
        item = ListingCardSerializer(listing, context=c).data
        item["old_price"] = str(r["old_price"])
        item["discount_pct"] = int(round((r["old_price"] - r["new_price"]) / r["old_price"] * 100))
        items.append(item)
    return {"type": "deals", "code": "deals", "kicker": "Выгодно сейчас", "title": "Максимальная скидка",
            "items": items} if items else None


# ===================== ЖК и профили =====================
@api_view(["GET"])
@permission_classes([AllowAny])
def complex_detail(request, pk):
    cx = Complex.objects.filter(pk=pk).first()
    if not cx:
        raise ApiError("not_found", "ЖК не найден", 404)
    data = ComplexSerializer(cx, context={"request": request, "with_layouts": True}).data
    data["listings"] = ListingCardSerializer(services.visible_listings().filter(complex=cx)[:20], many=True,
                                             context=ctx(request)).data
    return Response(data)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def complex_request(request, pk):
    """Заявка в отдел продаж застройщика → лид COMPLEX_FORM."""
    cx = Complex.objects.filter(pk=pk).select_related("organization").first()
    if not cx:
        raise ApiError("not_found", "ЖК не найден", 404)
    if not request.data.get("consent"):
        raise ApiError("consent_required", "Нужно согласие на передачу контакта", 400)
    from apps.accounts.models import Consent
    from apps.crm.services import create_lead, find_or_create_contact

    u = request.user
    req = ComplexRequest.objects.create(complex=cx, account=u, layout_id=request.data.get("layout") or None,
                                        name=request.data.get("name") or u.name, phone=u.phone,
                                        comment=request.data.get("comment", ""))
    if cx.organization_id:
        consent = Consent.objects.create(account=u, type="contact_transfer", source="C-14",
                                         payload={"complex_id": str(cx.id)})
        ws = Workspace.objects.get(organization=cx.organization)
        contact, _ = find_or_create_contact(ws, req.name, u.phone, account=u, source="COMPLEX_FORM", consent=consent)
        create_lead(ws, contact, "COMPLEX_FORM", consent=consent, summary=f"ЖК {cx.name}")
    return Response({"ok": True}, status=201)


@api_view(["GET"])
@permission_classes([AllowAny])
def pro_detail(request, pk):
    """C-41: публичный профиль специалиста."""
    pro = RoleProfile.objects.filter(pk=pk, status="APPROVED").select_related("account", "organization").first()
    if not pro:
        raise ApiError("not_found", "Профиль не найден", 404)
    listings = services.visible_listings().filter(Q(author_pro=pro) | Q(author=pro.account))
    reels = Reel.objects.filter(status="PUBLISHED", author=pro.account).select_related("media", "listing", "author_pro")
    is_fav = request.user.is_authenticated and Favorite.objects.filter(account=request.user, pro=pro).exists()
    return Response({
        "id": pro.id, "name": pro.full_name, "type": pro.type, "type_label": role_label(pro),
        "photo": person_photo(request, pro),
        "initials": "".join(p[0] for p in (pro.full_name or "?").split()[:2]).upper(),
        "organization": pro.organization.name if pro.organization else None,
        "experience_years": pro.experience_years, "specializations": pro.specializations, "about": pro.about,
        "districts": [d.name_ru for d in pro.districts.all()], "rating": float(pro.rating),
        "reviews_count": pro.reviews_count, "since": pro.account.date_joined.date(), "verified": True,
        "phone": pro.public_phone, "whatsapp": pro.whatsapp, "telegram": pro.telegram,
        "listings_count": listings.count(), "is_favorite": is_fav,
        # «Продано: N объектов» в профиле — закрытые сделки (продано или сдано).
        "sold_count": Listing.objects.filter(Q(author_pro=pro) | Q(author=pro.account),
                                             property__business_status__in=["SOLD", "RENTED"]).count(),
        "listings": ListingCardSerializer(listings[:20], many=True, context=ctx(request)).data,
        "reels": ReelSerializer(reels[:12], many=True, context=ctx(request)).data,
    })


# ===================== Reels =====================
@api_view(["GET"])
@permission_classes([AllowAny])
def reels_feed(request):
    tab = request.query_params.get("tab", "for_you")
    qs = Reel.objects.filter(status="PUBLISHED").select_related("media", "author_pro", "listing", "author")
    city = request.query_params.get("city")
    if tab == "nearby" and city:
        qs = qs.filter(city_id=city)
    elif tab == "new_buildings":
        qs = qs.filter(is_new_building=True)
    if request.query_params.get("start"):
        start = Reel.objects.filter(pk=request.query_params["start"]).first()
        if start and not request.query_params.get("cursor"):
            rest = list(qs.exclude(pk=start.pk).order_by("-created_at")[:19])
            return Response({"results": ReelSerializer([start] + rest, many=True, context=ctx(request)).data,
                             "next": CursorPagination()._encode(20), "previous": None})
    qs = qs.order_by("-created_at")
    return paginate(request, qs, ReelSerializer, ctx(request))[2]


@api_view(["POST"])
@permission_classes([AllowAny])
def reel_event(request, pk):
    kind = request.data.get("kind", "view")
    field = {"view": "views", "save": "saves", "to_card": "clicks"}.get(kind)
    if field:
        from django.db.models import F

        Reel.objects.filter(pk=pk).update(**{field: F(field) + 1})
    from apps.core.models import AnalyticsEvent

    AnalyticsEvent.objects.create(event=f"reels_{kind}", entity=str(pk), at=timezone.now(),
                                  account=request.user if request.user.is_authenticated else None,
                                  props={"pct": request.data.get("pct")})
    return Response({"ok": True})


# ===================== Жалобы =====================
@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def complaints(request):
    t = request.data.get("target_type")
    target_id = request.data.get("target_id")
    reason = Dictionary.objects.filter(kind="complaint_reason", code=request.data.get("reason")).first() or \
        Dictionary.objects.filter(kind="complaint_reason", id=request.data.get("reason") or None).first()
    if t not in ("listing", "reel", "profile", "comment") or not reason:
        raise ApiError("validation_error", "Выберите причину жалобы", 400)
    kw = {"listing": {"listing_id": target_id}, "reel": {"reel_id": target_id}, "profile": {"pro_id": target_id},
          "comment": {"content_comment_id": target_id}}[t]
    if t == "comment" and not Comment.objects.filter(pk=target_id, status="PUBLISHED").exists():
        raise ApiError("not_found", "Комментарий не найден", 404)
    if Complaint.objects.filter(author=request.user, target_type=t, status__in=["NEW", "IN_PROGRESS"], **kw).exists():
        raise ApiError("conflict", "Вы уже отправили жалобу, она на рассмотрении", 409)
    c = Complaint.objects.create(author=request.user, target_type=t, reason=reason,
                                 comment=request.data.get("comment", "")[:2000], **kw)
    return Response({"id": c.id, "status": c.status}, status=201)


# ===================== Комментарии =====================
COMMENTS_PER_MINUTE = 5


class CommentsView(APIView):
    """Комментарии под Reels и объявлениями: читают все, пишут вошедшие."""
    kind = None  # reel / listing

    def get_permissions(self):
        return [AllowAny()] if self.request.method == "GET" else [IsAuthenticatedActive()]

    def target(self, pk):
        obj = {"reel": Reel, "listing": Listing}[self.kind].objects.filter(pk=pk, status="PUBLISHED").first()
        if not obj:
            raise ApiError("not_found", "Публикация не найдена", 404)
        return obj

    def get(self, request, pk):
        obj = self.target(pk)
        qs = obj.comments.filter(status="PUBLISHED").select_related("author").order_by("-created_at", "-id")
        resp = paginate(request, qs, CommentSerializer, {"request": request, "owner_id": obj.author_id})[2]
        resp.data["count"] = qs.count()
        return resp

    def post(self, request, pk):
        obj = self.target(pk)
        text = str(request.data.get("text") or "").strip()
        if not text:
            raise ApiError("validation_error", "Напишите комментарий", 400)
        if len(text) > Comment.MAX_LENGTH:
            raise ApiError("validation_error", f"Не больше {Comment.MAX_LENGTH} символов", 400)
        recent = Comment.objects.filter(author=request.user, created_at__gte=timezone.now() - timedelta(minutes=1))
        if recent.count() >= COMMENTS_PER_MINUTE:
            raise ApiError("too_many_comments", "Слишком много комментариев подряд. Подождите минуту", 429)
        comment = Comment.objects.create(author=request.user, text=text, **{self.kind: obj})
        if obj.author_id != request.user.id:
            link = f"/reels?start={obj.id}" if self.kind == "reel" else f"/listing/{obj.id}"
            notify(obj.author, "comment_new", "Новый комментарий", text[:120], link)
        return Response(CommentSerializer(comment, context={"request": request, "owner_id": obj.author_id}).data, status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticatedActive])
def comment_delete(request, pk):
    """Удалить может автор комментария или автор публикации."""
    comment = Comment.objects.filter(pk=pk).select_related("reel", "listing").first()
    owner_id = (comment.reel or comment.listing).author_id if comment else None
    if not comment or request.user.id not in (comment.author_id, owner_id):
        raise ApiError("not_found", "Комментарий не найден", 404)
    comment.delete()
    return Response(status=204)


# ===================== Избранное, поиски, история =====================
class FavoritesView(APIView):
    permission_classes = [IsAuthenticatedActive]

    def get(self, request):
        if request.query_params.get("kind") == "pros":
            pros = RoleProfile.objects.filter(favorite__account=request.user).distinct()
            return Response({"results": [{"id": p.id, "name": p.full_name, "type_label": role_label(p),
                                          "photo": person_photo(request, p),
                                          "initials": "".join(x[0] for x in (p.full_name or "?").split()[:2]).upper()}
                                         for p in pros], "next": None, "previous": None})
        qs = Listing.objects.filter(favorite__account=request.user).select_related("district", "category") \
            .order_by("-favorite__created_at")
        return paginate(request, qs, ListingCardSerializer, ctx(request), self)[2]

    def post(self, request):
        lid, pid = request.data.get("listing_id"), request.data.get("pro_id")
        if lid:
            listing = Listing.objects.filter(pk=lid).first()
            if not listing:
                raise ApiError("not_found", "Объявление не найдено", 404)
            fav, created = Favorite.objects.get_or_create(account=request.user, listing=listing)
            if created:
                from django.db.models import F

                Listing.objects.filter(pk=lid).update(favorites_count=F("favorites_count") + 1)
                services.record_event(listing, "favorite", request.user)
                from apps.rewards.services import track

                track(request.user, "favorite_added")
        elif pid:
            Favorite.objects.get_or_create(account=request.user, pro_id=pid)
        return Response({"ok": True}, status=201)

    def delete(self, request):
        lid = request.data.get("listing_id") or request.query_params.get("listing_id")
        pid = request.data.get("pro_id") or request.query_params.get("pro_id")
        if lid:
            n, _ = Favorite.objects.filter(account=request.user, listing_id=lid).delete()
            if n:
                from django.db.models import F

                Listing.objects.filter(pk=lid, favorites_count__gt=0).update(favorites_count=F("favorites_count") - 1)
        if pid:
            Favorite.objects.filter(account=request.user, pro_id=pid).delete()
        return Response(status=204)


class SavedSearchSerializer(serializers.ModelSerializer):
    new_count = serializers.SerializerMethodField()
    total = serializers.SerializerMethodField()

    class Meta:
        model = SavedSearch
        fields = ["id", "name", "params", "notify", "new_count", "total", "created_at", "last_seen_at"]

    def get_new_count(self, obj):
        return services.search_filter(services.visible_listings(), obj.params) \
            .filter(published_at__gt=obj.last_seen_at).count()

    def get_total(self, obj):
        return services.search_filter(services.visible_listings(), obj.params).count()


class SavedSearches(APIView):
    permission_classes = [IsAuthenticatedActive]

    def get(self, request):
        return Response(SavedSearchSerializer(SavedSearch.objects.filter(account=request.user), many=True).data)

    def post(self, request):
        ser = SavedSearchSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(account=request.user)
        from apps.rewards.services import track

        track(request.user, "saved_search_created")
        return Response(ser.data, status=201)


class SavedSearchDetail(APIView):
    permission_classes = [IsAuthenticatedActive]

    def obj(self, request, pk):
        s = SavedSearch.objects.filter(account=request.user, pk=pk).first()
        if not s:
            raise ApiError("not_found", "Поиск не найден", 404)
        return s

    def patch(self, request, pk):
        s = self.obj(request, pk)
        if request.data.get("seen"):
            s.last_seen_at = timezone.now()
            s.save(update_fields=["last_seen_at"])
        ser = SavedSearchSerializer(s, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        self.obj(request, pk).delete()
        return Response(status=204)


class HistoryView(APIView):
    permission_classes = [IsAuthenticatedActive]

    def get(self, request):
        rows = list(ViewHistory.objects.filter(account=request.user).values_list("listing_id", "viewed_at")[:100])
        order = {str(i): n for n, (i, _) in enumerate(rows)}
        viewed = {str(i): at for i, at in rows}
        items = sorted(Listing.objects.filter(pk__in=order.keys()).select_related("district", "category"),
                       key=lambda l: order[str(l.id)])
        data = ListingCardSerializer(items, many=True, context=ctx(request)).data
        for item in data:
            item["viewed_at"] = viewed.get(str(item["id"]))  # для фильтра «дата и период» в приложении
        return Response({"results": data, "next": None, "previous": None})

    def delete(self, request):
        ViewHistory.objects.filter(account=request.user).delete()
        return Response(status=204)


# ===================== Объекты (частник и CRM) =====================
def property_queryset(request, b2b):
    if not b2b:
        return Property.objects.filter(workspace=request.user.personal_workspace, deleted_at__isnull=True)
    qs = Property.objects.filter(workspace=request.workspace, deleted_at__isnull=True)
    scope = org_perm(request.membership, "view_all_properties")
    if scope == "own":
        qs = qs.filter(Q(created_by=request.user) | Q(responsible=request.user))
    return qs


def completeness(prop):
    checks = [prop.category_id, prop.address, prop.price, prop.title, prop.description,
              prop.media.filter(kind="photo").count() >= 5, prop.lat, len(prop.attributes or {}) >= 4]
    return int(sum(bool(c) for c in checks) / len(checks) * 100)


def possible_duplicates(prop):
    area = (prop.attributes or {}).get("area_total")
    if not (prop.address and prop.category_id):
        return []
    qs = Property.objects.filter(workspace=prop.workspace, category_id=prop.category_id, deleted_at__isnull=True,
                                 address__iexact=prop.address).exclude(pk=prop.pk)
    out = []
    for p in qs[:5]:
        a2 = (p.attributes or {}).get("area_total")
        try:
            if area and a2 and abs(float(area) - float(a2)) / float(area) > 0.03:
                continue
        except (TypeError, ValueError):
            pass
        out.append({"id": str(p.id), "title": str(p), "address": p.address})
    return out


class PropertiesView(APIView):
    """GET/POST /properties/ — частник (без X-Workspace-Id, ?b2b=0) или CRM (B2B)."""
    parser_classes = [JSONParser]

    def get_permissions(self):
        return [B2BAccess()] if self.is_b2b() else [IsAuthenticatedActive()]

    def is_b2b(self):
        return self.request.query_params.get("cabinet") == "b2b" or bool(self.request.headers.get("X-Workspace-Id"))

    def get(self, request):
        qs = property_queryset(request, self.is_b2b()).select_related("category", "district", "city", "listing",
                                                                       "responsible")
        st = request.query_params.get("publication")
        if st == "none":
            qs = qs.filter(listing__isnull=True)
        elif st:
            qs = qs.filter(listing__status__in=st.upper().split(","))
        bs = request.query_params.get("status")
        if bs:
            qs = qs.filter(business_status__in=bs.upper().split(","))
        q = request.query_params.get("q")
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(address__icontains=q) | Q(owner_name__icontains=q))
        qs = qs.order_by("-updated_at")
        ser = PropertySerializer
        return paginate(request, qs, ser, {"request": request}, self)[2]

    def post(self, request):
        b2b = self.is_b2b()
        if b2b:
            require_org_perm(request, "edit_properties")
            ws = request.workspace
        else:
            ws = request.user.personal_workspace
        ser = PropertySerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        prop = ser.save(workspace=ws, created_by=request.user,
                        responsible=ser.validated_data.get("responsible") or request.user,
                        contact_name=request.data.get("contact_name") or request.user.name,
                        contact_phone=request.data.get("contact_phone") or request.user.phone)
        prop.completeness_pct = completeness(prop)
        prop.save(update_fields=["completeness_pct"])
        audit("property.create", prop, request.user, workspace_id=ws.id)
        data = PropertySerializer(prop, context={"request": request}).data
        data["possible_duplicates"] = possible_duplicates(prop)
        return Response(data, status=201)


class PropertyDetail(APIView):
    parser_classes = [JSONParser]

    def get_permissions(self):
        return [B2BAccess()] if self.request.headers.get("X-Workspace-Id") else [IsAuthenticatedActive()]

    def obj(self, request, pk):
        b2b = bool(request.headers.get("X-Workspace-Id"))
        prop = property_queryset(request, b2b).filter(pk=pk).first()
        if not prop:
            raise ApiError("not_owner", "Объект не найден или нет доступа", 404)
        return prop

    def get(self, request, pk):
        prop = self.obj(request, pk)
        data = PropertySerializer(prop, context={"request": request}).data
        data["history"] = [{"field": h.field, "old": h.old, "new": h.new, "at": h.created_at,
                            "actor": h.actor.name if h.actor else None} for h in prop.history.order_by("-created_at")[:50]]
        data["possible_duplicates"] = possible_duplicates(prop)
        return Response(data)

    def patch(self, request, pk):
        prop = self.obj(request, pk)
        if request.headers.get("X-Workspace-Id"):
            perm = require_org_perm(request, "edit_properties")
            if perm == "own" and request.user.id not in (prop.created_by_id, prop.responsible_id):
                raise ApiError("not_owner", "Можно редактировать только свои объекты", 403)
        old = {f: getattr(prop, f) for f in ["address", "category_id", "description", "title", "deal_type", "city_id",
                                              "district_id", "price", "attributes"]}
        old_price = prop.price
        ser = PropertySerializer(prop, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            prop = ser.save()
            changed = {f for f, v in old.items() if getattr(prop, f) != v}
            for f in changed:
                PropertyHistory.objects.create(property=prop, actor=request.user, field=f, old=str(old[f]),
                                               new=str(getattr(prop, f)))
            if request.data.get("media_changed"):
                changed.add("media")
            prop.completeness_pct = completeness(prop)
            prop.save(update_fields=["completeness_pct"])
            services.after_property_update(prop, changed, old_price, request.user)
        return Response(PropertySerializer(prop, context={"request": request}).data)

    def delete(self, request, pk):
        prop = self.obj(request, pk)
        if request.headers.get("X-Workspace-Id"):
            permission = require_org_perm(request, "edit_properties")
            if permission == "own" and request.user.id not in (prop.created_by_id, prop.responsible_id):
                raise ApiError("not_owner", "Можно удалять только свои объекты", 403)
        with transaction.atomic():
            prop.deleted_at = timezone.now()
            prop.save(update_fields=["deleted_at"])
            Listing.objects.filter(property=prop).update(status="ARCHIVED")
            audit("property.delete", prop, request.user)
        return Response(status=204)


class PublishView(APIView):
    """POST /properties/{id}/listing/ — отправка на модерацию с проверкой лимита."""

    def get_permissions(self):
        return [B2BAccess()] if self.request.headers.get("X-Workspace-Id") else [IsAuthenticatedActive()]

    @idempotent("listing.publish")
    def post(self, request, pk):
        b2b = bool(request.headers.get("X-Workspace-Id"))
        prop = property_queryset(request, b2b).filter(pk=pk).first()
        if not prop:
            raise ApiError("not_owner", "Объект не найден", 404)
        if b2b:
            perm = require_org_perm(request, "publish")
            if perm == "own" and request.user.id not in (prop.created_by_id, prop.responsible_id):
                raise ApiError("not_owner", "Публиковать можно только свои объекты", 403)
        for f in ("title", "description"):
            if f in request.data:
                setattr(prop, f, request.data[f])
        if "channels" in request.data:
            prop.channels = request.data["channels"]
        prop.save()
        listing = services.submit_listing(prop, request.user, request.data)
        from apps.core.models import AnalyticsEvent

        AnalyticsEvent.objects.create(event="listing_submitted", account=request.user, entity=str(listing.id),
                                      at=timezone.now())
        return Response({"listing_id": str(listing.id), "status": listing.status, "flags": listing.moderation_flags},
                        status=201)


class ListingAction(APIView):
    def get_permissions(self):
        return [B2BAccess()] if self.request.headers.get("X-Workspace-Id") else [IsAuthenticatedActive()]

    @transaction.atomic
    def post(self, request, pk, action):
        if action not in services.TRANSITIONS:
            raise ApiError("not_found", "Неизвестное действие", 404)
        listing = Listing.objects.select_for_update().filter(pk=pk).select_related("property").first()
        b2b = bool(request.headers.get("X-Workspace-Id"))
        if not listing or not property_queryset(request, b2b).filter(pk=listing.property_id).exists():
            raise ApiError("not_owner", "Нет доступа", 403)
        if action == "mark-sold":
            from apps.crm.models import Lead
            from apps.crm.services import SOURCE_TITLES

            lead_id = request.data.get("lead_id")
            conversation_id = request.data.get("conversation_id")
            source = request.data.get("source", "")
            source_code = "EXTERNAL" if source == "Вне платформы" else "UNKNOWN"
            if lead_id:
                lead_id = serializers.UUIDField().run_validation(lead_id)
                lead = Lead.objects.filter(pk=lead_id, property_id=listing.property_id, stage="WON",
                                           workspace_id=listing.property.workspace_id).first()
                if not lead:
                    raise ApiError("invalid_lead", "Выберите выигранный лид по этому объекту", 400)
                source_code = lead.source
                source = SOURCE_TITLES.get(source_code, source_code)
            elif conversation_id:
                from .models import Conversation

                conversation_id = serializers.UUIDField().run_validation(conversation_id)
                conversation = Conversation.objects.filter(
                    pk=conversation_id, listing=listing, seller=request.user, last_message_at__isnull=False,
                ).first()
                if not conversation:
                    raise ApiError("invalid_conversation", "Выберите переписку по этому объявлению", 400)
                source_code = "REELS" if conversation.origin == "REELS" else "CATALOG_CHAT"
                source = SOURCE_TITLES[source_code]
            elif source not in ("", "Вне платформы", "Неизвестно"):
                raise ApiError("invalid_source", "Выберите источник сделки", 400)
            listing.closing_source = {
                "code": source_code, "label": source or "Неизвестно",
                "lead_id": str(lead_id) if lead_id else None,
                "conversation_id": str(conversation_id) if conversation_id and not lead_id else None,
            }
            listing.save(update_fields=["closing_source"])
        services.transition(listing, action, request.user)
        if action == "resume":
            listing.moderation_flags = services.auto_flags(listing)
            listing.submitted_at = timezone.now()
            listing.save(update_fields=["moderation_flags", "submitted_at"])
        return Response({"status": listing.status})


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def listing_stats(request, pk):
    listing = Listing.objects.filter(pk=pk).select_related("property").first()
    if not listing:
        raise ApiError("not_found", "Не найдено", 404)
    allowed = listing.author_id == request.user.id
    if not allowed and request.headers.get("X-Workspace-Id"):
        from apps.accounts.services import resolve_workspace

        resolve_workspace(request)
        allowed = listing.property.workspace_id == request.workspace.id
    if not allowed:
        raise ApiError("not_owner", "Статистика доступна только автору", 403)
    days = int(request.query_params.get("period", 7))
    data = services.stats_for(Listing.objects.filter(pk=pk), days)
    data["total"] = {"views": listing.views_count, "favorites": listing.favorites_count}
    return Response(data)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def listing_quota(request):
    if request.headers.get("X-Workspace-Id"):
        from apps.accounts.services import resolve_workspace

        ws = resolve_workspace(request)
    else:
        ws = request.user.personal_workspace
    q = services.quota(request.user, ws)
    from apps.rewards.models import RewardItem

    item = RewardItem.objects.filter(kind="extra_listing", is_active=True).first()
    from apps.billing.models import Product

    prod = Product.objects.filter(code="extra_listing", is_active=True).first()
    q["extra_bonus_cost"] = item.cost if item else None
    q["extra_bonus_item"] = item.code if item else None
    q["extra_price"] = prod.price if prod else None
    return Response(q)


# ===================== Медиа =====================
@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def media_presign(request):
    """Аналог presigned URL: создаём запись Media и отдаём адрес загрузки (в prod — S3 presigned PUT)."""
    kind = request.data.get("kind", "photo")
    size = int(request.data.get("size") or 0)
    limits = ConfigKey.get("media_limits", {"photo_max_mb": 15, "video_max_mb": 200})
    max_mb = limits.get("video_max_mb", 200) if kind == "video" else limits.get("photo_max_mb", 15)
    if size and size > max_mb * 1024 * 1024:
        raise ApiError("file_too_large", f"Файл больше {max_mb} МБ", 400)
    prop_id = request.data.get("property_id")
    prop = None
    if prop_id:
        prop = Property.objects.filter(pk=prop_id).first()
        if not prop or not (prop.workspace.account_id == request.user.id or prop.created_by_id == request.user.id
                            or (prop.workspace.organization_id and request.user.memberships.filter(
                                organization_id=prop.workspace.organization_id, status="ACTIVE").exists())):
            raise ApiError("not_owner", "Нет доступа к объекту", 403)
    sort = prop.media.count() if prop else 0
    m = Media.objects.create(uploaded_by=request.user, property=prop, kind=kind, mime=request.data.get("mime", ""),
                             size=size, sort=sort, is_cover=(sort == 0 and kind == "photo"))
    return Response({"media_id": m.id, "upload_url": abs_url(request, f"/api/v1/media/{m.id}/upload/"),
                     "method": "POST", "field": "file"}, status=201)


@api_view(["POST", "PUT"])
@permission_classes([IsAuthenticatedActive])
def media_upload(request, pk):
    m = Media.objects.filter(pk=pk, uploaded_by=request.user).first()
    if not m:
        raise ApiError("not_found", "Медиа не найдено", 404)
    f = request.FILES.get("file")
    if not f:
        raise ApiError("validation_error", "Файл не передан", 400)
    m.file = f
    m.size = f.size
    m.mime = f.content_type or m.mime
    m.status = "PROCESSING"
    m.save()
    return Response({"ok": True})


def process_media(m: Media):
    """Обработка: размеры, удаление EXIF (гео), превью. Видео — постер берётся из переданного файла poster."""
    if m.kind in ("photo", "plan") and m.file:
        try:
            m.file.open("rb")
            img = Image.open(m.file)
            img = img.convert("RGB")
            img.thumbnail((1600, 1600))
            buf = io.BytesIO()
            img.save(buf, "JPEG", quality=85)  # пересохранение без EXIF
            name = m.file.name.rsplit("/", 1)[-1].rsplit(".", 1)[0] + ".jpg"
            m.file.close()
            from django.core.files.base import ContentFile

            m.file.save(name, ContentFile(buf.getvalue()), save=False)
            m.width, m.height = img.size
        except Exception:
            m.status = "FAILED"
            m.save()
            return m
    if m.kind == "video" and m.file:
        try:
            _process_video(m)
        except Exception as exc:  # видео без ffmpeg-обработки всё равно сохраняем
            import logging

            logging.getLogger("kirpichi").warning("video processing failed: %s", exc)
    m.status = "READY"
    m.save()
    return m


def _process_video(m: Media):
    """Перекодирование в H.264 MP4 (faststart) + постер + длительность."""
    import os
    import tempfile

    from django.core.files.base import ContentFile

    from apps.core import video

    src = m.file.path
    with tempfile.TemporaryDirectory() as tmp:
        out, jpg = os.path.join(tmp, "v.mp4"), os.path.join(tmp, "p.jpg")
        video.transcode(src, out)
        video.poster(out, jpg)
        m.duration = video.duration(out) or m.duration
        name = os.path.splitext(os.path.basename(m.file.name))[0]
        old = m.file.name
        with open(out, "rb") as f:
            m.file.save(f"{name}.mp4", ContentFile(f.read()), save=False)
        with open(jpg, "rb") as f:
            m.poster.save(f"{name}.jpg", ContentFile(f.read()), save=False)
        m.mime = "video/mp4"
        if old != m.file.name:
            m.file.storage.delete(old)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def media_complete(request, pk):
    m = Media.objects.filter(pk=pk, uploaded_by=request.user).first()
    if not m or not m.file:
        raise ApiError("not_found", "Файл не загружен", 404)
    if request.FILES.get("poster"):
        m.poster = request.FILES["poster"]
    if request.data.get("duration"):
        m.duration = float(request.data["duration"])
        if m.kind == "video" and m.duration > ConfigKey.get("media_limits", {}).get("video_max_sec", 60) + 1:
            m.status = "FAILED"
            m.save()
            raise ApiError("video_too_long", "Видео длиннее допустимого", 400)
    process_media(m)
    return Response(MediaSerializer(m, context={"request": request}).data)


class MediaDetail(APIView):
    permission_classes = [IsAuthenticatedActive]

    def patch(self, request, pk):
        m = Media.objects.filter(pk=pk, uploaded_by=request.user).first()
        if not m:
            raise ApiError("not_found", "Не найдено", 404)
        if "sort" in request.data:
            m.sort = int(request.data["sort"])
        if request.data.get("is_cover") and m.property_id:
            Media.objects.filter(property_id=m.property_id).update(is_cover=False)
            m.is_cover = True
        if "kind" in request.data and request.data["kind"] in ("photo", "plan"):
            m.kind = request.data["kind"]
        m.save()
        return Response(MediaSerializer(m, context={"request": request}).data)

    def delete(self, request, pk):
        Media.objects.filter(pk=pk, uploaded_by=request.user).delete()
        return Response(status=204)


# ===================== Reels автора (R-10) =====================
class MyReels(APIView):
    permission_classes = [IsAuthenticatedActive]

    def get(self, request):
        qs = Reel.objects.filter(author=request.user).exclude(status="DELETED").select_related("media", "listing", "author_pro")
        return Response(ReelSerializer(qs, many=True, context={"request": request}).data)

    def post(self, request):
        from apps.accounts.services import approved_pro

        m = Media.objects.filter(pk=request.data.get("media_id"), uploaded_by=request.user, status="READY").first()
        if not m:
            raise ApiError("validation_error", "Загрузите видео", 400)
        listing = Listing.objects.filter(pk=request.data.get("listing_id") or None, author=request.user).first()
        r = Reel.objects.create(author=request.user, author_pro=approved_pro(request.user), media=m, listing=listing,
                                caption=request.data.get("caption", "")[:300],
                                city=listing.city if listing else request.user.city,
                                is_new_building=bool(listing and listing.complex_id))
        return Response(ReelSerializer(r, context={"request": request}).data, status=201)


class MyReelDetail(APIView):
    permission_classes = [IsAuthenticatedActive]

    @transaction.atomic
    def patch(self, request, pk):
        r = Reel.objects.select_for_update().filter(pk=pk, author=request.user).exclude(status="DELETED").first()
        if not r:
            raise ApiError("not_found", "Рилс не найден", 404)
        class ReelEdit(serializers.Serializer):
            caption = serializers.CharField(max_length=300, allow_blank=True, required=False)
        payload = ReelEdit(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        caption = data.get("caption", r.caption)
        if caption != r.caption:
            r.caption = caption
            r.status = "PENDING"
            r.rejection_comment = ""
            r.save(update_fields=["caption", "status", "rejection_comment", "updated_at"])
        return Response(ReelSerializer(r, context={"request": request}).data)

    @transaction.atomic
    def delete(self, request, pk):
        from .services import purge_reel

        r = Reel.objects.select_for_update().filter(pk=pk, author=request.user).select_related("media").first()
        if not r:
            raise ApiError("not_found", "Рилс не найден", 404)
        purge_reel(r)  # полностью, без «удалённых» в базе
        return Response(status=204)


# ===================== Покупки, аналитика и PDF =====================
@api_view(["GET"])
@permission_classes([AllowAny])
def analytics_preview(request, pk):
    """C-15: превью без цифр."""
    l = Listing.objects.filter(pk=pk, status="PUBLISHED").first()
    if not l:
        raise ApiError("not_found", "Не найдено", 404)
    from apps.billing.models import Product
    from apps.billing.services import has_report

    prod = Product.objects.filter(code="analytics_report", is_active=True).first()
    comparables = Listing.objects.filter(status="PUBLISHED", district_id=l.district_id,
                                         category_id=l.category_id).exclude(pk=l.pk).count()
    return Response({"listing_id": l.id, "price": prod.price if prod else 200, "currency": "KGS",
                     "product": "analytics_report", "comparables": comparables,
                     "purchased": request.user.is_authenticated and has_report(request.user, l.id),
                     "sections": ["Цена vs район", "Срок продажи", "Динамика цены", "Спрос в районе"]})


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def analytics_report(request, pk):
    from apps.billing.services import has_report

    l = Listing.objects.filter(pk=pk).first()
    if not l:
        raise ApiError("not_found", "Не найдено", 404)
    if not has_report(request.user, pk) and l.author_id != request.user.id:
        raise ApiError("payment_required", "Отчёт нужно купить", 403)
    data = services.analytics_report(l)
    data["title"] = l.title
    data["address"] = l.snapshot.get("address")
    data["price_usd"] = l.price_usd
    return Response(data)


def _pdf_font():
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    for path in ["/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
                 "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/Library/Fonts/Arial Unicode.ttf"]:
        try:
            pdfmetrics.registerFont(TTFont("UI", path))
            return "UI"
        except Exception:
            continue
    return "Helvetica"


def render_pdf(title, lines, images=None):
    from reportlab.lib.colors import HexColor
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas

    font = _pdf_font()
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4
    c.setFillColor(HexColor("#FF5900"))
    c.rect(0, h - 8, w, 8, fill=1, stroke=0)
    c.setFillColor(HexColor("#000000"))
    c.setFont(font, 20)
    c.drawString(40, h - 60, title[:60])
    y = h - 90
    x = 40
    for img in (images or [])[:2]:
        try:
            c.drawImage(ImageReader(img), x, y - 200, width=250, height=190, preserveAspectRatio=True)
            x += 265
        except Exception:
            pass
    if images:
        y -= 230
    for label, value in lines:
        if y < 60:
            c.showPage()
            y = h - 60
        c.setFont(font, 10)
        c.setFillColor(HexColor("#6F737B"))
        c.drawString(40, y, str(label))
        c.setFont(font, 12)
        c.setFillColor(HexColor("#000000"))
        c.drawString(220, y, str(value)[:70])
        y -= 22
    c.setFont(font, 8)
    c.setFillColor(HexColor("#8B8D98"))
    c.drawString(40, 30, f"Кирпичи · {timezone.now():%d.%m.%Y %H:%M}")
    c.save()
    buf.seek(0)
    return buf


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def analytics_report_pdf(request, pk):
    from apps.billing.services import has_report

    l = Listing.objects.filter(pk=pk).first()
    if not l or (not has_report(request.user, pk) and l.author_id != request.user.id):
        raise ApiError("payment_required", "Отчёт нужно купить", 403)
    d = services.analytics_report(l)
    lines = [("Объект", l.title), ("Адрес", l.snapshot.get("address", "")),
             ("Цена", f"{int(l.price_usd):,} $".replace(",", " ")),
             ("Цена за м²", f"{d['price_m2_usd']} $"), ("Средняя по району за м²", f"{d['district_avg_price_m2_usd']} $"),
             ("Отклонение", f"{d['diff_pct']} %" if d["diff_pct"] is not None else "—"), ("Оценка", d["verdict"]),
             ("Аналогов в районе", d["comparables"]), ("Ожидаемый срок продажи", f"{d['expected_exposure_days']} дн."),
             ("Спрос (просмотры района, 30 дн.)", d["district_demand_views_30d"])]
    return FileResponse(render_pdf("Аналитика объекта", lines), filename="kirpichi-analytics.pdf",
                        content_type="application/pdf")


@api_view(["POST", "DELETE"])
@permission_classes([IsAuthenticatedActive])
def reel_like(request, pk):
    """Лайк Reels (идемпотентно: POST ставит, DELETE снимает)."""
    from django.db.models import F

    from .models import ReelLike

    reel = Reel.objects.filter(pk=pk, status="PUBLISHED").first()
    if not reel:
        raise ApiError("not_found", "Reels не найден", 404)
    if request.method == "POST":
        _, created = ReelLike.objects.get_or_create(reel=reel, account=request.user)
        if created:
            Reel.objects.filter(pk=pk).update(likes=F("likes") + 1)
    else:
        n, _ = ReelLike.objects.filter(reel=reel, account=request.user).delete()
        if n:
            Reel.objects.filter(pk=pk, likes__gt=0).update(likes=F("likes") - 1)
    reel.refresh_from_db(fields=["likes"])
    return Response({"liked": request.method == "POST", "likes": reel.likes})
