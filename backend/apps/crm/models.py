from django.conf import settings
from django.db import models

from apps.accounts.models import Consent, RoleProfile, Workspace
from apps.core.models import BaseModel

User = settings.AUTH_USER_MODEL


class Contact(BaseModel):
    BASIS = [(b, b) for b in ["CONSENT_APP", "CONSENT_VERBAL", "CONTRACT"]]
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="contacts")
    account = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, db_index=True)
    messenger_pref = models.CharField(max_length=12, blank=True)
    request = models.JSONField(default=dict, blank=True)  # цель, бюджет, районы, параметры
    responsible = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    tags = models.JSONField(default=list, blank=True)
    legal_basis = models.CharField(max_length=16, choices=BASIS, default="CONSENT_VERBAL")
    consent = models.ForeignKey(Consent, null=True, blank=True, on_delete=models.SET_NULL)
    source = models.CharField(max_length=40, blank=True)
    notes = models.TextField(blank=True)
    # Согласие клиента на передачу контакта другим риелторам (биржа контактов) и откуда пришла запись.
    transfer_consent_at = models.DateTimeField(null=True, blank=True)
    origin_workspace = models.ForeignKey(Workspace, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    deleted_at = models.DateTimeField(null=True, blank=True)


class Lead(BaseModel):
    SOURCES = [(s, s) for s in ["CATALOG_CALL", "CATALOG_WHATSAPP", "CATALOG_TELEGRAM", "CATALOG_CHAT", "REELS",
                                "REALTOR_REQUEST", "MANUAL", "RECOMMENDATION", "COMPLEX_FORM", "EXCHANGE"]]
    STAGES = [(s, s) for s in ["NEW", "FIRST_CONTACT", "VIEWING", "NEGOTIATION", "WON", "LOST"]]
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="leads")
    contact = models.ForeignKey(Contact, on_delete=models.CASCADE, related_name="leads")
    property = models.ForeignKey("listings.Property", null=True, blank=True, on_delete=models.SET_NULL)
    listing = models.ForeignKey("listings.Listing", null=True, blank=True, on_delete=models.SET_NULL)
    source = models.CharField(max_length=20, choices=SOURCES)
    stage = models.CharField(max_length=14, choices=STAGES, default="NEW", db_index=True)
    lost_reason = models.CharField(max_length=200, blank=True)
    deal_amount = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    responsible = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    client_consent = models.ForeignKey(Consent, null=True, blank=True, on_delete=models.SET_NULL)
    first_response_at = models.DateTimeField(null=True, blank=True)
    summary = models.CharField(max_length=300, blank=True)
    comment = models.TextField(blank=True)


class Activity(BaseModel):
    lead = models.ForeignKey(Lead, null=True, blank=True, on_delete=models.CASCADE, related_name="activities")
    contact = models.ForeignKey(Contact, null=True, blank=True, on_delete=models.CASCADE, related_name="activities")
    kind = models.CharField(max_length=20)  # call / message / meeting / note / stage_change / task_done
    payload = models.JSONField(default=dict, blank=True)
    actor = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)


class Task(BaseModel):
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=20, default="call")  # call / viewing / meeting / docs / other
    due_at = models.DateTimeField(null=True, blank=True, db_index=True)
    remind_before = models.IntegerField(default=30)  # минут
    lead = models.ForeignKey(Lead, null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    contact = models.ForeignKey(Contact, null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    property = models.ForeignKey("listings.Property", null=True, blank=True, on_delete=models.SET_NULL)
    assignee = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    comment = models.TextField(blank=True)
    done_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["done_at", "due_at"]


class RealtorRequest(BaseModel):
    STATUSES = [(s, s) for s in ["OPEN", "CHOSEN", "CANCELLED", "CLOSED"]]
    client = models.ForeignKey(User, on_delete=models.CASCADE, related_name="realtor_requests")
    goal = models.CharField(max_length=20)  # BUY / RENT / SELL / RENT_OUT
    params = models.JSONField(default=dict, blank=True)  # category, rooms, budget, districts
    timing = models.CharField(max_length=20, blank=True)
    channel = models.CharField(max_length=12, default="call")
    comment = models.TextField(blank=True)
    consent = models.ForeignKey(Consent, null=True, blank=True, on_delete=models.SET_NULL)
    status = models.CharField(max_length=10, choices=STATUSES, default="OPEN")
    chosen_pro = models.ForeignKey(RoleProfile, null=True, blank=True, on_delete=models.SET_NULL)
    lead = models.ForeignKey(Lead, null=True, blank=True, on_delete=models.SET_NULL)
