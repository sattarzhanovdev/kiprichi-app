"""Деньги: заказы, webhook, выдача прав. Доступ выдаётся только по подтверждённому webhook (правило 11.6)."""
import hashlib
import hmac
import json
import logging
import uuid
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.core.models import tr
from apps.core.utils import ApiError, audit, notify

from .finik import FinikProvider
from .models import Entitlement, Order, PaymentEvent, Plan, Product, Promotion, Refund, Subscription

log = logging.getLogger("kirpichi")


class FakeProvider:
    """Фейковый платёжный провайдер для dev/stage. Реальный адаптер реализует те же 4 метода."""
    code = "fake"

    def create_payment(self, order: Order):
        order.provider_payment_id = f"fake_{uuid.uuid4().hex[:16]}"
        return f"{settings.PUBLIC_BASE_URL.rstrip('/')}/pay/fake/{order.id}/"

    def get_status(self, order):
        return order.status

    def refund(self, order, amount):
        return f"rf_{uuid.uuid4().hex[:12]}"

    @staticmethod
    def sign(payload: dict):
        body = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()
        return hmac.new(settings.PAYMENT_WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()

    def verify_webhook(self, payload, signature):
        return hmac.compare_digest(self.sign(payload), signature or "")


PROVIDERS = {"fake": FakeProvider(), "finik": FinikProvider()}


def provider(product=None):
    """Finik подключён только к пополнению «кирпичей»; остальные услуги идут через PAYMENT_PROVIDER."""
    if product and product.code == "bricks_topup" and FinikProvider.configured():
        return PROVIDERS["finik"]
    return PROVIDERS[settings.PAYMENT_PROVIDER]


def active_subscription(workspace):
    if workspace is None:
        return None
    sub = Subscription.objects.filter(workspace=workspace, status="ACTIVE").select_related("plan") \
        .order_by("-ends_at").first()
    if sub and sub.ends_at < timezone.now():
        expire_subscription(sub)
        return None
    return sub


def expire_subscription(sub):
    """Подписка истекла → публикации на паузу (правило 11.8)."""
    from apps.listings.models import Listing

    sub.status = "EXPIRED"
    sub.save(update_fields=["status"])
    Listing.objects.filter(property__workspace=sub.workspace, status="PUBLISHED", placement_type="PLAN") \
        .update(status="PAUSED")
    audit("subscription.expired", sub, None)


def create_order(account, workspace, product_code=None, plan_code=None, period=1, target_id=None,
                 idempotency_key=None, return_url="", amount=None):
    if not idempotency_key:
        raise ApiError("idempotency_key_required", "Нужен Idempotency-Key", 400)
    existing = Order.objects.filter(idempotency_key=f"{account.id}:{idempotency_key}").first()
    if existing:
        return existing
    product = plan = None
    if plan_code:
        plan = Plan.objects.filter(code=plan_code, is_active=True).first()
        if not plan:
            raise ApiError("not_found", "Тариф не найден", 404)
        price = (plan.prices or {}).get(str(period))
        if price is None:
            raise ApiError("validation_error", "Недоступный период", 400)
        amount, title = Decimal(str(price)), f"Тариф {tr(plan.names)} · {period} мес."
        if workspace is None:
            raise ApiError("role_required", "Тариф доступен в профессиональном кабинете", 403)
    else:
        product = Product.objects.filter(code=product_code, is_active=True).first()
        if not product:
            raise ApiError("not_found", "Услуга не найдена", 404)
        if product.code == "wallet_topup":
            if workspace is None:
                raise ApiError("role_required", "Баланс доступен в профессиональном кабинете", 403)
            if amount is None or not (Decimal("100") <= Decimal(amount) <= Decimal("500000")):
                raise ApiError("validation_error", "Сумма пополнения — от 100 до 500 000 сом", 400)
            amount, title = Decimal(amount).quantize(Decimal("0.01")), "Пополнение баланса"
        elif product.code == "bricks_topup":
            # Кошелёк «кирпичей» у любого пользователя: 1 сом = 1 кирпич.
            if amount is None or not (Decimal("100") <= Decimal(amount) <= Decimal("500000")):
                raise ApiError("validation_error", "Сумма пополнения — от 100 до 500 000 сом", 400)
            amount = Decimal(amount).quantize(Decimal("1"))
            title = f"Пополнение кошелька · {amount:.0f} кирпичей"
        else:
            amount, title = product.price, tr(product.names)
        if product.code == "analytics_report":
            if not target_id:
                raise ApiError("target_required", "Не указан объект", 400)
            if Entitlement.objects.filter(account=account, kind="REPORT", target_id=target_id,
                                          revoked_at__isnull=True).exists():
                raise ApiError("already_purchased", "Отчёт уже куплен", 409)
        if product.code.startswith("promo_"):
            from apps.listings.models import Listing

            lst = Listing.objects.filter(id=target_id, author=account, status="PUBLISHED").first()
            if not lst:
                raise ApiError("not_owner", "Продвигать можно только свои опубликованные объявления", 403)
    prov = provider(product)
    order = Order.objects.create(account=account, workspace=workspace, product=product, plan=plan, period=period,
                                 target_id=target_id, title=title, amount=amount, currency="KGS",
                                 idempotency_key=f"{account.id}:{idempotency_key}", provider=prov.code,
                                 return_url=return_url, expires_at=timezone.now() + timedelta(minutes=30))
    try:
        order.payment_url = prov.create_payment(order)
    except ApiError:
        order.status = "FAILED"
        order.save(update_fields=["status", "provider_payment_id"])
        raise
    order.status = "PENDING"
    order.save()
    audit("order.create", order, account, None, {"amount": str(amount), "title": title})
    return order


def handle_webhook(provider_code, payload, signature):
    prov = PROVIDERS.get(provider_code)
    if not prov:
        raise ApiError("not_found", "Неизвестный провайдер", 404)
    valid = prov.verify_webhook(payload, signature)
    order = Order.objects.filter(provider_payment_id=payload.get("payment_id")).first()
    ev = PaymentEvent.objects.create(order=order, provider=provider_code, raw_payload=payload, signature_valid=valid,
                                     event_type=payload.get("event", ""))
    if not valid:
        raise ApiError("invalid_signature", "Неверная подпись", 400)
    if not order:
        raise ApiError("not_found", "Заказ не найден", 404)
    return settle(order, ev, payload.get("event"))


def handle_finik_webhook(order, payload, valid):
    """Finik сообщает об успешной оплате. Повторное уведомление ничего не начисляет второй раз."""
    status = str(payload.get("status", "")).lower()
    ev = PaymentEvent.objects.create(order=order, provider="finik", raw_payload=payload, signature_valid=valid,
                                     event_type=status[:30])
    if not valid:
        log.error("finik: неверная подпись уведомления по заказу %s", order.id)
        raise ApiError("invalid_signature", "Неверная подпись", 400)
    if status != "succeeded":
        return settle(order, ev, "payment.failed" if status == "failed" else "")
    if not FinikProvider.matches(order, payload):
        log.error("finik: уведомление не совпало с заказом %s (сумма, счёт или номер платежа)", order.id)
        return order
    return settle(order, ev, "payment.succeeded")


def settle(order, ev, event):
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if event == "payment.succeeded":
            if order.status not in ("PAID", "REFUNDED"):  # повторный webhook ничего не меняет
                order.status, order.paid_at = "PAID", timezone.now()
                order.save()
                grant(order)
        elif event == "payment.failed" and order.status == "PENDING":
            order.status = "FAILED"
            order.save()
        ev.processed = True
        ev.save(update_fields=["processed"])
    return order


def grant(order: Order):
    now = timezone.now()
    if Entitlement.objects.filter(source_order=order).exists():
        return
    if order.plan_id:
        current = active_subscription(order.workspace)
        start = current.ends_at if current and current.plan_id == order.plan_id else now
        if current and current.plan_id != order.plan_id:
            current.status = "CANCELLED"
            current.save(update_fields=["status"])
        ends = start + timedelta(days=30 * (order.period or 1))
        Subscription.objects.create(workspace=order.workspace, plan=order.plan, period=order.period or 1,
                                    started_at=now, ends_at=ends)
        Entitlement.objects.create(workspace=order.workspace, account=order.account, kind="PLAN",
                                   target_id=order.plan_id, valid_until=ends, source_order=order)
        # возобновляем паузы, вызванные истечением подписки
        from apps.listings.models import Listing

        Listing.objects.filter(property__workspace=order.workspace, status="PAUSED", placement_type="PLAN") \
            .update(status="PUBLISHED")
        notify(order.account, "payment_ok", "Подписка активна", f"{order.title} до {ends:%d.%m.%Y}", "/b2b/plans", "b2b")
        return
    code = order.product.code
    params = order.product.params or {}
    if code == "wallet_topup":
        from apps.exchange.services import credit_topup

        credit_topup(order)
        audit("order.paid", order, None, None, {"status": "PAID"})
        return
    if code == "bricks_topup":
        from apps.rewards.services import post_entry

        bricks = int(order.amount)
        post_entry(order.account, bricks, "TOPUP", f"bricks_topup:{order.id}", title="Пополнение кошелька",
                   reference=order)
        notify(order.account, "payment_ok", "Кошелёк пополнен", f"+{bricks} кирпичей", "/rewards")
        audit("order.paid", order, None, None, {"status": "PAID"})
        return
    if code == "analytics_report":
        Entitlement.objects.create(account=order.account, kind="REPORT", target_id=order.target_id,
                                   valid_until=now + timedelta(days=params.get("days", 30)), source_order=order)
        notify(order.account, "payment_ok", "Отчёт готов", "Аналитика объекта доступна в «Мои покупки»",
               f"/listing/{order.target_id}/report")
    elif code == "extra_listing":
        Entitlement.objects.create(account=order.account, kind="EXTRA_LISTINGS", quantity=params.get("qty", 1),
                                   source_order=order)
    elif code.startswith("promo_"):
        from apps.listings.models import Listing

        listing = Listing.objects.get(pk=order.target_id)
        days = params.get("days", 7)
        kind = {"promo_raise": "RAISE", "promo_highlight": "HIGHLIGHT", "promo_ads": "ADS"}[code]
        Promotion.objects.create(listing=listing, kind=kind, starts_at=now, ends_at=now + timedelta(days=days),
                                 order=order)
        if kind == "RAISE":
            listing.raised_at = now
        else:
            listing.promoted_until = now + timedelta(days=days)
            if kind == "HIGHLIGHT":
                listing.highlighted_until = listing.promoted_until
        listing.save()
        Entitlement.objects.create(account=order.account, kind="PROMOTION", target_id=listing.id,
                                   valid_until=now + timedelta(days=days), source_order=order)
    audit("order.paid", order, None, None, {"status": "PAID"})


def refund(order: Order, amount, reason, staff):
    if order.status != "PAID":
        raise ApiError("invalid_state", "Возврат возможен только для оплаченного заказа", 422)
    if not reason:
        raise ApiError("validation_error", "Укажите причину", 400)
    with transaction.atomic():
        rf_id = PROVIDERS[order.provider].refund(order, amount)
        Refund.objects.create(order=order, amount=amount or order.amount, reason=reason, initiated_by=staff,
                              provider_refund_id=rf_id)
        order.status = "REFUNDED"
        order.save(update_fields=["status"])
        Entitlement.objects.filter(source_order=order).update(revoked_at=timezone.now())
        if order.plan_id:
            Subscription.objects.filter(workspace=order.workspace, plan=order.plan, status="ACTIVE") \
                .update(status="CANCELLED")
    audit("order.refund", order, staff, {"status": "PAID"}, {"status": "REFUNDED", "amount": str(amount)}, reason)
    notify(order.account, "payment_refund", "Возврат средств", f"{order.title}: {amount or order.amount} сом", "/settings/purchases")
    return order


def has_report(account, listing_id):
    return Entitlement.objects.filter(account=account, kind="REPORT", target_id=listing_id, revoked_at__isnull=True) \
        .exclude(valid_until__lt=timezone.now()).exists()
