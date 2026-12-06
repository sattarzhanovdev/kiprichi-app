from decimal import Decimal, InvalidOperation

from django.db.models import Count, Q
from django.http import Http404, HttpResponse
from django.utils import timezone
from django.utils.html import escape
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Account, Membership, RoleProfile
from apps.core.pagination import CursorPagination
from apps.core.permissions import B2BAccess, org_perm, require_org_perm
from apps.core.utils import ApiError, audit, client_ip, idempotent, mask_phone
from apps.crm.models import Activity, Contact

from . import services
from .models import ConsentRequest, Offer, OfferItem, Purchase, PurchaseItem, WalletEntry


def _page(request, qs, fn, view=None):
    p = CursorPagination()
    page = p.paginate_queryset(qs, request, view)
    return p.get_paginated_response([fn(x) for x in page])


def _visible_contacts(request):
    scope = org_perm(request.membership, "view_clients")
    if not scope:
        raise ApiError("permission_denied", "Нет доступа к клиентам", 403)
    qs = Contact.objects.filter(workspace=request.workspace, deleted_at__isnull=True)
    return qs.filter(responsible=request.user) if scope == "own" else qs


def _offer_json(o, request, items=False):
    mine = o.seller_workspace_id == request.workspace.id
    stats = o.items.aggregate(
        total=Count("id"),
        available=Count("id", filter=Q(status=OfferItem.AVAILABLE)),
        sold=Count("id", filter=Q(status=OfferItem.SOLD)),
        consented=Count("id", filter=Q(status=OfferItem.AVAILABLE, contact__transfer_consent_at__isnull=False)),
    )
    data = {
        "id": str(o.id), "title": o.title, "description": o.description, "kind": o.kind, "status": o.status,
        "price_per_contact": str(o.price_per_contact), "city": o.city.name() if o.city else None,
        "seller": o.seller_workspace.name, "mine": mine,
        "recipient": ({"name": o.recipient.name, "phone": mask_phone(o.recipient.phone)} if o.recipient else None),
        "created_at": o.created_at, **stats,
    }
    if items:
        rows = []
        for it in o.items.select_related("contact").order_by("created_at"):
            row = {"id": str(it.id), "status": it.status, "summary": it.summary,
                   "has_consent": bool(it.contact.transfer_consent_at)}
            if mine:  # продавец видит, кого выставил
                row["contact"] = {"id": str(it.contact_id), "name": it.contact.name, "phone": it.contact.phone}
            rows.append(row)
        data["items"] = rows
        data["commission_pct"] = str(services.commission_pct())
    return data


def _purchase_item_json(pi, side):
    data = {"id": str(pi.id), "status": pi.status, "price": str(pi.price), "commission": str(pi.commission),
            "summary": pi.item.summary, "settled_at": pi.settled_at,
            "consent_expires_at": getattr(getattr(pi, "consent_request", None), "expires_at", None)}
    if side == "bought" and pi.delivered_contact_id:
        c = pi.delivered_contact
        data["contact"] = {"id": str(c.id), "name": c.name, "phone": c.phone}
    if side == "sold":
        data["contact"] = {"id": str(pi.item.contact_id), "name": pi.item.contact.name}
    return data


# ---------- Кошелёк ----------

@api_view(["GET"])
@permission_classes([B2BAccess])
def wallet(request):
    require_org_perm(request, "billing")
    w = services.wallet_of(request.workspace)
    resp = _page(request, WalletEntry.objects.filter(wallet=w), lambda e: {
        "id": str(e.id), "amount": str(e.amount), "balance_after": str(e.balance_after), "kind": e.kind,
        "title": e.title, "created_at": e.created_at})
    resp.data["balance"] = str(w.balance)
    resp.data["commission_pct"] = str(services.commission_pct())
    return resp


class Topup(APIView):
    permission_classes = [B2BAccess]

    @idempotent("exchange.topup")
    def post(self, request):
        require_org_perm(request, "billing")
        from apps.billing.services import create_order

        try:
            amount = Decimal(str(request.data.get("amount")))
        except (InvalidOperation, TypeError):
            raise ApiError("validation_error", "Укажите сумму", 400)
        order = create_order(request.user, request.workspace, product_code="wallet_topup", amount=amount,
                             idempotency_key=request.headers.get("Idempotency-Key"),
                             return_url=request.data.get("return_url", ""))
        return Response({"order_id": str(order.id), "amount": str(order.amount),
                         "payment_url": getattr(order, "payment_url", None)}, status=201)


# ---------- Подборки ----------

class Offers(APIView):
    permission_classes = [B2BAccess]

    def get(self, request):
        scope = request.query_params.get("scope", "market")
        qs = Offer.objects.select_related("seller_workspace", "city", "recipient")
        if scope == "mine":
            qs = qs.filter(seller_workspace=request.workspace)
        elif scope == "incoming":
            qs = qs.filter(kind=Offer.DIRECT, recipient=request.user, status="ACTIVE") \
                .exclude(seller_workspace=request.workspace)
        else:
            qs = qs.filter(kind=Offer.MARKET, status="ACTIVE").exclude(seller_workspace=request.workspace)
            if request.query_params.get("city"):
                qs = qs.filter(city_id=request.query_params["city"])
            if request.query_params.get("q"):
                qs = qs.filter(Q(title__icontains=request.query_params["q"]) |
                               Q(description__icontains=request.query_params["q"]))
        return _page(request, qs.order_by("-created_at"), lambda o: _offer_json(o, request), self)

    def post(self, request):
        require_org_perm(request, "sharing")
        ids = request.data.get("contact_ids") or []
        if not isinstance(ids, list):
            raise ApiError("validation_error", "contact_ids — список", 400)
        contacts = list(_visible_contacts(request).filter(pk__in=ids[:services.MAX_OFFER_ITEMS + 1]))
        if len(contacts) != len(set(ids)):
            raise ApiError("not_found", "Часть контактов не найдена или недоступна", 404)
        kind = request.data.get("kind", Offer.MARKET)
        recipient = None
        if kind == Offer.DIRECT:
            recipient = _find_realtor(request.data.get("recipient_phone", ""))
            if recipient.id == request.user.id:
                raise ApiError("validation_error", "Нельзя передать контакты самому себе", 400)
        elif kind != Offer.MARKET:
            raise ApiError("validation_error", "Неизвестный тип подборки", 400)
        title = (request.data.get("title") or "").strip()
        if not title:
            raise ApiError("validation_error", "Назовите подборку", 400, {"fields": {"title": ["Обязательное поле"]}})
        try:
            price = Decimal(str(request.data.get("price_per_contact") or 0))
        except InvalidOperation:
            raise ApiError("validation_error", "Неверная цена", 400)
        offer = services.create_offer(request.workspace, request.user, contacts, title,
                                      request.data.get("description", ""), price, kind, recipient)
        return Response(_offer_json(offer, request, items=True), status=201)


def _find_realtor(raw_phone):
    from apps.accounts.services import normalize_phone

    phone = normalize_phone(raw_phone)
    acc = Account.objects.filter(phone=phone, is_blocked=False, deleted_at__isnull=True).first()
    if not acc or not RoleProfile.objects.filter(account=acc, status="APPROVED").exists():
        raise ApiError("recipient_not_found", "Риелтор с таким номером не найден в «Кирпичах»", 404)
    return acc


@api_view(["GET"])
@permission_classes([B2BAccess])
def recipient_lookup(request):
    acc = _find_realtor(request.query_params.get("phone", ""))
    rp = RoleProfile.objects.filter(account=acc, status="APPROVED").select_related("organization").first()
    return Response({"id": str(acc.id), "name": rp.full_name or acc.name,
                     "organization": rp.organization.name if rp.organization else None,
                     "same_organization": bool(request.membership and Membership.objects.filter(
                         account=acc, organization=request.membership.organization, status="ACTIVE").exists())})


def _get_offer(request, pk):
    o = Offer.objects.select_related("seller_workspace", "city", "recipient").filter(pk=pk).first()
    visible = o and (o.seller_workspace_id == request.workspace.id or
                     (o.kind == Offer.MARKET and o.status == "ACTIVE") or
                     (o.kind == Offer.DIRECT and o.recipient_id == request.user.id))
    if not visible:
        raise ApiError("not_found", "Подборка не найдена", 404)
    return o


@api_view(["GET"])
@permission_classes([B2BAccess])
def offer_detail(request, pk):
    return Response(_offer_json(_get_offer(request, pk), request, items=True))


@api_view(["POST"])
@permission_classes([B2BAccess])
def offer_cancel(request, pk):
    o = _get_offer(request, pk)
    if o.seller_workspace_id != request.workspace.id:
        raise ApiError("not_owner", "Снять можно только свою подборку", 403)
    require_org_perm(request, "sharing")
    services.cancel_offer(o, request.user)
    return Response(_offer_json(o, request, items=True))


class OfferBuy(APIView):
    permission_classes = [B2BAccess]

    @idempotent("exchange.buy")
    def post(self, request, pk):
        o = _get_offer(request, pk)
        if o.price_per_contact > 0:
            require_org_perm(request, "billing")
        ids = request.data.get("item_ids") or None
        purchase = services.buy(o, request.workspace, request.user, ids)
        return Response({"purchase_id": str(purchase.id), "total": str(purchase.total),
                         "items": purchase.items.count(), "awaiting_consent": purchase.awaiting}, status=201)


@api_view(["GET"])
@permission_classes([B2BAccess])
def purchases(request):
    services.expire_stale()
    side = request.query_params.get("side", "bought")
    if side == "sold":
        qs = Purchase.objects.filter(offer__seller_workspace=request.workspace)
    else:
        qs = Purchase.objects.filter(buyer_workspace=request.workspace)
    qs = qs.select_related("offer__seller_workspace", "buyer_workspace").order_by("-created_at")

    def row(p):
        items = p.items.select_related("item__contact", "delivered_contact", "consent_request")
        counts = {s: 0 for s in (PurchaseItem.DELIVERED, PurchaseItem.AWAITING, PurchaseItem.DECLINED, PurchaseItem.EXPIRED)}
        for it in items:
            counts[it.status] = counts.get(it.status, 0) + 1
        return {"id": str(p.id), "offer": {"id": str(p.offer_id), "title": p.offer.title},
                "counterparty": p.buyer_workspace.name if side == "sold" else p.offer.seller_workspace.name,
                "total": str(p.total), "created_at": p.created_at, "counts": counts,
                "items": [_purchase_item_json(it, side) for it in items]}

    return _page(request, qs, row)


# ---------- Контакты ----------

@api_view(["POST"])
@permission_classes([B2BAccess])
def contact_consent(request, pk):
    """Заранее спросить клиента, можно ли передавать его контакт другим риелторам."""
    c = _visible_contacts(request).filter(pk=pk).first()
    if not c:
        raise ApiError("not_found", "Клиент не найден", 404)
    if c.transfer_consent_at:
        return Response({"status": "APPROVED", "at": c.transfer_consent_at})
    req = services.request_consent(c, request.user)
    return Response({"status": req.status, "channel": req.channel, "expires_at": req.expires_at,
                     "url": services.consent_url(req.token) if req.channel == "none" else None})


@api_view(["POST"])
@permission_classes([B2BAccess])
def contact_reassign(request, pk):
    """Передача клиента коллеге внутри организации: данные остаются у организации, меняется ответственный."""
    if request.membership is None:
        raise ApiError("validation_error", "Передача коллеге доступна в кабинете организации", 400)
    c = _visible_contacts(request).filter(pk=pk).first()
    if not c:
        raise ApiError("not_found", "Клиент не найден", 404)
    target = Membership.objects.filter(organization=request.membership.organization, account_id=request.data.get("account_id"),
                                       status="ACTIVE").select_related("account").first()
    if not target:
        raise ApiError("not_found", "Сотрудник не найден", 404)
    before = str(c.responsible_id) if c.responsible_id else None
    c.responsible = target.account
    c.save(update_fields=["responsible", "updated_at"])
    c.leads.exclude(stage__in=["WON", "LOST"]).update(responsible=target.account)
    Activity.objects.create(contact=c, kind="note", actor=request.user,
                            payload={"text": f"Клиент передан сотруднику {target.account.name}"})
    audit("crm.contact_reassign", c, request.user, {"responsible": before}, {"responsible": str(target.account_id)},
          request=request, workspace_id=request.workspace.id)
    from apps.core.utils import notify

    notify(target.account, "lead_assigned", "Вам передан клиент", f"{request.user.name or 'Коллега'} передал(а) клиента",
           f"/clients/{c.id}", "b2b")
    return Response({"responsible": str(target.account_id), "responsible_name": target.account.name})


# ---------- Публичная страница согласия ----------

PAGE = """<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Кирпичи · согласие</title><style>
body{{font-family:-apple-system,Inter,Segoe UI,sans-serif;max-width:520px;margin:0 auto;padding:28px 20px;color:#000;line-height:1.5}}
h1{{font-size:24px;letter-spacing:-.3px;margin:0 0 12px}}p{{color:#30343b}}.muted{{color:#6f737b;font-size:13px}}
.box{{background:#f3f3f7;border-radius:12px;padding:14px 16px;margin:16px 0}}
button{{font:inherit;font-weight:600;border:0;border-radius:12px;height:52px;width:100%;margin-top:10px;cursor:pointer}}
.yes{{background:#ff5900;color:#fff}}.no{{background:#fff;border:1px solid #d9dde5;color:#000}}
</style></head><body><h1>{title}</h1>{body}</body></html>"""


def _q(name):
    """Название в кавычках-ёлочках без двойных кавычек: АН «Ордо» остаётся как есть."""
    name = escape(name)
    return name if "«" in name else f"«{name}»"


@csrf_exempt
def consent_page(request, token):
    req = ConsentRequest.objects.select_related("contact__workspace").filter(token=token).first()
    if not req:
        raise Http404
    if request.method == "POST":
        services.decide_consent(req, request.POST.get("answer") == "yes", client_ip(request))
        req.refresh_from_db()
    elif req.status == "PENDING" and req.expires_at < timezone.now():
        services.decide_consent(req, approve=False)
        req.refresh_from_db()
    if req.status == "PENDING":
        who = f"риелтору {_q(req.recipient_name)}" if req.recipient_name else "другим проверенным риелторам «Кирпичей»"
        body = f"""<p>Ваш риелтор из {_q(req.contact.workspace.name)} просит разрешения передать ваше имя, телефон
и параметры поиска {who}, чтобы вам подобрали варианты.</p>
<div class="box">Передаются: имя, телефон, что вы ищете.<br>Не передаются: переписка и заметки риелтора.</div>
<form method="post"><button class="yes" name="answer" value="yes">Разрешаю</button>
<button class="no" name="answer" value="no">Не разрешаю</button></form>
<p class="muted">Ссылка действует до {timezone.localtime(req.expires_at):%d.%m.%Y}. Без вашего согласия номер никому не передаётся.
Отозвать согласие можно в поддержке «Кирпичей».</p>"""
        return HttpResponse(PAGE.format(title="Можно передать ваш контакт?", body=body))
    text = {"APPROVED": ("Спасибо!", "Согласие получено. Риелтор свяжется с вами."),
            "DECLINED": ("Готово", "Ваш номер не будет передан."),
            "EXPIRED": ("Ссылка устарела", "Срок ответа истёк — ваш номер не передан.")}[req.status]
    return HttpResponse(PAGE.format(title=text[0], body=f"<p>{text[1]}</p>"))
