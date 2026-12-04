from datetime import timedelta

from django.db.models import Q
from django.http import FileResponse
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Account, RoleProfile
from apps.accounts.services import role_label
from apps.core.pagination import CursorPagination
from apps.core.permissions import B2BAccess, IsAuthenticatedActive, org_perm, require_org_perm
from apps.core.utils import ApiError, abs_url, audit, idempotent
from apps.listings.models import Listing, Property
from apps.listings.serializers import ListingCardSerializer

from . import services
from .models import Activity, Contact, Lead, RealtorRequest, Task


def _scoped(request, qs, perm="view_clients"):
    scope = org_perm(request.membership, perm)
    if not scope:
        raise ApiError("permission_denied", "Нет доступа к клиентам", 403)
    if scope == "own":
        qs = qs.filter(responsible=request.user)
    return qs


class ContactSerializer(serializers.ModelSerializer):
    leads_count = serializers.IntegerField(source="leads.count", read_only=True)
    responsible_name = serializers.CharField(source="responsible.name", read_only=True, default=None)

    class Meta:
        model = Contact
        fields = ["id", "name", "phone", "messenger_pref", "request", "responsible", "responsible_name", "tags",
                  "legal_basis", "source", "notes", "leads_count", "created_at", "updated_at"]


class ActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.name", default=None, read_only=True)

    class Meta:
        model = Activity
        fields = ["id", "kind", "payload", "actor_name", "created_at"]


class LeadSerializer(serializers.ModelSerializer):
    contact = ContactSerializer(read_only=True)
    contact_id = serializers.PrimaryKeyRelatedField(source="contact", queryset=Contact.objects.all(), write_only=True,
                                                    required=False)
    listing_title = serializers.CharField(source="listing.title", default=None, read_only=True)
    property_title = serializers.SerializerMethodField()
    source_label = serializers.SerializerMethodField()
    responsible_name = serializers.CharField(source="responsible.name", default=None, read_only=True)

    class Meta:
        model = Lead
        fields = ["id", "contact", "contact_id", "property", "listing", "listing_title", "property_title", "source",
                  "source_label", "stage", "lost_reason", "deal_amount", "responsible", "responsible_name",
                  "first_response_at", "summary", "comment", "created_at", "updated_at"]
        read_only_fields = ["stage", "lost_reason", "first_response_at", "source"]

    def get_source_label(self, obj):
        return services.SOURCE_TITLES.get(obj.source, obj.source)

    def get_property_title(self, obj):
        return str(obj.property) if obj.property else None


class TaskSerializer(serializers.ModelSerializer):
    lead_name = serializers.CharField(source="lead.contact.name", default=None, read_only=True)
    contact_name = serializers.CharField(source="contact.name", default=None, read_only=True)
    property_title = serializers.SerializerMethodField()
    done = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["id", "title", "kind", "due_at", "remind_before", "lead", "lead_name", "contact", "contact_name",
                  "property", "property_title", "assignee", "comment", "done_at", "done", "created_at"]

    def get_property_title(self, obj):
        return str(obj.property) if obj.property else None

    def get_done(self, obj):
        return bool(obj.done_at)


def _page(request, qs, ser, view):
    p = CursorPagination()
    page = p.paginate_queryset(qs, request, view)
    return p.get_paginated_response(ser(page, many=True, context={"request": request}).data)


class ContactsView(APIView):
    permission_classes = [B2BAccess]

    def get(self, request):
        qs = _scoped(request, Contact.objects.filter(workspace=request.workspace, deleted_at__isnull=True))
        q = request.query_params.get("q")
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(phone__icontains=q))
        return _page(request, qs.order_by("-updated_at"), ContactSerializer, self)

    def post(self, request):
        from apps.accounts.services import normalize_phone

        data = {**request.data}
        data["phone"] = normalize_phone(data.get("phone", ""))
        if Contact.objects.filter(workspace=request.workspace, phone=data["phone"], deleted_at__isnull=True).exists():
            dup = Contact.objects.filter(workspace=request.workspace, phone=data["phone"]).first()
            raise ApiError("duplicate", "Клиент с таким телефоном уже есть", 409, {"contact_id": str(dup.id)})
        ser = ContactSerializer(data=data)
        ser.is_valid(raise_exception=True)
        c = ser.save(workspace=request.workspace, responsible=ser.validated_data.get("responsible") or request.user)
        return Response(ContactSerializer(c).data, status=201)


class ContactDetail(APIView):
    permission_classes = [B2BAccess]

    def obj(self, request, pk):
        c = _scoped(request, Contact.objects.filter(workspace=request.workspace, deleted_at__isnull=True)).filter(pk=pk).first()
        if not c:
            raise ApiError("not_found", "Клиент не найден", 404)
        return c

    def get(self, request, pk):
        c = self.obj(request, pk)
        data = ContactSerializer(c).data
        data["leads"] = LeadSerializer(c.leads.all(), many=True).data
        data["activities"] = ActivitySerializer(Activity.objects.filter(Q(contact=c) | Q(lead__contact=c))
                                                .order_by("-created_at")[:50], many=True).data
        data["tasks"] = TaskSerializer(c.tasks.all(), many=True).data
        audit("pd.view_contact", c, request.user, request=request, workspace_id=request.workspace.id)
        return Response(data)

    def patch(self, request, pk):
        c = self.obj(request, pk)
        ser = ContactSerializer(c, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        c = self.obj(request, pk)
        c.deleted_at = timezone.now()
        c.save(update_fields=["deleted_at"])
        return Response(status=204)


@api_view(["GET"])
@permission_classes([B2BAccess])
def contact_match(request, pk):
    """Подбор объектов под запрос клиента (R-23)."""
    c = Contact.objects.filter(workspace=request.workspace, pk=pk).first()
    if not c:
        raise ApiError("not_found", "Клиент не найден", 404)
    r = c.request or {}
    qs = Listing.objects.filter(status="PUBLISHED")
    if r.get("deal"):
        qs = qs.filter(deal_type=r["deal"])
    if r.get("budget_max"):
        qs = qs.filter(price_usd__lte=r["budget_max"])
    if r.get("rooms"):
        qs = qs.filter(rooms=r["rooms"])
    if r.get("districts"):
        qs = qs.filter(district_id__in=r["districts"])
    return Response(ListingCardSerializer(qs[:20], many=True, context={"request": request}).data)


class LeadsView(APIView):
    permission_classes = [B2BAccess]

    def get(self, request):
        qs = _scoped(request, Lead.objects.filter(workspace=request.workspace)).select_related(
            "contact", "listing", "property", "responsible")
        for f in ("stage", "source"):
            v = request.query_params.get(f)
            if v:
                qs = qs.filter(**{f"{f}__in": v.upper().split(",")})
        if request.query_params.get("property"):
            qs = qs.filter(property_id=request.query_params["property"])
        if request.query_params.get("active") == "1":
            qs = qs.exclude(stage__in=["WON", "LOST"])
        resp = _page(request, qs.order_by("-created_at"), LeadSerializer, self)
        base = _scoped(request, Lead.objects.filter(workspace=request.workspace))
        resp.data["counts"] = {s: base.filter(stage=s).count() for s, _ in Lead.STAGES}
        return resp

    @idempotent("lead.manual")
    def post(self, request):
        """R-25: ручная фиксация обращения."""
        from apps.accounts.services import normalize_phone

        name, phone = request.data.get("name"), request.data.get("phone")
        if not name or not phone:
            raise ApiError("validation_error", "Укажите имя и телефон", 400)
        basis = request.data.get("legal_basis", "CONSENT_VERBAL")
        contact, _ = services.find_or_create_contact(request.workspace, name, normalize_phone(phone), source="MANUAL",
                                                     legal_basis=basis, responsible=request.user)
        prop = Property.objects.filter(workspace=request.workspace, pk=request.data.get("property") or None).first()
        lead, created = services.create_lead(request.workspace, contact, request.data.get("source", "MANUAL"),
                                             property=prop, listing=getattr(prop, "listing", None) if prop else None,
                                             responsible=request.user, actor=request.user,
                                             summary=request.data.get("summary", ""))
        if request.data.get("comment"):
            Activity.objects.create(lead=lead, kind="note", actor=request.user, payload={"text": request.data["comment"]})
        from apps.rewards.services import track

        track(request.user, "lead_manual")
        return Response(LeadSerializer(lead).data, status=201 if created else 200)


class LeadDetail(APIView):
    permission_classes = [B2BAccess]

    def obj(self, request, pk):
        lead = _scoped(request, Lead.objects.filter(workspace=request.workspace)).filter(pk=pk).first()
        if not lead:
            raise ApiError("not_found", "Лид не найден", 404)
        return lead

    def get(self, request, pk):
        lead = self.obj(request, pk)
        data = LeadSerializer(lead).data
        data["activities"] = ActivitySerializer(lead.activities.order_by("-created_at"), many=True).data
        data["tasks"] = TaskSerializer(lead.tasks.all(), many=True).data
        data["listing_card"] = ListingCardSerializer(lead.listing, context={"request": request}).data \
            if lead.listing else None
        return Response(data)

    def patch(self, request, pk):
        lead = self.obj(request, pk)
        ser = LeadSerializer(lead, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)


@api_view(["POST"])
@permission_classes([B2BAccess])
def lead_stage(request, pk):
    lead = _scoped(request, Lead.objects.filter(workspace=request.workspace)).filter(pk=pk).first()
    if not lead:
        raise ApiError("not_found", "Лид не найден", 404)
    services.change_stage(lead, request.data.get("stage"), request.user, request.data.get("lost_reason", ""),
                          request.data.get("deal_amount"))
    return Response(LeadSerializer(lead).data)


@api_view(["GET", "POST"])
@permission_classes([B2BAccess])
def lead_activities(request, pk):
    lead = _scoped(request, Lead.objects.filter(workspace=request.workspace)).filter(pk=pk).first()
    if not lead:
        raise ApiError("not_found", "Лид не найден", 404)
    if request.method == "POST":
        kind = request.data.get("kind", "note")
        Activity.objects.create(lead=lead, kind=kind, actor=request.user, payload={"text": request.data.get("text", "")})
        if not lead.first_response_at and kind in ("call", "message", "meeting"):
            lead.first_response_at = timezone.now()
            lead.save(update_fields=["first_response_at"])
        if kind == "call" and lead.stage == "NEW":
            services.change_stage(lead, "FIRST_CONTACT", request.user)
    return Response(ActivitySerializer(lead.activities.order_by("-created_at"), many=True).data)


class TasksView(APIView):
    permission_classes = [B2BAccess]

    def get(self, request):
        qs = Task.objects.filter(workspace=request.workspace).select_related("lead__contact", "contact", "property")
        if org_perm(request.membership, "view_clients") == "own":
            qs = qs.filter(Q(assignee=request.user) | Q(created_by=request.user))
        f = request.query_params.get("filter", "all")
        now = timezone.localtime()
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if f == "today":
            qs = qs.filter(due_at__gte=start, due_at__lt=start + timedelta(days=1))
        elif f == "overdue":
            qs = qs.filter(due_at__lt=now, done_at__isnull=True)
        elif f == "upcoming":
            qs = qs.filter(due_at__gte=start + timedelta(days=1), done_at__isnull=True)
        elif f == "done":
            qs = qs.filter(done_at__isnull=False)
        if request.query_params.get("lead"):
            qs = qs.filter(lead_id=request.query_params["lead"])
        resp = _page(request, qs.order_by("done_at", "due_at"), TaskSerializer, self)
        base = Task.objects.filter(workspace=request.workspace)
        resp.data["counts"] = {
            "today": base.filter(due_at__gte=start, due_at__lt=start + timedelta(days=1)).count(),
            "today_done": base.filter(due_at__gte=start, due_at__lt=start + timedelta(days=1), done_at__isnull=False).count(),
            "overdue": base.filter(due_at__lt=now, done_at__isnull=True).count(),
        }
        return resp

    def post(self, request):
        ser = TaskSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        t = ser.save(workspace=request.workspace, created_by=request.user,
                     assignee=ser.validated_data.get("assignee") or request.user)
        return Response(TaskSerializer(t).data, status=201)


class TaskDetail(APIView):
    permission_classes = [B2BAccess]

    def obj(self, request, pk):
        t = Task.objects.filter(workspace=request.workspace, pk=pk).first()
        if not t:
            raise ApiError("not_found", "Задача не найдена", 404)
        return t

    def patch(self, request, pk):
        t = self.obj(request, pk)
        if "done" in request.data:
            t.done_at = timezone.now() if request.data["done"] else None
            t.save(update_fields=["done_at"])
            if t.done_at and t.lead_id:
                Activity.objects.create(lead=t.lead, kind="task_done", actor=request.user, payload={"text": t.title})
        ser = TaskSerializer(t, data={k: v for k, v in request.data.items() if k != "done"}, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(TaskSerializer(t).data)

    def delete(self, request, pk):
        self.obj(request, pk).delete()
        return Response(status=204)


@api_view(["GET"])
@permission_classes([B2BAccess])
def portfolio(request):
    """R-01 / R-06: сводка за период с динамикой к прошлому периоду."""
    from apps.billing.services import active_subscription
    from apps.listings.services import quota, stats_for

    days = int(request.query_params.get("period", 7))
    listings = Listing.objects.filter(property__workspace=request.workspace)
    if org_perm(request.membership, "view_all_properties") == "own":
        listings = listings.filter(Q(author=request.user) | Q(property__responsible=request.user))
    data = stats_for(listings, days)
    leads = Lead.objects.filter(workspace=request.workspace, created_at__gte=timezone.now() - timedelta(days=days))
    prev = Lead.objects.filter(workspace=request.workspace, created_at__gte=timezone.now() - timedelta(days=days * 2),
                               created_at__lt=timezone.now() - timedelta(days=days))
    data["current"]["leads"] = leads.count()
    data["previous"]["leads"] = prev.count()
    data["new_leads_open"] = Lead.objects.filter(workspace=request.workspace, stage="NEW").count()
    sub = active_subscription(request.workspace)
    data["subscription"] = {"plan": sub.plan.code, "plan_name": sub.plan.names.get("ru"), "ends_at": sub.ends_at,
                            "auto_renew": sub.auto_renew} if sub else None
    data["quota"] = quota(request.user, request.workspace)
    ws = request.workspace
    data["workspace"] = {"id": str(ws.id), "kind": ws.kind, "name": ws.organization.name if ws.organization else ws.name,
                         "role": request.membership.org_role if request.membership else "REALTOR"}
    data["top_listings"] = [{"id": str(l.id), "title": l.title, "views": l.views_count, "favorites": l.favorites_count,
                             "status": l.status} for l in listings.order_by("-views_count")[:5]]
    return Response(data)


@api_view(["POST"])
@permission_classes([B2BAccess])
def presentation_pdf(request):
    """R-11: PDF-презентация объекта без внутренних полей."""
    from apps.listings.views import render_pdf

    prop = Property.objects.filter(workspace=request.workspace, pk=request.data.get("property_id")).first()
    if not prop:
        raise ApiError("not_found", "Объект не найден", 404)
    fields = request.data.get("fields") or ["price", "address", "params", "description", "contacts"]
    a = prop.attributes or {}
    lines = []
    if "price" in fields:
        lines.append(("Цена", f"{int(prop.price or 0):,} {prop.currency}".replace(",", " ")))
    if "address" in fields:
        lines.append(("Адрес", prop.address if not prop.hide_exact_address else prop.address.rsplit(",", 1)[0]))
    if "params" in fields:
        for k, label in [("rooms", "Комнат"), ("area_total", "Площадь, м²"), ("floor", "Этаж"),
                         ("floors_total", "Этажность"), ("year_built", "Год постройки")]:
            if a.get(k):
                lines.append((label, a[k]))
    if "description" in fields and prop.description:
        text = prop.description
        while text:
            lines.append(("Описание" if not any(l[0] == "Описание" for l in lines) else "", text[:70]))
            text = text[70:]
            if len(lines) > 30:
                break
    if "contacts" in fields:
        pro = request.user.role_profiles.filter(status="APPROVED").first()
        lines.append(("Контакт", f"{pro.full_name if pro else request.user.name} · {pro.public_phone if pro else request.user.phone}"))
    photo_ids = request.data.get("photos")
    photos = prop.media.filter(kind="photo", status="READY")
    if photo_ids:
        photos = photos.filter(id__in=photo_ids)
    images = [m.file.path for m in photos[:2] if m.file]
    from apps.rewards.services import track

    track(request.user, "pdf_created")
    return FileResponse(render_pdf(prop.title or str(prop), lines, images), filename="kirpichi-presentation.pdf",
                        content_type="application/pdf")


# ===================== Подбор риелтора (C-40…C-43) =====================
class RealtorRequestSerializer(serializers.ModelSerializer):
    chosen = serializers.SerializerMethodField()

    class Meta:
        model = RealtorRequest
        fields = ["id", "goal", "params", "timing", "channel", "comment", "status", "chosen", "created_at"]
        read_only_fields = ["status"]

    def get_chosen(self, obj):
        p = obj.chosen_pro
        if not p:
            return None
        return {"id": str(p.id), "name": p.full_name, "type_label": role_label(p), "phone": p.public_phone,
                "whatsapp": p.whatsapp, "telegram": p.telegram,
                "lead_stage": obj.lead.stage if obj.lead else None}


def pro_card(p, request):
    return {"id": str(p.id), "name": p.full_name, "type_label": role_label(p),
            "organization": p.organization.name if p.organization else None,
            "photo": abs_url(request, p.photo.url) if p.photo else None,
            "initials": "".join(x[0] for x in (p.full_name or "?").split()[:2]).upper(),
            "experience_years": p.experience_years, "rating": float(p.rating), "reviews_count": p.reviews_count,
            "districts": [d.name_ru for d in p.districts.all()[:3]], "specializations": p.specializations,
            "listings_count": Listing.objects.filter(author=p.account, status="PUBLISHED").count()}


class RealtorRequests(APIView):
    permission_classes = [IsAuthenticatedActive]

    def get(self, request):
        qs = RealtorRequest.objects.filter(client=request.user).order_by("-created_at")
        return Response(RealtorRequestSerializer(qs, many=True).data)

    def post(self, request):
        if not request.data.get("consent"):
            raise ApiError("consent_required", "Нужно согласие на передачу контакта выбранному специалисту", 400)
        ser = RealtorRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        req = ser.save(client=request.user)
        return Response(RealtorRequestSerializer(req).data, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def realtor_request_detail(request, pk):
    req = RealtorRequest.objects.filter(client=request.user, pk=pk).first()
    if not req:
        raise ApiError("not_found", "Запрос не найден", 404)
    return Response(RealtorRequestSerializer(req).data)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def realtor_request_matches(request, pk):
    req = RealtorRequest.objects.filter(client=request.user, pk=pk).first()
    if not req:
        raise ApiError("not_found", "Запрос не найден", 404)
    return Response([pro_card(p, request) for p in services.match_pros(req)])


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def realtor_request_choose(request, pk):
    req = RealtorRequest.objects.filter(client=request.user, pk=pk).first()
    pro = RoleProfile.objects.filter(pk=request.data.get("pro_id"), status="APPROVED").first()
    if not req or not pro:
        raise ApiError("not_found", "Не найдено", 404)
    services.choose_pro(req, pro, request.user)
    return Response(RealtorRequestSerializer(req).data)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def realtor_request_cancel(request, pk):
    req = RealtorRequest.objects.filter(client=request.user, pk=pk).first()
    if not req:
        raise ApiError("not_found", "Запрос не найден", 404)
    services.cancel_request(req)
    return Response(RealtorRequestSerializer(req).data)


@api_view(["GET", "PATCH"])
@permission_classes([B2BAccess])
def my_pro_profile(request):
    """R-31: редактирование публичного профиля специалиста."""
    from apps.accounts.views import RoleProfileSerializer

    rp = request.user.role_profiles.filter(status="APPROVED").first()
    if not rp:
        raise ApiError("role_required", "Нет одобренной роли", 403)
    if request.method == "PATCH":
        allowed = {k: v for k, v in request.data.items() if k in (
            "about", "experience_years", "specializations", "district_ids", "public_phone", "whatsapp", "telegram",
            "photo", "full_name")}
        ser = RoleProfileSerializer(rp, data=allowed, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
    return Response(RoleProfileSerializer(rp, context={"request": request}).data)


@api_view(["GET"])
@permission_classes([B2BAccess])
def team_members(request):
    if not request.membership:
        return Response([{"id": str(request.user.id), "name": request.user.name, "role": "REALTOR"}])
    return Response([{"id": str(m.account_id), "name": m.account.name, "role": m.org_role, "status": m.status}
                     for m in request.membership.organization.memberships.select_related("account")])
