from django.conf import settings
from django.db import models

from apps.core.models import BaseModel, ImmutableError

User = settings.AUTH_USER_MODEL


class LedgerEntry(BaseModel):
    """Неизменяемый журнал «кирпичей». Баланс меняется только новой записью."""
    KINDS = [(k, k) for k in ["TASK", "REFERRAL", "PROMO", "COMPENSATION", "SPEND", "REFUND", "REVERSAL", "EXPIRE", "TOPUP"]]
    account = models.ForeignKey(User, on_delete=models.PROTECT, related_name="ledger")
    amount = models.IntegerField()
    kind = models.CharField(max_length=14, choices=KINDS)
    title = models.CharField(max_length=200, blank=True)
    reference_type = models.CharField(max_length=40, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)
    related_entry = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT)
    idempotency_key = models.CharField(max_length=120, unique=True)
    created_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    comment = models.TextField(blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ImmutableError("LedgerEntry append-only")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ImmutableError("LedgerEntry append-only")


class Balance(models.Model):
    account = models.OneToOneField(User, primary_key=True, on_delete=models.CASCADE, related_name="balance")
    amount = models.IntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)


class Quest(BaseModel):
    names = models.JSONField(default=dict)
    description = models.JSONField(default=dict, blank=True)
    icon = models.CharField(max_length=30, default="star")
    audience = models.CharField(max_length=10, default="B2C")  # B2C / REALTOR / AGENCY / ALL
    kind = models.CharField(max_length=12, default="ONE_TIME")  # ONE_TIME / REPEATABLE / REFERRAL
    trigger_event = models.CharField(max_length=40)
    target = models.IntegerField(default=1)
    conditions = models.JSONField(default=dict, blank=True)
    reward = models.IntegerField()
    limits = models.JSONField(default=dict, blank=True)  # {"per_account": 1, "budget": 100000}
    verification = models.CharField(max_length=6, default="AUTO")  # AUTO / MANUAL
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=10, default="ACTIVE")  # ACTIVE / PAUSED / ARCHIVED
    sort = models.IntegerField(default=0)

    class Meta:
        ordering = ["sort"]


class QuestProgress(BaseModel):
    quest = models.ForeignKey(Quest, on_delete=models.CASCADE, related_name="progress")
    account = models.ForeignKey(User, on_delete=models.CASCADE, related_name="quest_progress")
    progress = models.IntegerField(default=0)
    status = models.CharField(max_length=12, default="IN_PROGRESS")  # AVAILABLE/IN_PROGRESS/ON_REVIEW/DONE/REJECTED
    proof = models.TextField(blank=True)
    ledger_entry = models.ForeignKey(LedgerEntry, null=True, blank=True, on_delete=models.SET_NULL)
    completions = models.IntegerField(default=0)

    class Meta:
        unique_together = [("quest", "account")]


class RewardItem(BaseModel):
    code = models.CharField(max_length=30, unique=True)
    names = models.JSONField(default=dict)
    description = models.JSONField(default=dict, blank=True)
    cost = models.IntegerField()
    kind = models.CharField(max_length=20)  # extra_listing / raise / highlight / analytics_report / partner_coupon
    params = models.JSONField(default=dict, blank=True)
    needs_target = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort = models.IntegerField(default=0)

    class Meta:
        ordering = ["sort"]


class Referral(BaseModel):
    referrer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="referrals")
    referee = models.OneToOneField(User, on_delete=models.CASCADE, related_name="referral")
    program = models.CharField(max_length=20, default="B2C")
    status = models.CharField(max_length=12, default="REGISTERED")  # REGISTERED / QUALIFIED / REWARDED / BLOCKED
    fraud_flags = models.JSONField(default=list, blank=True)
