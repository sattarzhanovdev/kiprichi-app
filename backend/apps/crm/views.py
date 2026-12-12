import io
from datetime import timedelta

from django.db.models import Count, Q, Sum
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
from apps.core.utils import ApiError, abs_url, audit, idempotent, person_photo
from apps.listings.models import Complex, Layout, Listing, Property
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
    origin_name = serializers.CharField(source="origin_workspace.name", read_only=True, default=None)

    class Meta:
        model = Contact
        fields = ["id", "name", "phone", "messenger_pref", "request", "responsible", "responsible_name", "tags",
                  "legal_basis", "source", "notes", "leads_count", "transfer_consent_at", "origin_name",
                  "created_at", "updated_at"]
        read_only_fields = ["transfer_consent_at"]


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
        from apps.listings.models import Conversation

        data["conversation_id"] = Conversation.objects.filter(
            lead__contact=c, seller=request.user, realtor_request__status="CHOSEN",
            realtor_request__lead__contact=c, realtor_request__chosen_pro__account=request.user,
        ).values_list("id", flat=True).first()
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
    if r.get("rooms") == "4+":
        qs = qs.filter(rooms__gte=4)
    elif r.get("rooms"):
        qs = qs.filter(rooms=r["rooms"])
    category = r.get("category")
    if isinstance(category, str) and category:
        qs = qs.filter(category__code=category)
    area = str(r.get("area_min", ""))
    if area.isascii() and area.isdecimal() and len(area) <= 7:
        qs = qs.filter(area__gte=int(area))
    authors = r.get("author_type")
    if isinstance(authors, list):
        selected = [kind for kind in ("OWNER", "REALTOR", "AGENCY", "DEVELOPER") if kind in authors]
        if selected:
            qs = qs.filter(author_type__in=selected)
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

    def delete(self, request, pk):
        """Удаление лида: история по лиду удаляется, контакт клиента и задачи остаются (задачи отвязываются)."""
        lead = self.obj(request, pk)
        audit("crm.lead_delete", lead, request.user, before={"contact": str(lead.contact_id), "stage": lead.stage},
              request=request)
        lead.delete()
        return Response(status=204)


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
    lead_scope = org_perm(request.membership, "view_clients")
    leads = Lead.objects.filter(workspace=request.workspace) if lead_scope else Lead.objects.none()
    if lead_scope == "own":
        leads = leads.filter(responsible=request.user)
    now = timezone.now()
    current = now - timedelta(days=days)
    previous = now - timedelta(days=days * 2)
    data["current"]["leads"] = leads.filter(created_at__gte=current).count()
    data["previous"]["leads"] = leads.filter(created_at__gte=previous, created_at__lt=current).count()
    data["new_leads_open"] = leads.filter(stage="NEW").count()
    sub = active_subscription(request.workspace)
    data["subscription"] = {"plan": sub.plan.code, "plan_name": sub.plan.names.get("ru"), "ends_at": sub.ends_at,
                            "auto_renew": sub.auto_renew} if sub else None
    data["quota"] = quota(request.user, request.workspace)
    ws = request.workspace
    org_type = ws.organization.type if ws.organization_id else None
    data["workspace"] = {"id": str(ws.id), "kind": ws.kind, "name": ws.organization.name if ws.organization else ws.name,
                         "role": request.membership.org_role if request.membership else "REALTOR", "org_type": org_type}
    data["top_listings"] = [{"id": str(l.id), "title": l.title, "views": l.views_count, "favorites": l.favorites_count,
                             "status": l.status} for l in listings.order_by("-views_count")[:5]]
    if org_type:
        overview = {
            "stages": dict(leads.order_by().values_list("stage").annotate(total=Count("id"))),
            "can_view_leads": bool(lead_scope),
        }
        if org_type == "AGENCY" and request.membership.org_role in ("OWNER", "MANAGER"):
            team = ws.organization.memberships.filter(status="ACTIVE").select_related("account")
            overview["team_count"] = team.count()
            overview["team"] = [{"id": str(member.id), "name": member.account.name, "role": member.org_role}
                                for member in team[:6]]
        if org_type == "COMPANY":
            overview["published"] = listings.filter(status="PUBLISHED").count()
            overview["pending"] = listings.filter(status="PENDING").count()
        if org_type == "DEVELOPER":
            projects = _developer_projects(ws)
            overview["project_count"] = projects.count()
            overview["layouts"] = Layout.objects.filter(complex__organization=ws.organization).count()
            overview["units_free"] = Layout.objects.filter(complex__organization=ws.organization).aggregate(
                total=Sum("units_free", default=0),
            )["total"]
            overview["project_requests"] = leads.filter(source="COMPLEX_FORM").count()
            overview["projects"] = [_project_data(project, request) for project in projects[:4]]
        data["overview"] = overview
    return Response(data)


def _developer_projects(workspace):
    return Complex.objects.filter(organization_id=workspace.organization_id).select_related("city").annotate(
        buildings_count=Count("buildings", distinct=True), layouts_count=Count("layouts", distinct=True),
    ).order_by("name", "id")


def _project_data(project, request):
    return {
        "id": str(project.id), "name": project.name, "city": project.city.name_ru, "address": project.address,
        "cover": abs_url(request, project.cover.url) if project.cover else None,
        "deadline": project.deadline, "status": project.status,
        "buildings": project.buildings_count, "layouts": project.layouts_count,
    }


@api_view(["GET"])
@permission_classes([B2BAccess])
def development_projects(request):
    workspace = request.workspace
    if not workspace.organization_id or workspace.organization.type != "DEVELOPER":
        raise ApiError("permission_denied", "Раздел доступен в кабинете застройщика", 403)
    paginator = CursorPagination()
    projects = paginator.paginate_queryset(_developer_projects(workspace), request)
    return paginator.get_paginated_response([_project_data(project, request) for project in projects])


@api_view(["POST"])
@permission_classes([B2BAccess])
def presentation_pdf(request):
    """R-11: PDF-презентация объекта без внутренних полей.

    `preview: true` — вернуть JSON с картинками страниц и самим PDF (base64), чтобы приложение
    показало предпросмотр и отправило ровно этот файл. Без флага — сразу PDF-файл.
    """
    import base64

    from .presentation import render_pdf_bytes, render_preview

    prop = Property.objects.filter(workspace=request.workspace, pk=request.data.get("property_id")).first()
    if not prop:
        raise ApiError("not_found", "Объект не найден", 404)
    deck = _presentation_deck(request, prop)
    pdf = render_pdf_bytes(deck)
    from apps.rewards.services import track

    if request.data.get("preview"):
        return Response({"pages": render_preview(deck, scale=1.6), "pdf": base64.b64encode(pdf).decode(),
                         "filename": _presentation_filename(prop)})
    track(request.user, "pdf_created")
    return FileResponse(io.BytesIO(pdf), filename=_presentation_filename(prop), content_type="application/pdf")


@api_view(["POST"])
@permission_classes([B2BAccess])
def presentation_sent(request):
    """Отметка «презентация отправлена» — для заданий и аналитики (сам файл уже у клиента)."""
    from apps.rewards.services import track

    track(request.user, "pdf_created")
    return Response({"ok": True})


def _presentation_filename(prop):
    import re

    base = re.sub(r"[^\w\- ]+", "", (prop.title or prop.address or "obekt"))[:40].strip().replace(" ", "-")
    return f"kirpichi-{base or 'obekt'}.pdf"


def _fmt_num(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return str(v)
    return f"{f:,.0f}".replace(",", " ") if f == int(f) else f"{f:,.1f}".replace(",", " ").replace(".", ",")


def _fmt_phone(p):
    d = "".join(ch for ch in (p or "") if ch.isdigit())
    if len(d) == 12 and d.startswith("996"):
        return f"+996 {d[3:6]} {d[6:9]} {d[9:]}"
    return p or ""


def _presentation_deck(request, prop):
    from apps.core.models import AttributeDefinition

    from .presentation import Contact as DeckContact, Deck

    fields = request.data.get("fields") or ["price", "address", "params", "description", "contacts"]
    a = prop.attributes or {}
    defs = list(AttributeDefinition.objects.filter(category=prop.category, public=True).prefetch_related("options")) \
        if prop.category else []

    def fmt(d, v):
        if v in (None, "", [], False) and d.type != "bool":
            return None
        if d.type == "bool":
            return "Есть" if v else None
        opts = {o.code: o.names.get("ru") or o.code for o in d.options.all()}
        if d.type == "enum":
            return opts.get(v, v)
        if d.type == "multienum":
            return ", ".join(opts.get(x, x) for x in (v or [])) or None
        if d.code == "floor" and a.get("floors_total"):
            return f"{_fmt_num(v)} из {_fmt_num(a['floors_total'])}"
        text = _fmt_num(v) if d.type in ("int", "decimal") and d.code != "year_built" else str(v)
        return f"{text} {d.unit}".strip()

    facts, specs = [], []
    if "params" in fields:
        for d in defs:
            v = fmt(d, a.get(d.code))
            if v is None:
                continue
            label = d.names.get("ru") or d.code
            if d.key and len(facts) < 4 and d.type != "bool":
                facts.append((label, v))
            elif not (d.code == "floors_total" and a.get("floor")):
                specs.append((label, v))
        # верхний ряд — до 4 карточек: добираем из остальных коротких параметров
        for item in list(specs):
            if len(facts) >= 4:
                break
            if len(str(item[1])) <= 14 and item[1] != "Есть":
                facts.append(item)
                specs.remove(item)

    cur = {"USD": "$", "KGS": "сом"}.get(prop.currency, prop.currency)
    price = note = ""
    if "price" in fields and prop.price:
        price = f"{_fmt_num(prop.price)} {cur}" + (" / мес" if prop.deal_type == "RENT" else "")
        area = a.get("area_total")
        if area and prop.deal_type != "RENT":
            try:
                note = f"{_fmt_num(round(float(prop.price) / float(area)))} {cur} за м²"
            except (TypeError, ValueError, ZeroDivisionError):
                pass

    address = ""
    if "address" in fields:
        addr = prop.address.rsplit(",", 1)[0] if prop.hide_exact_address and "," in prop.address else prop.address
        parts = [f"{prop.district.name_ru} р-н" if prop.district else None, addr]
        address = ", ".join(x for x in parts if x)

    contact = None
    if "contacts" in fields:
        pro = request.user.role_profiles.filter(status="APPROVED").select_related("organization").first()
        name = (pro.full_name if pro else "") or getattr(request.user, "name", "") or "Специалист"
        caption = (pro.organization.name if pro and pro.organization else "") or (role_label(pro) if pro else "")
        phone = _fmt_phone((pro.public_phone if pro else "") or getattr(request.user, "phone", ""))
        extra = " · ".join(x for x in [("WhatsApp" if pro and pro.whatsapp else ""),
                                       (f"Telegram {pro.telegram}" if pro and pro.telegram else "")] if x)
        photo = pro.photo.path if pro and pro.photo else None
        contact = DeckContact(name=name, caption=caption, phone=phone, extra=extra, photo=photo)

    photo_ids = request.data.get("photos")
    photos = prop.media.filter(kind="photo", status="READY").order_by("-is_cover", "sort", "created_at")
    paths = []
    if photo_ids:
        by_id = {str(m.id): m for m in photos.filter(id__in=photo_ids)}
        ordered = [by_id[str(i)] for i in photo_ids if str(i) in by_id]
    else:
        ordered = list(photos)
    for m in ordered[:7]:
        if m.file:
            try:
                paths.append(m.file.path)
            except (NotImplementedError, ValueError):
                pass

    deal = {"SALE": "Продажа", "RENT": "Аренда"}.get(prop.deal_type, "")
    cat = prop.category.names.get("ru") if prop.category else ""
    rooms, area = a.get("rooms"), a.get("area_total")
    noun = {"apartment": "квартира", "new_building": "квартира в новостройке", "house": "дом", "room": "комната",
            "commercial": "коммерческое помещение", "land": "участок"}.get(prop.category.code if prop.category else "", "объект")
    auto = " ".join(x for x in [f"{rooms}-комн." if rooms and noun.startswith("квартира") else "", noun] if x)
    auto = auto[0].upper() + auto[1:] + (f", {_fmt_num(area)} м²" if area else "")
    title = prop.title or auto
    return Deck(
        title=title, kicker=" · ".join(x for x in [deal, cat] if x), price=price, price_note=note,
        bargain=bool(prop.bargain and price), address=address, facts=facts, specs=specs,
        description=(prop.description or "").strip() if "description" in fields else "",
        photos=paths, contact=contact, date=timezone.localdate().strftime("%d.%m.%Y"),
    )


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
                "lead_stage": obj.lead.stage if obj.lead else None,
                "conversation_id": obj.conversations.filter(seller_id=p.account_id).values_list("id", flat=True).first()
                if obj.status == "CHOSEN" else None}


def pro_card(p, request):
    return {"id": str(p.id), "name": p.full_name, "type_label": role_label(p),
            "organization": p.organization.name if p.organization else None,
            "photo": person_photo(request, p),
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
    req = services.choose_pro(req, pro, request.user)
    return Response(RealtorRequestSerializer(req).data)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def realtor_request_cancel(request, pk):
    req = RealtorRequest.objects.filter(client=request.user, pk=pk).first()
    if not req:
        raise ApiError("not_found", "Запрос не найден", 404)
    req = services.cancel_request(req)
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
