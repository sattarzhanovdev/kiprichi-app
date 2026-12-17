from django.conf import settings
from django.db import models

from apps.accounts.models import Workspace
from apps.core.models import BaseModel

User = settings.AUTH_USER_MODEL


class Plan(BaseModel):
    code = models.CharField(max_length=10, unique=True)  # PRO / MAX / ULTRA
    names = models.JSONField(default=dict)
    prices = models.JSONField(default=dict)  # {"1": 1500, "3": 4000, "12": 15000} в сомах по периодам (мес.)
    limits = models.JSONField(default=dict)  # {"listings": 25, "reels": 10, "pdf": 30, "seats": 1, "export": false}
    features = models.JSONField(default=list)
    version = models.IntegerField(default=1)
    sort = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort"]


class Product(BaseModel):
    code = models.CharField(max_length=30, unique=True)
    names = models.JSONField(default=dict)
    description = models.JSONField(default=dict, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="KGS")
    params = models.JSONField(default=dict, blank=True)  # {"days": 7}
    version = models.IntegerField(default=1)
    is_active = models.BooleanField(default=True)


class Order(BaseModel):
    STATUSES = [(s, s) for s in ["CREATED", "PENDING", "PAID", "FAILED", "EXPIRED", "REFUNDED"]]
    account = models.ForeignKey(User, on_delete=models.PROTECT, related_name="orders")
    workspace = models.ForeignKey(Workspace, null=True, blank=True, on_delete=models.SET_NULL)
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.PROTECT)
    plan = models.ForeignKey(Plan, null=True, blank=True, on_delete=models.PROTECT)
    period = models.IntegerField(null=True, blank=True)
    target_id = models.UUIDField(null=True, blank=True)
    title = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="KGS")
    status = models.CharField(max_length=10, choices=STATUSES, default="CREATED", db_index=True)
    idempotency_key = models.CharField(max_length=100, unique=True)
    provider = models.CharField(max_length=20, default="fake")
    provider_payment_id = models.CharField(max_length=100, blank=True, db_index=True)
    return_url = models.CharField(max_length=400, blank=True)
    payment_url = models.CharField(max_length=1000, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)


class PaymentEvent(BaseModel):
    order = models.ForeignKey(Order, null=True, on_delete=models.SET_NULL, related_name="events")
    provider = models.CharField(max_length=20)
    raw_payload = models.JSONField()
    signature_valid = models.BooleanField(default=False)
    event_type = models.CharField(max_length=30)
    processed = models.BooleanField(default=False)


class Subscription(BaseModel):
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="subscriptions")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT)
    period = models.IntegerField(default=1)
    started_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    auto_renew = models.BooleanField(default=True)
    status = models.CharField(max_length=10, default="ACTIVE")  # ACTIVE / EXPIRED / CANCELLED


class Entitlement(BaseModel):
    KINDS = [(k, k) for k in ["REPORT", "PROMOTION", "EXTRA_LISTINGS", "PLAN"]]
    account = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE, related_name="entitlements")
    workspace = models.ForeignKey(Workspace, null=True, blank=True, on_delete=models.CASCADE)
    kind = models.CharField(max_length=16, choices=KINDS)
    target_id = models.UUIDField(null=True, blank=True)
    quantity = models.IntegerField(default=1)
    valid_until = models.DateTimeField(null=True, blank=True)
    source_order = models.OneToOneField(Order, null=True, blank=True, on_delete=models.SET_NULL,
                                        related_name="entitlement")
    source_ledger_id = models.UUIDField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)


class Promotion(BaseModel):
    listing = models.ForeignKey("listings.Listing", on_delete=models.CASCADE, related_name="promotions")
    kind = models.CharField(max_length=10)  # RAISE / HIGHLIGHT / ADS
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    paid_with = models.CharField(max_length=6, default="MONEY")  # MONEY / BONUS
    order = models.ForeignKey(Order, null=True, blank=True, on_delete=models.SET_NULL)
    ledger_id = models.UUIDField(null=True, blank=True)


class Refund(BaseModel):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="refunds")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    reason = models.TextField()
    initiated_by = models.ForeignKey(User, on_delete=models.PROTECT)
    provider_refund_id = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=10, default="DONE")
