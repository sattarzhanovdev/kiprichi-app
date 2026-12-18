"""Админ-каталог: все объявления, карточка объекта, карта, лиды CRM, Reels, организации и сводка платформы.
Всё отдаётся в человекочитаемом виде (русские подписи), чтобы админка не показывала служебные коды."""
from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.response import Response

from apps.accounts.models import Account, Membership, Organization
from apps.billing.models import Order, Subscription
from apps.core.models import AttributeDefinition, AttributeOption, AuditEvent, Category, District, tr
from apps.core.utils import ApiError, abs_url, audit
from apps.crm.models import Lead
from apps.crm.services import SOURCE_TITLES
from apps.listings.models import Complaint, Listing, Reel

from .views import StaffView, page, reel_admin_dict

DEAL = {"SALE": "Продажа", "RENT": "Аренда"}
AUTHOR = {"OWNER": "Собственник", "REALTOR": "Риелтор", "AGENCY": "Агентство", "DEVELOPER": "Застройщик"}
ORG_TYPE = {"AGENCY": "Агентство", "DEVELOPER": "Застройщик"}


def _num(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return str(v)
    if f == int(f):
        return f"{int(f):,}".replace(",", " ") if abs(f) >= 10000 else str(int(f))  # год и этаж — без пробелов
    return f"{f:.1f}".replace(".", ",")


def attributes_ru(listing):
    """Параметры объявления: [{label, value}] с русскими названиями и вариантами значений."""
    attrs = (listing.snapshot or {}).get("attributes") or {}
    if not attrs:
        return []
    defs = {d.code: d for d in AttributeDefinition.objects.filter(category_id=listing.category_id)}
    opts = {(o.attribute_id, o.code): tr(o.names) for o in AttributeOption.objects.filter(attribute__in=defs.values())}
    out = []
    for code, v in attrs.items():
        d = defs.get(code)
        if v in (None, "", []):
            continue
        if isinstance(v, bool):
            val = "да" if v else "нет"
        elif isinstance(v, list):
            val = ", ".join(opts.get((d.id, str(x)), str(x)) if d else str(x) for x in v)
        elif d and (d.id, str(v)) in opts:
            val = opts[(d.id, str(v))]
        elif isinstance(v, (int, float)) or (isinstance(v, str) and v.replace(".", "", 1).isdigit()):
            val = _num(v) + (f" {d.unit}" if d and d.unit else "")
        else:
            val = str(v)
        out.append({"label": tr(d.names) if d else code, "value": val, "sort": d.sort if d else 999})
    out.sort(key=lambda x: x["sort"])
    return [{"label": x["label"], "value": x["value"]} for x in out]


def cover(listing, request):
    m = next((x for x in (listing.public_media or []) if x.get("kind", "photo") == "photo"), None)
    u = m and (m.get("thumb") or m.get("url"))
    return abs_url(request, u) if u and not u.startswith("http") else u


def listing_row(l, request):
    return {"id": l.id, "title": l.title or "Без названия", "status": l.status, "price": l.price, "currency": l.currency,
            "price_usd": l.price_usd, "category": tr(l.category.names) if l.category else "—",
            "deal_type": DEAL.get(l.deal_type, l.deal_type), "district": l.district.name_ru if l.district else None,
            "address": (l.snapshot or {}).get("address"), "area": l.area, "rooms": l.rooms, "cover": cover(l, request),
            "author": {"id": l.author_id, "name": l.author.name or l.author.phone, "type": AUTHOR.get(l.author_type, l.author_type)},
            "organization": l.organization.name if l.organization else None, "views": l.views_count,
            "favorites": l.favorites_count, "published_at": l.published_at, "created_at": l.created_at}


def listing_card(l, request):
    from apps.listings.serializers import preview_url

    """Крупная карточка, как в приложении: до пяти фото для листания, этаж и обращения."""
    photos = [m.get("preview") or m.get("url") or m.get("thumb") for m in (l.public_media or []) if m.get("kind", "photo") == "photo"]
    # Уменьшенные копии, как в приложении: админка загружает все фото карточки заранее.
    photos = [preview_url(request, u if u.startswith("http") else abs_url(request, u), "detail") for u in photos if u]
    return {**listing_row(l, request), "photos": photos[:5], "photos_total": len(photos), "floor": l.floor, "floors_total": l.floors_total}


CARD_RELATED = ("author", "category", "district", "organization")


class AllListings(StaffView):
    staff_perm = "moderation"

    def get(self, request):
        qp = request.query_params
        qs = Listing.objects.select_related("author", "category", "district", "organization")
        if qp.get("status"):
            qs = qs.filter(status__in=qp["status"].split(","))
        if qp.get("category"):
            qs = qs.filter(category__code=qp["category"])
        if qp.get("deal_type"):
            qs = qs.filter(deal_type=qp["deal_type"])
        if qp.get("district"):
            qs = qs.filter(district_id=qp["district"])
        if qp.get("organization"):
            qs = qs.filter(organization_id=qp["organization"])
        if qp.get("author"):
            qs = qs.filter(author_id=qp["author"])
        if qp.get("q"):
            q = qp["q"]
            qs = qs.filter(Q(title__icontains=q) | Q(author__phone__icontains=q) | Q(author__name__icontains=q)
                           | Q(snapshot__address__icontains=q))
        return page(request, qs.order_by("-created_at"), lambda l: listing_row(l, request))


class ListingFilters(StaffView):
    staff_perm = "moderation"

    def get(self, request):
        return Response({
            "categories": [{"code": c.code, "name": tr(c.names)} for c in Category.objects.filter(is_active=True).order_by("sort")],
            "districts": [{"id": d.id, "name": d.name_ru} for d in District.objects.order_by("name_ru")],
        })


class ListingDetail(StaffView):
    staff_perm = "moderation"

    def get(self, request, pk):
        from .views import listing_admin_dict
        l = Listing.objects.filter(pk=pk).select_related("author", "category", "district", "city", "organization",
                                                         "complex", "property", "moderated_by", "rejection_reason").first()
        if not l:
            raise ApiError("not_found", "Объявление не найдено", 404)
        d = listing_admin_dict(l, request)
        complaints = Complaint.objects.filter(listing=l).select_related("reason", "author", "handled_by").order_by("-created_at")
        history = AuditEvent.objects.filter(entity_type="Listing", entity_id=str(l.id)).select_related("actor").order_by("-created_at")[:30]
        d["author"]["photo"] = abs_url(request, l.author.avatar.url) if l.author.avatar else None
        d.update({
            "attributes_list": attributes_ru(l),
            "category_name": tr(l.category.names) if l.category else "—",
            "deal_type_name": DEAL.get(l.deal_type, l.deal_type),
            "author_type_name": AUTHOR.get(l.author_type, l.author_type),
            "organization": {"id": l.organization_id, "name": l.organization.name} if l.organization else None,
            "complex": l.complex.name if l.complex else None,
            "lat": l.lat, "lng": l.lng, "area": l.area, "rooms": l.rooms, "floor": l.floor, "floors_total": l.floors_total,
            "favorites": l.favorites_count, "created_at": l.created_at, "expires_at": l.expires_at,
            "bargain": (l.snapshot or {}).get("bargain"), "location_approximate": (l.snapshot or {}).get("location_approximate"),
            "moderated_by": l.moderated_by.name if l.moderated_by else None,
            "rejection_reason": tr(l.rejection_reason.names) if l.rejection_reason else None,
            "leads": Lead.objects.filter(listing=l).count(),
            "complaints_list": [{"id": c.id, "status": c.status, "reason": tr(c.reason.names) if c.reason else "—",
                                 "comment": c.comment, "author": c.author.name or c.author.phone, "created_at": c.created_at,
                                 "decision": c.decision, "handled_by": c.handled_by.name if c.handled_by else None}
                                for c in complaints],
            "reels": [reel_admin_dict(r, request) for r in Reel.objects.filter(listing=l).select_related("media", "author", "listing")],
            "history": [{"action": e.action, "actor": (e.actor.name or e.actor.phone) if e.actor else "система",
                         "comment": e.comment, "created_at": e.created_at, "after": e.after} for e in history],
        })
        return Response(d)

    def post(self, request, pk):
        """Скрыть / вернуть в публикацию из карточки объекта."""
        l = Listing.objects.filter(pk=pk).first()
        if not l:
            raise ApiError("not_found", "Объявление не найдено", 404)
        act = request.data.get("action")
        new = {"hide": "PAUSED", "restore": "PUBLISHED"}.get(act)
        if not new:
            raise ApiError("validation_error", "Неизвестное действие", 400)
        before = l.status
        l.status = new
        if new == "PUBLISHED" and not l.published_at:
            l.published_at = timezone.now()
        l.save(update_fields=["status", "published_at"])
        audit(f"listing.{act}", l, request.user, {"status": before}, {"status": new}, request.data.get("comment", ""), request)
        return self.get(request, pk)


class MapListings(StaffView):
    """Все опубликованные объекты с координатами — для карты."""
    staff_perm = "moderation"

    def get(self, request):
        qs = (Listing.objects.filter(status="PUBLISHED", lat__isnull=False, lng__isnull=False)
              .exclude(lat=0).select_related("category", "district")[:5000])
        items = [{"id": l.id, "lat": l.lat, "lng": l.lng, "title": l.title or "Без названия", "price": l.price,
                  "currency": l.currency, "price_usd": l.price_usd, "category": l.category.code if l.category else "",
                  "category_name": tr(l.category.names) if l.category else "—", "deal_type": l.deal_type,
                  "deal_type_name": DEAL.get(l.deal_type, l.deal_type), "district": l.district.name_ru if l.district else None,
                  "address": (l.snapshot or {}).get("address"), "area": l.area, "rooms": l.rooms, "cover": cover(l, request)}
                 for l in qs]
        total = Listing.objects.filter(status="PUBLISHED").count()
        return Response({"items": items, "published_total": total, "without_coords": total - len(items)})


class AllReels(StaffView):
    staff_perm = "moderation"

    def get(self, request):
        qs = Reel.objects.select_related("media", "author", "listing")
        if request.query_params.get("status"):
            qs = qs.filter(status__in=request.query_params["status"].split(","))
        else:
            qs = qs.exclude(status="DELETED")  # удалённые — только на своей вкладке

        def row(r):
            d = reel_admin_dict(r, request)
            d.update({"likes": r.likes, "saves": r.saves, "clicks": r.clicks})
            return d
        return page(request, qs.order_by("-created_at"), row)


def lead_row(x):
    ws = x.workspace
    return {"id": x.id, "stage": x.stage, "source": SOURCE_TITLES.get(x.source, x.source),
            "contact": {"name": x.contact.name, "phone": x.contact.phone},
            "workspace": (ws.organization.name if ws.organization_id else ws.name) or "Личный кабинет",
            "responsible": (x.responsible.name or x.responsible.phone) if x.responsible else None,
            "listing": {"id": x.listing_id, "title": x.listing.title} if x.listing_id else None,
            "deal_amount": x.deal_amount, "lost_reason": x.lost_reason, "created_at": x.created_at,
            "first_response_at": x.first_response_at}


class AllLeads(StaffView):
    staff_perm = "users"

    def get(self, request):
        qs = Lead.objects.select_related("contact", "workspace__organization", "responsible", "listing")
        if request.query_params.get("stage"):
            qs = qs.filter(stage__in=request.query_params["stage"].split(","))
        if request.query_params.get("organization"):
            qs = qs.filter(workspace__organization_id=request.query_params["organization"])
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(Q(contact__name__icontains=q) | Q(contact__phone__icontains=q))
        return page(request, qs.order_by("-created_at"), lead_row)


class OrganizationDetail(StaffView):
    staff_perm = "users"

    def get(self, request, pk):
        o = Organization.objects.filter(pk=pk).first()
        if not o:
            raise ApiError("not_found", "Организация не найдена", 404)
        ws = getattr(o, "workspace", None)
        listings = Listing.objects.filter(organization=o)
        sub = Subscription.objects.filter(workspace=ws).select_related("plan").order_by("-ends_at").first() if ws else None
        leads = Lead.objects.filter(workspace=ws) if ws else Lead.objects.none()
        return Response({
            "id": o.id, "name": o.name, "type": ORG_TYPE.get(o.type, o.type), "inn": o.inn, "phone": o.phone,
            "website": o.website, "contact_person": o.contact_person, "legal_address": o.legal_address,
            "actual_address": o.actual_address, "verification_status": o.verification_status, "created_at": o.created_at,
            "logo": abs_url(request, o.logo.url) if o.logo else None,
            "members": [{"id": m.account_id, "name": m.account.name or m.account.phone, "phone": m.account.phone,
                         "photo": abs_url(request, m.account.avatar.url) if m.account.avatar else None,
                         "role": {"OWNER": "Владелец", "MANAGER": "Руководитель", "REALTOR": "Риелтор",
                                  "ASSISTANT": "Ассистент", "OBSERVER": "Наблюдатель"}.get(m.org_role, m.org_role),
                         "status": m.status, "joined_at": m.joined_at}
                        for m in Membership.objects.filter(organization=o).select_related("account")],
            "subscription": {"plan": tr(sub.plan.names), "status": sub.status, "ends_at": sub.ends_at, "period": sub.period} if sub else None,
            "stats": {"listings": listings.count(), "published": listings.filter(status="PUBLISHED").count(),
                      "views": listings.aggregate(s=Sum("views_count"))["s"] or 0, "leads": leads.count(),
                      "won": leads.filter(stage="WON").count(),
                      "revenue": float(leads.filter(stage="WON").aggregate(s=Sum("deal_amount"))["s"] or 0)},
            "listings": [listing_card(l, request) for l in listings.select_related(*CARD_RELATED).order_by("-created_at")[:50]],
            "leads": [lead_row(x) for x in leads.select_related("contact", "workspace__organization", "responsible", "listing").order_by("-created_at")[:20]],
        })


class Overview(StaffView):
    """Сводка для дашборда: разрезы объявлений, лидеры, последние события."""

    def get(self, request):
        now = timezone.now()
        pub = Listing.objects.filter(status="PUBLISHED")
        by_status = dict(Listing.objects.values_list("status").annotate(n=Count("id")))
        by_cat = [{"name": tr(c["category__names"]) if c["category__names"] else "—", "n": c["n"]}
                  for c in pub.values("category__names").annotate(n=Count("id")).order_by("-n")]
        by_district = [{"name": d["district__name_ru"] or "Без района", "n": d["n"]}
                       for d in pub.values("district__name_ru").annotate(n=Count("id")).order_by("-n")[:8]]
        by_deal = {DEAL.get(k, k): v for k, v in pub.values_list("deal_type").annotate(n=Count("id"))}
        top_orgs = [{"id": o.id, "name": o.name, "n": o.n} for o in
                    Organization.objects.annotate(n=Count("listing", filter=Q(listing__status="PUBLISHED"))).filter(n__gt=0).order_by("-n")[:5]]
        top_listings = [listing_row(l, request) for l in pub.select_related("author", "category", "district", "organization").order_by("-views_count")[:5]]
        leads_by_stage = dict(Lead.objects.values_list("stage").annotate(n=Count("id")))
        avg = pub.aggregate(s=Sum("price_usd"), n=Count("id"))
        return Response({
            "by_status": by_status, "by_category": by_cat, "by_district": by_district, "by_deal": by_deal,
            "top_orgs": top_orgs, "top_listings": top_listings, "leads_by_stage": leads_by_stage,
            "totals": {"listings": Listing.objects.count(), "reels": Reel.objects.filter(status="PUBLISHED").count(),
                       "leads": Lead.objects.count(), "organizations": Organization.objects.count(),
                       "avg_price_usd": float(avg["s"] or 0) / avg["n"] if avg["n"] else 0,
                       "views": pub.aggregate(s=Sum("views_count"))["s"] or 0},
            "recent_users": [{"id": a.id, "name": a.name or "Без имени", "phone": a.phone, "at": a.date_joined}
                             for a in Account.objects.filter(is_staff=False).order_by("-date_joined")[:6]],
            "recent_listings": [listing_row(l, request) for l in Listing.objects.exclude(status="DRAFT")
                                .select_related("author", "category", "district", "organization").order_by("-created_at")[:6]],
            "recent_orders": [{"id": o.id, "title": o.title, "amount": o.amount, "status": o.status,
                               "who": (o.account.name or o.account.phone) if getattr(o, "account", None) else "—", "at": o.created_at}
                              for o in Order.objects.order_by("-created_at")[:6]],
            "recent_audit": [{"action": e.action, "entity_type": e.entity_type, "actor": (e.actor.name or e.actor.phone) if e.actor else "система",
                              "at": e.created_at} for e in AuditEvent.objects.exclude(action="cabinet.switch").select_related("actor").order_by("-created_at")[:8]],
            "week": {"listings": Listing.objects.filter(created_at__gte=now - timedelta(days=7)).count(),
                     "users": Account.objects.filter(date_joined__gte=now - timedelta(days=7)).count(),
                     "leads": Lead.objects.filter(created_at__gte=now - timedelta(days=7)).count()},
        })


class LeadsBoard(StaffView):
    """Канбан лидов: колонки по этапам, в каждой — количество, сумма сделок и последние карточки."""
    staff_perm = "users"
    STAGES = ["NEW", "FIRST_CONTACT", "VIEWING", "NEGOTIATION", "WON", "LOST"]

    def get(self, request):
        qs = Lead.objects.select_related("contact", "workspace__organization", "responsible", "listing")
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(Q(contact__name__icontains=q) | Q(contact__phone__icontains=q))
        cols = []
        for st in self.STAGES:
            sq = qs.filter(stage=st)
            cols.append({"stage": st, "count": sq.count(),
                         "amount": float(sq.aggregate(s=Sum("deal_amount"))["s"] or 0),
                         "items": [lead_row(x) for x in sq.order_by("-created_at")[:60]]})
        return Response({"columns": cols})
