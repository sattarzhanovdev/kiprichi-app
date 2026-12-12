"""Публикация, модерация, лимиты, статистика и аналитика объектов."""
import re
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Avg, Count, Q
from django.utils import timezone

from apps.accounts.models import Workspace
from apps.core.models import AttributeDefinition, ConfigKey, tr
from apps.core.utils import ApiError, audit, notify

from .models import Listing, ListingEvent, PriceHistory, Property


def usd_rate():
    return Decimal(str(ConfigKey.get("usd_kgs_rate", 87.5)))


def to_usd(price, currency):
    if price is None:
        return Decimal(0)
    price = Decimal(price)
    return (price / usd_rate()).quantize(Decimal("0.01")) if currency == "KGS" else price


# ---------- Снимок публичных полей ----------
def public_attributes(prop: Property):
    if not prop.category_id:
        return {}
    defs = {d.code: d for d in AttributeDefinition.objects.filter(category_id=prop.category_id)}
    return {k: v for k, v in (prop.attributes or {}).items() if k in defs and defs[k].public and v not in (None, "")}


def build_snapshot(prop: Property):
    """Только публичные поля. Внутренние (Property.INTERNAL_FIELDS) не попадают никогда — правило 11.1."""
    snap = {
        "category": prop.category.code if prop.category_id else None,
        "deal_type": prop.deal_type,
        "city_id": str(prop.city_id) if prop.city_id else None,
        "district_id": str(prop.district_id) if prop.district_id else None,
        "complex_id": str(prop.complex_id) if prop.complex_id else None,
        "address": _public_address(prop),
        "location_approximate": prop.hide_exact_address,
        "lat": _round_coord(prop.lat, prop.hide_exact_address),
        "lng": _round_coord(prop.lng, prop.hide_exact_address),
        "price": str(prop.price) if prop.price is not None else None,
        "currency": prop.currency,
        "bargain": prop.bargain,
        "attributes": public_attributes(prop),
        "title": prop.title,
        "description": prop.description,
        "contact_name": prop.contact_name,
        "channels": prop.channels or ["call"],
        "telegram": prop.telegram,
    }
    for f in Property.INTERNAL_FIELDS:
        assert f not in snap
    return snap


def _public_address(prop):
    if not prop.hide_exact_address:
        return prop.address
    return re.sub(r",?\s*\d+[а-яА-Яa-zA-Z/]*\s*$", "", prop.address or "")


def _round_coord(v, hide):
    if v is None:
        return None
    return round(v, 3) if hide else v


def media_payload(prop, request=None):
    from apps.core.utils import abs_url

    # В снимке храним относительные пути: абсолютный адрес подставляется по хосту запроса
    # (localhost в симуляторе, IP в локальной сети на телефоне, CDN в prod).
    def u(f):
        return (abs_url(request, f.url) if request else f.url) if f else None

    items = []
    for m in prop.media.filter(status="READY").exclude(kind="document").order_by("-is_cover", "sort"):
        items.append({"id": str(m.id), "kind": m.kind, "url": u(m.file), "poster": u(m.poster),
                      "width": m.width, "height": m.height})
    return items


def _num(v, cast=float):
    try:
        return cast(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def apply_snapshot(listing: Listing, prop: Property):
    attrs = prop.attributes or {}
    listing.snapshot = build_snapshot(prop)
    listing.public_media = media_payload(prop)
    listing.title = prop.title or auto_title(prop)
    listing.description = prop.description
    listing.channels = prop.channels or ["call"]
    listing.category_id = prop.category_id
    listing.deal_type = prop.deal_type
    listing.city_id = prop.city_id
    listing.district_id = prop.district_id
    listing.complex_id = prop.complex_id
    listing.price = prop.price or 0
    listing.currency = prop.currency
    listing.price_usd = to_usd(prop.price, prop.currency)
    area = _num(attrs.get("area_total") or attrs.get("land_area"))
    listing.area = Decimal(str(area)) if area else None
    listing.price_m2_usd = (listing.price_usd / Decimal(str(area))).quantize(Decimal("0.01")) if area else None
    listing.rooms = _num(attrs.get("rooms"), int)
    listing.floor = _num(attrs.get("floor"), int)
    listing.floors_total = _num(attrs.get("floors_total"), int)
    listing.renovation = attrs.get("renovation") or ""
    listing.building_type = attrs.get("building_type") or ""
    listing.lat = listing.snapshot["lat"]
    listing.lng = listing.snapshot["lng"]
    listing.has_video = any(m["kind"] == "video" for m in listing.public_media)


def auto_title(prop):
    a = prop.attributes or {}
    cat = prop.category.code if prop.category_id else ""
    if cat in ("apartment", "new_building") and a.get("rooms"):
        base = f"{a['rooms']}-комн. квартира"
    elif cat == "house":
        base = "Дом"
    elif cat == "land":
        base = "Участок"
    elif cat == "commercial":
        base = "Коммерческое помещение"
    elif cat == "room":
        base = "Комната"
    else:
        base = "Объект"
    if a.get("area_total"):
        base += f", {a['area_total']} м²"
    return base


# ---------- Лимиты ----------
def quota(account, workspace: Workspace):
    """Лимит публикаций: частник — бесплатные слоты + докупленные; риелтор — по тарифу."""
    from apps.billing.models import Entitlement
    from apps.billing.services import active_subscription

    active = Listing.objects.filter(property__workspace=workspace, status__in=["PENDING", "PUBLISHED", "PAUSED"]).count()
    is_pro = workspace.kind == Workspace.ORGANIZATION or account.role_profiles.filter(status="APPROVED").exists()
    sub = active_subscription(workspace)
    extra = sum(Entitlement.objects.filter(account=account, kind="EXTRA_LISTINGS", revoked_at__isnull=True)
                .values_list("quantity", flat=True))
    if sub:
        limit = int((sub.plan.limits or {}).get("listings", 0)) + extra
        return {"used": active, "limit": limit, "kind": "plan", "plan": sub.plan.code,
                "ends_at": sub.ends_at, "extra": extra}
    free = int(ConfigKey.get("private_free_listings", 2)) if not is_pro else int(ConfigKey.get("pro_free_listings", 3))
    return {"used": active, "limit": free + extra, "kind": "free", "plan": None, "ends_at": None, "extra": extra}


# ---------- Автомодерация ----------
PHONE_RE = re.compile(r"(\+?\d[\d\s\-()]{8,}\d)")
LINK_RE = re.compile(r"(https?://|www\.|t\.me/|wa\.me/)", re.I)
STOP_WORDS = ["предоплата", "без документов", "срочно продам дёшево"]


def auto_flags(listing: Listing):
    flags = []
    text = f"{listing.title} {listing.description}"
    if PHONE_RE.search(text):
        flags.append("phone_in_text")
    if LINK_RE.search(text):
        flags.append("link_in_text")
    if any(w in text.lower() for w in STOP_WORDS):
        flags.append("stop_words")
    if listing.price_m2_usd and listing.district_id:
        avg = Listing.objects.filter(status="PUBLISHED", district_id=listing.district_id,
                                     category_id=listing.category_id, deal_type=listing.deal_type,
                                     price_m2_usd__isnull=False).exclude(pk=listing.pk) \
            .aggregate(a=Avg("price_m2_usd"))["a"]
        if avg and (listing.price_m2_usd < avg * Decimal("0.5") or listing.price_m2_usd > avg * Decimal("2")):
            flags.append("price_anomaly")
    if not listing.public_media:
        flags.append("no_photos")
    return flags


def validate_for_publish(prop: Property):
    errors = {}
    if not prop.category_id:
        errors["category"] = ["Выберите категорию"]
    if not prop.city_id:
        errors["city"] = ["Укажите город"]
    if not prop.address:
        errors["address"] = ["Укажите адрес"]
    if not prop.price:
        errors["price"] = ["Укажите цену"]
    if prop.category_id:
        for d in AttributeDefinition.objects.filter(category_id=prop.category_id, required=True):
            if (prop.attributes or {}).get(d.code) in (None, ""):
                errors[d.code] = [f"Заполните поле «{tr(d.names)}»"]
    photos = prop.media.filter(kind="photo", status="READY").count()
    min_photos = int(ConfigKey.get("min_listing_photos", 1))
    if photos < min_photos:
        errors["media"] = [f"Добавьте минимум {min_photos} фото"]
    if errors:
        raise ApiError("validation_error", next(iter(errors.values()))[0], 400, {"fields": errors})


def author_info(account, workspace):
    from apps.accounts.services import approved_pro

    pro = approved_pro(account)
    if workspace.kind == Workspace.ORGANIZATION:
        org = workspace.organization
        return ("DEVELOPER" if org.type == "DEVELOPER" else "REALTOR"), pro, org
    return ("REALTOR" if pro else "OWNER"), pro, None


@transaction.atomic
def submit_listing(prop: Property, account, data=None):
    data = data or {}
    ws = Workspace.objects.select_for_update().get(pk=prop.workspace_id)  # атомарная проверка лимита
    validate_for_publish(prop)
    listing = Listing.objects.filter(property=prop).first()
    counted = listing and listing.status in ("PENDING", "PUBLISHED", "PAUSED")
    if not counted:
        q = quota(account, ws)
        if q["used"] >= q["limit"]:
            raise ApiError("plan_limit_reached", "Лимит объявлений исчерпан", 403,
                           {"used": q["used"], "limit": q["limit"], "kind": q["kind"]})
    author_type, pro, org = author_info(account, ws)
    if listing is None:
        listing = Listing(property=prop, author=account)
    else:
        listing.version += 1
    listing.author_type, listing.author_pro, listing.organization = author_type, pro, org
    listing.is_verified = bool(pro)
    listing.contact_mode = data.get("contact_mode", listing.contact_mode or "SELF")
    listing.show_in_reels = bool(data.get("show_in_reels", listing.show_in_reels))
    listing.placement_type = "PLAN" if ws.kind == Workspace.ORGANIZATION or pro else "FREE_SLOT"
    apply_snapshot(listing, prop)
    listing.status = "PENDING"
    listing.submitted_at = timezone.now()
    listing.rejection_reason, listing.rejection_comment = None, ""
    listing.save()
    listing.moderation_flags = auto_flags(listing)
    listing.save(update_fields=["moderation_flags"])
    audit("listing.submit", listing, account, None, {"status": "PENDING", "version": listing.version},
          workspace_id=ws.id)
    return listing


def approve_listing(listing: Listing, staff, comment=""):
    before = listing.status
    now = timezone.now()
    listing.status = "PUBLISHED"
    listing.published_at = listing.published_at or now
    listing.raised_at = listing.raised_at or now
    listing.expires_at = now + timedelta(days=int(ConfigKey.get("listing_ttl_days", 30)))
    listing.moderated_by = staff
    listing.save()
    audit("listing.approve", listing, staff, {"status": before}, {"status": "PUBLISHED"}, comment)
    notify(listing.author, "listing_approved", "Объявление опубликовано",
           f"«{listing.title}» прошло модерацию", _owner_link(listing),
           "b2b" if listing.author_type != "OWNER" else "b2c")
    from apps.rewards.services import track

    track(listing.author, "listing_published")
    return listing


def reject_listing(listing: Listing, staff, reason=None, comment=""):
    before = listing.status
    listing.status = "REJECTED"
    listing.rejection_reason = reason
    listing.rejection_comment = comment
    listing.moderated_by = staff
    listing.save()
    audit("listing.reject", listing, staff, {"status": before}, {"status": "REJECTED"},
          f"{tr(reason.names) if reason else ''} {comment}".strip())
    notify(listing.author, "listing_rejected", "Объявление отклонено",
           (tr(reason.names) if reason else "") + (f": {comment}" if comment else ""),
           _owner_link(listing), "b2b" if listing.author_type != "OWNER" else "b2c")
    return listing


def _owner_link(listing):
    if listing.author_type == "OWNER":
        return f"/my-listings/{listing.property_id}"
    return f"/b2b/property/{listing.property_id}"


TRANSITIONS = {
    "pause": ({"PUBLISHED"}, "PAUSED"),
    "resume": ({"PAUSED"}, "PENDING"),
    "mark-sold": ({"PUBLISHED", "PAUSED"}, "ARCHIVED"),
    "archive": ({"PUBLISHED", "PAUSED", "REJECTED", "DRAFT", "PENDING"}, "ARCHIVED"),
}


def transition(listing: Listing, action, account):
    allowed, target = TRANSITIONS[action]
    if listing.status not in allowed:
        raise ApiError("invalid_transition", f"Нельзя выполнить действие из статуса {listing.status}", 422)
    before = listing.status
    if action == "resume":
        q = quota(account, listing.property.workspace)
        if q["used"] > q["limit"]:
            raise ApiError("plan_limit_reached", "Лимит объявлений исчерпан", 403, q)
    listing.status = target
    listing.save(update_fields=["status", "updated_at"])
    if action == "mark-sold":
        prop = listing.property
        prop.business_status = "RENTED" if prop.deal_type == "RENT" else "SOLD"
        prop.save(update_fields=["business_status"])
    audit(f"listing.{action}", listing, account, {"status": before}, {"status": target})
    return listing


SIGNIFICANT = {"address", "category_id", "description", "title", "deal_type", "city_id", "district_id"}


def after_property_update(prop: Property, changed: set, old_price, account):
    """Правка опубликованного объекта: существенная → повторная модерация, иначе снимок обновляется сразу."""
    listing = Listing.objects.filter(property=prop).first()
    if not listing or listing.status not in ("PUBLISHED", "PAUSED", "PENDING"):
        return None
    threshold = Decimal(str(ConfigKey.get("significant_price_change_pct", 10)))
    significant = bool(changed & SIGNIFICANT) or "media" in changed
    if old_price and prop.price and old_price != prop.price:
        pct = abs(Decimal(prop.price) - Decimal(old_price)) / Decimal(old_price) * 100
        if pct > threshold:
            significant = True
        if listing.status == "PUBLISHED":
            PriceHistory.objects.create(listing=listing, old_price=old_price, new_price=prop.price,
                                        currency=prop.currency)
            if Decimal(prop.price) < Decimal(old_price):
                from apps.listings.models import Favorite

                for fav in Favorite.objects.filter(listing=listing).select_related("account"):
                    notify(fav.account, "price_drop", "Цена снижена", f"{listing.title}: новая цена {prop.price} {prop.currency}",
                           f"/listing/{listing.id}")
    apply_snapshot(listing, prop)
    if significant and listing.status == "PUBLISHED":
        listing.status = "PENDING"
        listing.submitted_at = timezone.now()
        listing.version += 1
        listing.moderation_flags = auto_flags(listing)
    listing.save()
    return listing


# ---------- События и статистика ----------
def record_event(listing, kind, account=None):
    if account and account.is_authenticated and account.id == listing.author_id:
        return  # собственные просмотры автора не считаются (правило 11.11)
    ListingEvent.objects.create(listing=listing, kind=kind,
                                account=account if account and account.is_authenticated else None)
    if kind == "view":
        from django.db.models import F

        Listing.objects.filter(pk=listing.pk).update(views_count=F("views_count") + 1)


def stats_for(listings_qs, days=7):
    from apps.crm.models import Lead

    now = timezone.now()
    start, prev_start = now - timedelta(days=days), now - timedelta(days=days * 2)
    ids = list(listings_qs.values_list("id", flat=True))
    ev = ListingEvent.objects.filter(listing_id__in=ids)

    def counts(frm, to):
        rows = ev.filter(at__gte=frm, at__lt=to).values("kind").annotate(c=Count("id"))
        d = {r["kind"]: r["c"] for r in rows}
        contacts = sum(d.get(k, 0) for k in ("call_click", "whatsapp_click", "telegram_click", "reveal_phone"))
        leads = Lead.objects.filter(listing_id__in=ids, created_at__gte=frm, created_at__lt=to).count()
        return {"impressions": d.get("impression", 0), "views": d.get("view", 0),
                "favorites": d.get("favorite", 0), "contacts": contacts, "leads": leads}

    cur, prev = counts(start, now), counts(prev_start, start)
    daily = []
    for i in range(days - 1, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        d = ev.filter(at__gte=day_start, at__lt=day_end).values("kind").annotate(c=Count("id"))
        dd = {r["kind"]: r["c"] for r in d}
        daily.append({"date": day_start.date().isoformat(), "views": dd.get("view", 0),
                      "impressions": dd.get("impression", 0)})
    return {"period_days": days, "from": start.date(), "to": now.date(), "current": cur, "previous": prev,
            "daily": daily}


def analytics_report(listing: Listing):
    """Отчёт «Аналитика объекта» (C-16): цена vs район, срок экспозиции, динамика, спрос."""
    same = Listing.objects.filter(district_id=listing.district_id, category_id=listing.category_id,
                                  deal_type=listing.deal_type).exclude(pk=listing.pk)
    published = same.filter(status="PUBLISHED", price_m2_usd__isnull=False)
    avg_m2 = published.aggregate(a=Avg("price_m2_usd"))["a"]
    similar_rooms = published.filter(rooms=listing.rooms) if listing.rooms else published
    avg_price = similar_rooms.aggregate(a=Avg("price_usd"))["a"]
    diff_pct = None
    if avg_m2 and listing.price_m2_usd:
        diff_pct = round(float((listing.price_m2_usd - avg_m2) / avg_m2 * 100), 1)
    sold = same.filter(status="ARCHIVED", published_at__isnull=False)
    days = [(s.updated_at - s.published_at).days for s in sold[:200] if s.published_at]
    exposure = round(sum(days) / len(days)) if days else 45
    verdict = "в рынке"
    if diff_pct is not None:
        verdict = "выше рынка" if diff_pct > 7 else "ниже рынка" if diff_pct < -7 else "в рынке"
    history = [{"date": p.created_at.date(), "old": p.old_price, "new": p.new_price}
               for p in listing.price_history.order_by("created_at")]
    week = timezone.now() - timedelta(days=30)
    demand = ListingEvent.objects.filter(listing__district_id=listing.district_id, kind="view", at__gte=week).count()
    return {
        "listing_id": listing.id,
        "price_m2_usd": listing.price_m2_usd,
        "district_avg_price_m2_usd": round(avg_m2, 2) if avg_m2 else None,
        "district_avg_price_usd": round(avg_price, 0) if avg_price else None,
        "diff_pct": diff_pct,
        "verdict": verdict,
        "comparables": published.count(),
        "expected_exposure_days": exposure,
        "price_history": history,
        "district_demand_views_30d": demand,
        "listing_views": listing.views_count,
        "generated_at": timezone.now(),
    }


def visible_listings():
    return Listing.objects.filter(status="PUBLISHED").select_related("city", "district", "category", "author_pro",
                                                                     "organization", "author")


def search_filter(qs, p):
    """Фильтры каталога (9.2)."""
    def lst(key):
        v = p.getlist(key) if hasattr(p, "getlist") else p.get(key, [])
        out = []
        for x in (v if isinstance(v, list) else [v]):
            out += [s for s in str(x).split(",") if s]
        return out

    if p.get("deal"):
        qs = qs.filter(deal_type=p["deal"].upper())
    if p.get("category"):
        cats = lst("category")
        cond = Q(category__code__in=cats)
        if "new_building" in cats:
            cond |= Q(complex__isnull=False)
        qs = qs.filter(cond)
    if p.get("city"):
        qs = qs.filter(city_id=p["city"])
    if lst("district"):
        qs = qs.filter(district_id__in=lst("district"))
    cur = (p.get("currency") or "USD").upper()

    def money(v):
        return to_usd(Decimal(v), cur)

    if p.get("price_min"):
        qs = qs.filter(price_usd__gte=money(p["price_min"]))
    if p.get("price_max"):
        qs = qs.filter(price_usd__lte=money(p["price_max"]))
    if p.get("price_m2_min"):
        qs = qs.filter(price_m2_usd__gte=money(p["price_m2_min"]))
    if p.get("price_m2_max"):
        qs = qs.filter(price_m2_usd__lte=money(p["price_m2_max"]))
    rooms = lst("rooms")
    if rooms:
        cond = Q(rooms__in=[int(r) for r in rooms if r.isdigit() and int(r) < 4])
        if any(r in ("4", "4+") for r in rooms):
            cond |= Q(rooms__gte=4)
        qs = qs.filter(cond)
    if p.get("area_min"):
        qs = qs.filter(area__gte=p["area_min"])
    if p.get("area_max"):
        qs = qs.filter(area__lte=p["area_max"])
    if p.get("floor_min"):
        qs = qs.filter(floor__gte=p["floor_min"])
    if p.get("floor_max"):
        qs = qs.filter(floor__lte=p["floor_max"])
    if p.get("floor_not_first") in ("1", "true"):
        qs = qs.exclude(floor=1)
    if p.get("floor_not_last") in ("1", "true"):
        qs = qs.exclude(floor=models_F("floors_total"))
    if lst("renovation"):
        qs = qs.filter(renovation__in=lst("renovation"))
    if lst("building_type"):
        qs = qs.filter(building_type__in=lst("building_type"))
    if lst("author_type"):
        qs = qs.filter(author_type__in=[a.upper() for a in lst("author_type")])
    if p.get("has_video") in ("1", "true"):
        qs = qs.filter(has_video=True)
    if p.get("verified") in ("1", "true"):
        qs = qs.filter(is_verified=True)
    if p.get("published_since"):
        qs = qs.filter(published_at__gte=timezone.now() - timedelta(days=int(p["published_since"])))
    if p.get("complex"):
        qs = qs.filter(complex_id=p["complex"])
    if p.get("q"):
        q = p["q"].strip()
        qs = qs.filter(Q(title__icontains=q) | Q(description__icontains=q) | Q(snapshot__address__icontains=q)
                       | Q(district__name_ru__icontains=q) | Q(complex__name__icontains=q))
    if p.get("bbox"):
        try:
            w, s, e, n = [float(x) for x in p["bbox"].split(",")]
            qs = qs.filter(lng__gte=w, lng__lte=e, lat__gte=s, lat__lte=n)
        except ValueError:
            pass
    sort = p.get("sort") or "default"
    order = {
        "new": ["-published_at"],
        "price_asc": ["price_usd"],
        "price_desc": ["-price_usd"],
        "price_m2": ["price_m2_usd"],
        "area": ["-area"],
    }.get(sort)
    if order:
        return qs.order_by(*order, "-id")
    # по умолчанию: продвигаемые выше, затем по поднятию
    from django.db.models import BooleanField, Case, Value, When

    return qs.annotate(promo=Case(When(promoted_until__gt=timezone.now(), then=Value(True)),
                                  default=Value(False), output_field=BooleanField())) \
        .order_by("-promo", "-raised_at", "-id")


def models_F(name):
    from django.db.models import F

    return F(name)


def purge_reel(reel):
    """Полностью удаляет Reels из базы: запись, лайки и жалобы (каскадом), его видео и файлы в хранилище.

    Медиа удаляется, только если оно не привязано к объекту и не используется другим Reels.
    """
    from .models import Reel

    media = reel.media
    reel.delete()
    if media.property_id or Reel.objects.filter(media=media).exists():
        return
    files = [f for f in (media.file, media.poster) if f]
    storages = [(f.storage, f.name) for f in files]
    media.delete()

    def remove_files():
        for storage, name in storages:
            try:
                storage.delete(name)
            except Exception:  # файл уже удалён или хранилище недоступно — запись в базе всё равно удалена
                pass

    transaction.on_commit(remove_files)
