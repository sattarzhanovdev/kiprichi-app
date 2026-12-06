"""Деньги и передача контактов на бирже. Все денежные операции — в транзакции с блокировкой кошелька."""
import logging
import secrets
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Consent, Workspace
from apps.core.models import Category, City, ConfigKey, District
from apps.core.utils import ApiError, audit, mask_phone, notify

from .models import ConsentRequest, Offer, OfferItem, Purchase, PurchaseItem, Wallet, WalletEntry

log = logging.getLogger("kirpichi")

CONSENT_DAYS = 7
MAX_OFFER_ITEMS = 500


def commission_pct():
    try:
        return Decimal(str(ConfigKey.get("exchange_commission_pct", 10)))
    except Exception:
        return Decimal("10")


def money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# ---------- Кошелёк ----------

def wallet_of(workspace, lock=False):
    wallet, _ = Wallet.objects.get_or_create(workspace=workspace)
    if lock:
        wallet = Wallet.objects.select_for_update().get(pk=wallet.pk)
    return wallet


def post_entry(workspace, amount, kind, title, key, reference=None, actor=None, comment="", allow_negative=False):
    """Единственный способ изменить баланс. Повтор с тем же key ничего не меняет."""
    amount = money(amount)
    with transaction.atomic():
        wallet = wallet_of(workspace, lock=True)
        existing = WalletEntry.objects.filter(idempotency_key=key).first()
        if existing:
            return existing
        new_balance = wallet.balance + amount
        if new_balance < 0 and not allow_negative:
            raise ApiError("insufficient_funds", "Недостаточно средств на балансе", 402,
                           {"balance": str(wallet.balance), "required": str(-amount)})
        wallet.balance = new_balance
        wallet.save(update_fields=["balance", "updated_at"])
        return WalletEntry.objects.create(
            wallet=wallet, amount=amount, balance_after=new_balance, kind=kind, title=title[:200],
            reference_type=reference.__class__.__name__ if reference is not None else "",
            reference_id=str(getattr(reference, "pk", "") or ""), idempotency_key=key, actor=actor, comment=comment)


def credit_topup(order):
    """Вызывается из billing.grant после подтверждённой оплаты пополнения."""
    post_entry(order.workspace, order.amount, "TOPUP", "Пополнение баланса", f"topup:{order.id}", order, order.account)
    notify(order.account, "payment_ok", "Баланс пополнен", f"+{order.amount:.0f} сом", "/exchange/wallet", "b2b")


# ---------- Обезличивание ----------

DEAL = {"SALE": "Покупка", "RENT": "Аренда", "DAILY": "Посуточно", "BUY": "Покупка", "SELL": "Продажа",
        "RENT_OUT": "Сдать в аренду"}


def summarize(contact):
    """Что видит покупатель до передачи: только параметры запроса, без имени, телефона и заметок."""
    r = contact.request or {}
    category = r.get("category")
    cat_name = None
    if isinstance(category, str) and category:
        cat = Category.objects.filter(code=category).first()
        cat_name = cat.names.get("ru") if cat and isinstance(cat.names, dict) else category
    city = City.objects.filter(pk=r.get("city")).first() if _is_uuid(r.get("city")) else None
    district_ids = [d for d in (r.get("districts") or []) if _is_uuid(d)]
    districts = [d.name() for d in District.objects.filter(pk__in=district_ids)] if district_ids else []
    budget = r.get("budget_max") or r.get("price_max") or r.get("budget")
    return {
        "deal": DEAL.get(str(r.get("deal") or r.get("goal") or "").upper()),
        "category": cat_name,
        "rooms": r.get("rooms") or None,
        "area_min": r.get("area_min") or None,
        "budget_max": budget or None,
        "currency": r.get("currency") or ("USD" if budget else None),
        "city": city.name() if city else None,
        "districts": districts,
        "has_consent": bool(contact.transfer_consent_at),
        "leads_count": contact.leads.count(),
        "added": contact.created_at.strftime("%Y-%m"),
    }


def _is_uuid(value):
    import uuid

    try:
        uuid.UUID(str(value))
        return True
    except (TypeError, ValueError):
        return False


# ---------- Подборки ----------

@transaction.atomic
def create_offer(workspace, user, contacts, title, description="", price=0, kind=Offer.MARKET, recipient=None):
    contacts = list(contacts)
    if not contacts:
        raise ApiError("validation_error", "Выберите хотя бы один контакт", 400)
    if len(contacts) > MAX_OFFER_ITEMS:
        raise ApiError("validation_error", f"Не больше {MAX_OFFER_ITEMS} контактов в одной подборке", 400)
    price = money(price or 0)
    if price < 0 or price > 100000:
        raise ApiError("validation_error", "Цена за контакт — от 0 до 100 000 сом", 400)
    if kind == Offer.MARKET and price == 0:
        raise ApiError("validation_error", "Укажите цену: бесплатно можно передать только конкретному риелтору", 400)
    if kind == Offer.MARKET:
        empty = [c for c in contacts if not any((c.request or {}).get(k) for k in
                                                ("deal", "category", "rooms", "budget_max", "districts", "city"))]
        if empty:
            raise ApiError("request_required", "Укажите, что ищет клиент: без запроса карточку на бирже никто не купит",
                           400, {"contact_ids": [str(c.id) for c in empty], "names": [c.name for c in empty][:5]})
    busy = OfferItem.objects.filter(contact__in=contacts, status=OfferItem.AVAILABLE, offer__status="ACTIVE") \
        .values_list("contact_id", flat=True)
    if busy:
        raise ApiError("contact_busy", "Часть контактов уже выставлена в другой подборке", 409,
                       {"contact_ids": [str(c) for c in busy]})
    city = None
    for c in contacts:
        city_id = (c.request or {}).get("city")
        if _is_uuid(city_id):
            city = City.objects.filter(pk=city_id).first()
            break
    offer = Offer.objects.create(seller_workspace=workspace, created_by=user, kind=kind, recipient=recipient,
                                 title=title.strip()[:160], description=description.strip()[:2000],
                                 price_per_contact=price, city=city)
    OfferItem.objects.bulk_create([OfferItem(offer=offer, contact=c, summary=summarize(c)) for c in contacts])
    audit("exchange.offer_create", offer, user, after={"items": len(contacts), "price": str(price), "kind": kind},
          workspace_id=workspace.id)
    if recipient:
        notify(recipient, "exchange_offer", "Вам передают контакты",
               f"{workspace.name}: {len(contacts)} шт." + (f" · {price:.0f} сом за контакт" if price else " · бесплатно"),
               f"/exchange/offers/{offer.id}", "b2b")
    return offer


def cancel_offer(offer, user):
    with transaction.atomic():
        offer.status = "CANCELLED"
        offer.save(update_fields=["status", "updated_at"])
        offer.items.filter(status=OfferItem.AVAILABLE).update(status=OfferItem.WITHDRAWN)
    audit("exchange.offer_cancel", offer, user, workspace_id=offer.seller_workspace_id)


# ---------- Покупка ----------

def buy(offer, buyer_workspace, buyer, item_ids=None):
    if offer.status != "ACTIVE":
        raise ApiError("invalid_state", "Подборка уже закрыта", 409)
    if offer.seller_workspace_id == buyer_workspace.id:
        raise ApiError("validation_error", "Нельзя купить свою подборку", 400)
    if offer.kind == Offer.DIRECT and offer.recipient_id != buyer.id:
        raise ApiError("not_found", "Подборка не найдена", 404)
    with transaction.atomic():
        items = OfferItem.objects.select_for_update(of=("self",)).filter(offer=offer, status=OfferItem.AVAILABLE) \
            .select_related("contact")
        if item_ids:
            items = items.filter(pk__in=item_ids)
        items = list(items)
        if not items:
            raise ApiError("sold_out", "Выбранные контакты уже проданы", 409)
        from apps.crm.models import Contact

        own_phones = set(Contact.objects.filter(workspace=buyer_workspace, deleted_at__isnull=True,
                                                phone__in=[i.contact.phone for i in items])
                         .values_list("phone", flat=True))
        items = [i for i in items if i.contact.phone not in own_phones and i.contact.deleted_at is None]
        if not items:
            raise ApiError("already_have", "Эти клиенты уже есть в вашей базе", 409)
        price = offer.price_per_contact
        total = price * len(items)
        purchase = Purchase.objects.create(offer=offer, buyer_workspace=buyer_workspace, buyer=buyer, total=total)
        if total:
            post_entry(buyer_workspace, -total, "PURCHASE", f"Контакты: {offer.title} · {len(items)} шт.",
                       f"purchase:{purchase.id}", purchase, buyer)
        fee = money(price * commission_pct() / 100)
        rows = []
        for item in items:
            item.status = OfferItem.SOLD
            item.save(update_fields=["status", "updated_at"])
            rows.append(PurchaseItem.objects.create(purchase=purchase, item=item, price=price, commission=fee))
        if not offer.items.filter(status=OfferItem.AVAILABLE).exists():
            offer.status = "CLOSED"
            offer.save(update_fields=["status", "updated_at"])
    audit("exchange.purchase", purchase, buyer, after={"items": len(rows), "total": str(total)},
          workspace_id=buyer_workspace.id)
    awaiting = 0
    for row in rows:
        if row.item.contact.transfer_consent_at:
            deliver(row)
        else:
            request_consent(row.item.contact, buyer, purchase_item=row, recipient_name=buyer_workspace.name)
            awaiting += 1
    seller_users = _workspace_people(offer.seller_workspace)
    for person in seller_users:
        notify(person, "exchange_sale", "Контакты куплены",
               f"{buyer_workspace.name}: {len(rows)} шт. Деньги придут по мере согласия клиентов",
               "/exchange/sales", "b2b")
    purchase.awaiting = awaiting
    return purchase


def _workspace_people(workspace):
    if workspace.kind == Workspace.PERSONAL:
        return [workspace.account]
    from apps.accounts.models import Membership

    return [m.account for m in Membership.objects.filter(organization=workspace.organization, org_role="OWNER",
                                                          status="ACTIVE").select_related("account")]


def deliver(row):
    """Клиент согласен → копия контакта у покупателя, деньги продавцу за вычетом комиссии."""
    from apps.crm.models import Activity, Contact

    with transaction.atomic():
        row = PurchaseItem.objects.select_for_update(of=("self",)).select_related("item__contact", "purchase__offer").get(pk=row.pk)
        if row.status == PurchaseItem.DELIVERED:
            return row
        purchase, src = row.purchase, row.item.contact
        dst = Contact.objects.filter(workspace=purchase.buyer_workspace, phone=src.phone, deleted_at__isnull=True).first()
        if not dst:
            dst = Contact.objects.create(
                workspace=purchase.buyer_workspace, account=src.account, name=src.name, phone=src.phone,
                messenger_pref=src.messenger_pref, request=src.request, responsible=purchase.buyer,
                legal_basis="CONSENT_APP" if src.account_id else "CONSENT_VERBAL", source="EXCHANGE",
                transfer_consent_at=src.transfer_consent_at, origin_workspace=purchase.offer.seller_workspace)
            Activity.objects.create(contact=dst, kind="note", actor=purchase.buyer,
                                    payload={"text": f"Получен через биржу контактов от {purchase.offer.seller_workspace.name}"})
            from apps.crm.models import Lead

            # Сразу в воронку покупателя; уведомление о передаче отправляется ниже, без второго «новый лид».
            Lead.objects.create(workspace=purchase.buyer_workspace, contact=dst, source="EXCHANGE",
                                responsible=purchase.buyer, summary=f"Биржа: {purchase.offer.title}"[:300])
        row.status, row.delivered_contact, row.settled_at = PurchaseItem.DELIVERED, dst, timezone.now()
        row.save(update_fields=["status", "delivered_contact", "settled_at", "updated_at"])
        if row.price:
            seller = purchase.offer.seller_workspace
            post_entry(seller, row.price, "SALE", f"Продажа контакта: {purchase.offer.title}", f"sale:{row.id}", row)
            if row.commission:
                post_entry(seller, -row.commission, "COMMISSION", "Комиссия биржи", f"fee:{row.id}", row,
                           allow_negative=True)
    audit("exchange.deliver", row, None, after={"contact": str(dst.id)}, workspace_id=purchase.buyer_workspace_id)
    notify(purchase.buyer, "exchange_delivered", "Контакт передан", "Клиент согласился — контакт в вашей базе",
           f"/clients/{dst.id}", "b2b")
    return row


def refund_item(row, status):
    with transaction.atomic():
        row = PurchaseItem.objects.select_for_update(of=("self",)).select_related("purchase__offer", "item").get(pk=row.pk)
        if row.status != PurchaseItem.AWAITING:
            return row
        row.status, row.settled_at = status, timezone.now()
        row.save(update_fields=["status", "settled_at", "updated_at"])
        if row.price:
            post_entry(row.purchase.buyer_workspace, row.price, "REFUND",
                       "Возврат: клиент не дал согласие" if status == PurchaseItem.DECLINED else "Возврат: клиент не ответил",
                       f"refund:{row.id}", row)
        # Контакт можно снова предложить другим риелторам, только если клиент не отказал.
        if status == PurchaseItem.EXPIRED and row.purchase.offer.status == "ACTIVE":
            row.item.status = OfferItem.WITHDRAWN
            row.item.save(update_fields=["status", "updated_at"])
    audit("exchange.refund", row, None, after={"status": status}, workspace_id=row.purchase.buyer_workspace_id)
    return row


# ---------- Согласие клиента ----------

def consent_url(token):
    return f"{settings.PUBLIC_BASE_URL.rstrip('/')}/api/v1/consent/{token}/"


def request_consent(contact, actor, purchase_item=None, recipient_name=""):
    """Отправляет клиенту ссылку на согласие: в приложение, если есть аккаунт, и по SMS."""
    pending = ConsentRequest.objects.filter(contact=contact, purchase_item__isnull=True, status="PENDING",
                                            expires_at__gt=timezone.now()).first()
    if purchase_item is None and pending:
        return pending
    req = ConsentRequest.objects.create(
        contact=contact, purchase_item=purchase_item, recipient_name=recipient_name[:200],
        token=secrets.token_urlsafe(24), expires_at=timezone.now() + timedelta(days=CONSENT_DAYS), requested_by=actor)
    url = consent_url(req.token)
    who = (recipient_name if "«" in recipient_name else f"«{recipient_name}»") if recipient_name \
        else "другим риелторам «Кирпичей»"
    channels = []
    if contact.account_id:
        notify(contact.account, "consent_request", "Разрешите передать ваш контакт",
               f"Риелтор хочет передать ваш запрос {who}", url)
        channels.append("app")
    try:
        from apps.accounts.services import SmsProvider

        SmsProvider.send(contact.phone, f"Кирпичи: разрешите передать ваш номер {who} по вашему запросу. {url}")
        channels.append("sms")
    except ApiError:
        log.warning("Consent SMS not sent to %s", mask_phone(contact.phone))
    req.channel = "+".join(channels) or "none"
    req.save(update_fields=["channel"])
    audit("exchange.consent_request", req, actor, after={"channel": req.channel},
          workspace_id=contact.workspace_id)
    return req


def decide_consent(req, approve, ip=""):
    with transaction.atomic():
        req = ConsentRequest.objects.select_for_update(of=("self",)).select_related("contact", "purchase_item").get(pk=req.pk)
        if req.status != "PENDING":
            return req
        if req.expires_at < timezone.now():
            req.status = "EXPIRED"
        else:
            req.status = "APPROVED" if approve else "DECLINED"
        req.decided_at, req.ip = timezone.now(), ip[:64]
        req.save(update_fields=["status", "decided_at", "ip", "updated_at"])
        contact = req.contact
        if req.status == "APPROVED" and req.purchase_item_id is None:
            contact.transfer_consent_at = req.decided_at
            contact.save(update_fields=["transfer_consent_at", "updated_at"])
        if req.status == "APPROVED" and contact.account_id:
            Consent.objects.create(account=contact.account, type="contact_transfer", source="exchange",
                                   payload={"request": str(req.id), "recipient": req.recipient_name})
    audit("exchange.consent_" + req.status.lower(), req, None, workspace_id=req.contact.workspace_id)
    if req.purchase_item_id:
        if req.status == "APPROVED":
            deliver(req.purchase_item)
        else:
            refund_item(req.purchase_item, PurchaseItem.DECLINED if req.status == "DECLINED" else PurchaseItem.EXPIRED)
    return req


def expire_stale():
    """Просроченные запросы согласия: возвращаем деньги покупателю. Вызывается лениво и по расписанию."""
    for req in ConsentRequest.objects.filter(status="PENDING", expires_at__lt=timezone.now())[:200]:
        decide_consent(req, approve=False)
