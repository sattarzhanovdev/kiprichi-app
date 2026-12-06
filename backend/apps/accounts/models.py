import secrets
import string
import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

from apps.core.models import BaseModel, City, District


def gen_ref_code():
    return "".join(secrets.choice(string.ascii_uppercase + string.digits) for _ in range(7))


class AccountManager(BaseUserManager):
    def create_user(self, phone, password=None, **extra):
        account = self.model(phone=phone, **extra)
        if password:
            account.set_password(password)
        else:
            account.set_unusable_password()
        account.save()
        return account

    def create_superuser(self, phone, password, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("staff_role", "SUPERADMIN")
        return self.create_user(phone, password, **extra)


class Account(AbstractBaseUser, PermissionsMixin):
    STAFF_ROLES = [(r, r) for r in ["MODERATOR", "SENIOR_MODERATOR", "FINANCE", "CONTENT", "SUPPORT", "SUPERADMIN"]]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=120, blank=True)
    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)
    email = models.EmailField(blank=True)
    email_verified = models.BooleanField(default=False)
    language = models.CharField(max_length=2, default="ru")
    city = models.ForeignKey(City, null=True, blank=True, on_delete=models.SET_NULL)
    display_currency = models.CharField(max_length=3, default="USD")
    last_active_role = models.CharField(max_length=40, default="b2c")
    last_workspace_id = models.UUIDField(null=True, blank=True)
    is_blocked = models.BooleanField(default=False)
    blocked_reason = models.TextField(blank=True)
    referral_code = models.CharField(max_length=12, unique=True, default=gen_ref_code)
    referred_by = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="referees")
    settings = models.JSONField(default=dict, blank=True)  # {"push": {"lead": true, ...}}
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    staff_role = models.CharField(max_length=20, choices=STAFF_ROLES, blank=True)
    date_joined = models.DateTimeField(default=timezone.now)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = AccountManager()
    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = []

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self):
        return f"{self.name or 'Без имени'} ({self.phone})"

    @property
    def initials(self):
        parts = (self.name or "").split()
        return "".join(p[0] for p in parts[:2]).upper() or "?"

    @property
    def personal_workspace(self):
        ws, _ = Workspace.objects.get_or_create(kind=Workspace.PERSONAL, account=self,
                                                defaults={"name": self.name or self.phone})
        return ws


class Device(BaseModel):
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="devices")
    device_id = models.CharField(max_length=100)
    platform = models.CharField(max_length=10, blank=True)
    push_token = models.CharField(max_length=200, blank=True)
    app_version = models.CharField(max_length=20, blank=True)
    last_seen_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = [("account", "device_id")]


class OtpRequest(BaseModel):
    phone = models.CharField(max_length=20, db_index=True)
    code_hash = models.CharField(max_length=128)
    provider_token = models.CharField(max_length=128, blank=True, default="")
    expires_at = models.DateTimeField()
    attempts = models.IntegerField(default=0)
    ip = models.CharField(max_length=64, blank=True)
    device_id = models.CharField(max_length=100, blank=True)
    purpose = models.CharField(max_length=20, default="login")
    status = models.CharField(max_length=12, default="SENT")  # SENT / USED / EXPIRED / BLOCKED


class Consent(BaseModel):
    TYPES = [(t, t) for t in ["terms", "privacy", "marketing", "contact_transfer", "verification"]]
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="consents")
    type = models.CharField(max_length=20, choices=TYPES)
    document_version = models.CharField(max_length=20, default="1.0")
    granted_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)
    source = models.CharField(max_length=60, blank=True)
    payload = models.JSONField(default=dict, blank=True)


class Organization(BaseModel):
    TYPES = [(t, t) for t in ["AGENCY", "COMPANY", "DEVELOPER"]]
    type = models.CharField(max_length=12, choices=TYPES)
    name = models.CharField(max_length=200)
    inn = models.CharField(max_length=14, blank=True)
    legal_form = models.CharField(max_length=10, blank=True)
    legal_address = models.CharField(max_length=300, blank=True)
    actual_address = models.CharField(max_length=300, blank=True)
    logo = models.ImageField(upload_to="logos/", null=True, blank=True)
    contact_person = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    website = models.CharField(max_length=200, blank=True)
    verification_status = models.CharField(max_length=12, default="PENDING")
    policies = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return self.name


class Workspace(BaseModel):
    PERSONAL, ORGANIZATION = "PERSONAL", "ORGANIZATION"
    kind = models.CharField(max_length=12, choices=[(PERSONAL, PERSONAL), (ORGANIZATION, ORGANIZATION)])
    account = models.OneToOneField(Account, null=True, blank=True, on_delete=models.CASCADE, related_name="workspace")
    organization = models.OneToOneField(Organization, null=True, blank=True, on_delete=models.CASCADE,
                                        related_name="workspace")
    name = models.CharField(max_length=200, blank=True)

    def __str__(self):
        return f"{self.kind}:{self.name}"


class Membership(BaseModel):
    ROLES = [(r, r) for r in ["OWNER", "MANAGER", "REALTOR", "ASSISTANT", "OBSERVER"]]
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="memberships")
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="memberships")
    org_role = models.CharField(max_length=12, choices=ROLES, default="REALTOR")
    status = models.CharField(max_length=12, default="ACTIVE")  # INVITED / ACTIVE / DEACTIVATED
    invited_by = models.ForeignKey(Account, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    joined_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = [("account", "organization")]


class Invitation(BaseModel):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="invitations")
    code = models.CharField(max_length=16, unique=True, default=gen_ref_code)
    phone = models.CharField(max_length=20, blank=True)
    org_role = models.CharField(max_length=12, default="REALTOR")
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(Account, null=True, on_delete=models.SET_NULL, related_name="+")


class RoleProfile(BaseModel):
    TYPES = [(t, t) for t in ["REALTOR", "AGENCY", "COMPANY", "DEVELOPER"]]
    STATUSES = [(s, s) for s in ["DRAFT", "PENDING", "NEEDS_INFO", "APPROVED", "REJECTED", "REVOKED"]]
    account = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="role_profiles")
    type = models.CharField(max_length=12, choices=TYPES)
    status = models.CharField(max_length=12, choices=STATUSES, default="DRAFT")
    organization = models.ForeignKey(Organization, null=True, blank=True, on_delete=models.SET_NULL,
                                     related_name="role_profiles")
    full_name = models.CharField(max_length=160, blank=True)
    photo = models.ImageField(upload_to="pros/", null=True, blank=True)
    experience_years = models.IntegerField(default=0)
    specializations = models.JSONField(default=list, blank=True)  # ["SALE", "RENT", "NEW_BUILDING", "COMMERCIAL"]
    districts = models.ManyToManyField(District, blank=True)
    about = models.TextField(blank=True)
    public_phone = models.CharField(max_length=20, blank=True)
    whatsapp = models.CharField(max_length=20, blank=True)
    telegram = models.CharField(max_length=60, blank=True)
    org_data = models.JSONField(default=dict, blank=True)  # данные организации из анкеты
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=0)
    reviews_count = models.IntegerField(default=0)
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(Account, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    decision_comment = models.TextField(blank=True)

    def __str__(self):
        return f"{self.type}:{self.full_name}"


class RoleDocument(BaseModel):
    role_profile = models.ForeignKey(RoleProfile, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=40)
    name = models.CharField(max_length=200, blank=True)
    file = models.FileField(upload_to="private/role_docs/")
    status = models.CharField(max_length=12, default="UPLOADED")
