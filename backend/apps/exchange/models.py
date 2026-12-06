"""Биржа контактов: продажа и передача клиентских баз между риелторами.

Телефон и имя клиента уходят другому риелтору только с согласием клиента (закон КР о персональных данных).
Без согласия покупатель видит обезличенный запрос, а деньги за такой контакт держатся до ответа клиента.
"""
from django.conf import settings
from django.db import models

from apps.accounts.models import Workspace
from apps.core.models import BaseModel, ImmutableError

User = settings.AUTH_USER_MODEL


class Wallet(models.Model):
    """Денежный баланс рабочего пространства в сомах. Меняется только вместе с записью WalletEntry."""
    workspace = models.OneToOneField(Workspace, primary_key=True, on_delete=models.CASCADE, related_name="wallet")
    balance = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    updated_at = models.DateTimeField(auto_now=True)


class WalletEntry(BaseModel):
    """Неизменяемый журнал движения денег по кошельку."""
    KINDS = [(k, k) for k in ["TOPUP", "PURCHASE", "SALE", "COMMISSION", "REFUND", "ADJUST"]]
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="entries")
    amount = models.DecimalField(max_digits=14, decimal_places=2)  # + пополнение / − списание
    balance_after = models.DecimalField(max_digits=14, decimal_places=2)
    kind = models.CharField(max_length=12, choices=KINDS)
    title = models.CharField(max_length=200)
    reference_type = models.CharField(max_length=40, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)
    idempotency_key = models.CharField(max_length=140, unique=True)
    actor = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    comment = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ImmutableError("WalletEntry append-only")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ImmutableError("WalletEntry append-only")


class Offer(BaseModel):
    """Подборка контактов: на продажу всем (MARKET) или конкретному риелтору (DIRECT, можно бесплатно)."""
    MARKET, DIRECT = "MARKET", "DIRECT"
    STATUSES = [(s, s) for s in ["ACTIVE", "CLOSED", "CANCELLED"]]
    seller_workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="exchange_offers")
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="+")
    kind = models.CharField(max_length=6, choices=[(MARKET, MARKET), (DIRECT, DIRECT)], default=MARKET)
    recipient = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE, related_name="incoming_offers")
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    price_per_contact = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    city = models.ForeignKey("core.City", null=True, blank=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=10, choices=STATUSES, default="ACTIVE", db_index=True)

    class Meta:
        ordering = ["-created_at"]


class OfferItem(BaseModel):
    AVAILABLE, SOLD, WITHDRAWN = "AVAILABLE", "SOLD", "WITHDRAWN"
    offer = models.ForeignKey(Offer, on_delete=models.CASCADE, related_name="items")
    contact = models.ForeignKey("crm.Contact", on_delete=models.CASCADE, related_name="offer_items")
    summary = models.JSONField(default=dict)  # обезличенный запрос: без имени и телефона
    status = models.CharField(max_length=10, default=AVAILABLE, db_index=True)

    class Meta:
        ordering = ["created_at"]


class Purchase(BaseModel):
    offer = models.ForeignKey(Offer, on_delete=models.PROTECT, related_name="purchases")
    buyer_workspace = models.ForeignKey(Workspace, on_delete=models.PROTECT, related_name="exchange_purchases")
    buyer = models.ForeignKey(User, on_delete=models.PROTECT, related_name="+")
    total = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    class Meta:
        ordering = ["-created_at"]


class PurchaseItem(BaseModel):
    DELIVERED, AWAITING, DECLINED, EXPIRED = "DELIVERED", "AWAITING_CONSENT", "DECLINED", "EXPIRED"
    purchase = models.ForeignKey(Purchase, on_delete=models.CASCADE, related_name="items")
    item = models.OneToOneField(OfferItem, on_delete=models.PROTECT, related_name="purchase_item")
    price = models.DecimalField(max_digits=10, decimal_places=2)
    commission = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=16, default=AWAITING, db_index=True)
    delivered_contact = models.ForeignKey("crm.Contact", null=True, blank=True, on_delete=models.SET_NULL,
                                          related_name="+")
    settled_at = models.DateTimeField(null=True, blank=True)


class ConsentRequest(BaseModel):
    """Запрос согласия клиента на передачу контакта. Клиент отвечает по ссылке из SMS или уведомления."""
    STATUSES = [(s, s) for s in ["PENDING", "APPROVED", "DECLINED", "EXPIRED"]]
    contact = models.ForeignKey("crm.Contact", on_delete=models.CASCADE, related_name="consent_requests")
    purchase_item = models.OneToOneField(PurchaseItem, null=True, blank=True, on_delete=models.CASCADE,
                                         related_name="consent_request")
    recipient_name = models.CharField(max_length=200, blank=True)  # кому передаётся (для общего согласия — пусто)
    token = models.CharField(max_length=64, unique=True)
    status = models.CharField(max_length=10, choices=STATUSES, default="PENDING", db_index=True)
    channel = models.CharField(max_length=10, blank=True)  # sms / app / none
    expires_at = models.DateTimeField()
    decided_at = models.DateTimeField(null=True, blank=True)
    ip = models.CharField(max_length=64, blank=True)
    requested_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
