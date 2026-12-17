import builtins

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.accounts.models import Organization, RoleProfile, Workspace
from apps.core.models import BaseModel, Category, City, Dictionary, District
from .chat_storage import ChatStorage

User = settings.AUTH_USER_MODEL


class Complex(BaseModel):
    """Жилой комплекс застройщика (C-14)."""
    organization = models.ForeignKey(Organization, null=True, blank=True, on_delete=models.SET_NULL,
                                     related_name="complexes")
    name = models.CharField(max_length=200)
    city = models.ForeignKey(City, on_delete=models.PROTECT)
    district = models.ForeignKey(District, null=True, blank=True, on_delete=models.SET_NULL)
    address = models.CharField(max_length=300, blank=True)
    lat = models.FloatField(default=0)
    lng = models.FloatField(default=0)
    klass = models.CharField(max_length=20, default="comfort")
    description = models.TextField(blank=True)
    infrastructure = models.JSONField(default=list, blank=True)
    cover = models.ImageField(upload_to="complexes/", null=True, blank=True)
    deadline = models.CharField(max_length=20, blank=True)  # "IV кв. 2027"
    price_m2_from = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=12, default="PUBLISHED")

    def __str__(self):
        return self.name


class Building(BaseModel):
    complex = models.ForeignKey(Complex, on_delete=models.CASCADE, related_name="buildings")
    name = models.CharField(max_length=60)
    queue = models.IntegerField(default=1)
    floors = models.IntegerField(default=9)
    deadline_quarter = models.CharField(max_length=20, blank=True)
    construction_status = models.CharField(max_length=20, default="BUILDING")


class Layout(BaseModel):
    complex = models.ForeignKey(Complex, on_delete=models.CASCADE, related_name="layouts")
    building = models.ForeignKey(Building, null=True, blank=True, on_delete=models.SET_NULL)
    rooms = models.IntegerField(default=1)
    area_total = models.DecimalField(max_digits=8, decimal_places=2)
    area_living = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    area_kitchen = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    finishing = models.CharField(max_length=40, blank=True)
    price_from = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    scheme = models.ImageField(upload_to="layouts/", null=True, blank=True)
    units_free = models.IntegerField(default=0)

    class Meta:
        ordering = ["rooms", "area_total"]


class Property(BaseModel):
    """Внутренний CRM-объект. Никогда не публикуется напрямую — только через Listing.snapshot."""
    STATUSES = [(s, s) for s in ["ACTIVE", "RESERVED", "SOLD", "RENTED", "ARCHIVED"]]
    INTERNAL_FIELDS = ("owner_name", "owner_phone", "commission", "source", "exclusive",
                       "contract_until", "internal_notes")

    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="properties")
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="+")
    responsible = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    category = models.ForeignKey(Category, null=True, blank=True, on_delete=models.PROTECT)
    deal_type = models.CharField(max_length=4, default="SALE")
    city = models.ForeignKey(City, null=True, blank=True, on_delete=models.PROTECT)
    district = models.ForeignKey(District, null=True, blank=True, on_delete=models.SET_NULL)
    complex = models.ForeignKey(Complex, null=True, blank=True, on_delete=models.SET_NULL)
    address = models.CharField(max_length=300, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lng = models.FloatField(null=True, blank=True)
    hide_exact_address = models.BooleanField(default=False)
    attributes = models.JSONField(default=dict, blank=True)
    price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="USD")
    bargain = models.BooleanField(default=False)
    title = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    business_status = models.CharField(max_length=10, choices=STATUSES, default="ACTIVE")
    # контакты для объявления
    contact_name = models.CharField(max_length=120, blank=True)
    contact_phone = models.CharField(max_length=20, blank=True)
    channels = models.JSONField(default=list, blank=True)  # ["call","whatsapp","telegram"]
    telegram = models.CharField(max_length=60, blank=True)
    # внутренние поля (*) — никогда не публикуются
    owner_name = models.CharField(max_length=120, blank=True)
    owner_phone = models.CharField(max_length=20, blank=True)
    commission = models.CharField(max_length=60, blank=True)
    source = models.CharField(max_length=60, blank=True)
    exclusive = models.BooleanField(default=False)
    contract_until = models.DateField(null=True, blank=True)
    internal_notes = models.TextField(blank=True)
    tags = models.JSONField(default=list, blank=True)
    completeness_pct = models.IntegerField(default=0)
    duplicate_of = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL)
    deleted_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return self.title or self.address or str(self.id)


class PropertyHistory(BaseModel):
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="history")
    actor = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    field = models.CharField(max_length=60)
    old = models.TextField(blank=True, null=True)
    new = models.TextField(blank=True, null=True)


class Media(BaseModel):
    KINDS = [(k, k) for k in ["photo", "video", "plan", "document"]]
    uploaded_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name="+")
    property = models.ForeignKey(Property, null=True, blank=True, on_delete=models.CASCADE, related_name="media")
    kind = models.CharField(max_length=10, choices=KINDS, default="photo")
    file = models.FileField(upload_to="media/%Y/%m/", null=True, blank=True)
    poster = models.ImageField(upload_to="posters/", null=True, blank=True)
    mime = models.CharField(max_length=60, blank=True)
    size = models.IntegerField(default=0)
    status = models.CharField(max_length=12, default="UPLOADING")  # UPLOADING / PROCESSING / READY / FAILED
    width = models.IntegerField(null=True, blank=True)
    height = models.IntegerField(null=True, blank=True)
    duration = models.FloatField(null=True, blank=True)
    variants = models.JSONField(default=dict, blank=True)
    sort = models.IntegerField(default=0)
    is_cover = models.BooleanField(default=False)

    class Meta:
        ordering = ["sort", "created_at"]


class Listing(BaseModel):
    STATUSES = [(s, s) for s in ["DRAFT", "PENDING", "PUBLISHED", "REJECTED", "PAUSED", "ARCHIVED"]]
    property = models.OneToOneField(Property, on_delete=models.CASCADE, related_name="listing")
    version = models.IntegerField(default=1)
    status = models.CharField(max_length=10, choices=STATUSES, default="DRAFT", db_index=True)
    snapshot = models.JSONField(default=dict)
    public_media = models.JSONField(default=list)
    title = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    closing_source = models.JSONField(default=dict, blank=True)
    contact_mode = models.CharField(max_length=12, default="SELF")
    channels = models.JSONField(default=list)
    show_in_reels = models.BooleanField(default=False)
    placement_type = models.CharField(max_length=10, default="FREE_SLOT")  # FREE_SLOT / BONUS / PAID / PLAN
    author_type = models.CharField(max_length=10, default="OWNER")  # OWNER / REALTOR / AGENCY / DEVELOPER
    author = models.ForeignKey(User, on_delete=models.PROTECT, related_name="listings")
    author_pro = models.ForeignKey(RoleProfile, null=True, blank=True, on_delete=models.SET_NULL)
    organization = models.ForeignKey(Organization, null=True, blank=True, on_delete=models.SET_NULL)
    is_verified = models.BooleanField(default=False)
    moderation_flags = models.JSONField(default=list, blank=True)
    rejection_reason = models.ForeignKey(Dictionary, null=True, blank=True, on_delete=models.SET_NULL)
    rejection_comment = models.TextField(blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    moderated_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # денормализованные поля для поиска
    category = models.ForeignKey(Category, null=True, on_delete=models.PROTECT)
    deal_type = models.CharField(max_length=4, default="SALE", db_index=True)
    city = models.ForeignKey(City, null=True, on_delete=models.PROTECT)
    district = models.ForeignKey(District, null=True, blank=True, on_delete=models.SET_NULL)
    complex = models.ForeignKey(Complex, null=True, blank=True, on_delete=models.SET_NULL, related_name="listings")
    price = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    currency = models.CharField(max_length=3, default="USD")
    price_usd = models.DecimalField(max_digits=14, decimal_places=2, default=0, db_index=True)
    price_m2_usd = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    area = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    rooms = models.IntegerField(null=True, blank=True)
    floor = models.IntegerField(null=True, blank=True)
    floors_total = models.IntegerField(null=True, blank=True)
    renovation = models.CharField(max_length=40, blank=True)
    building_type = models.CharField(max_length=40, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lng = models.FloatField(null=True, blank=True)
    has_video = models.BooleanField(default=False)
    raised_at = models.DateTimeField(null=True, blank=True, db_index=True)
    promoted_until = models.DateTimeField(null=True, blank=True)
    highlighted_until = models.DateTimeField(null=True, blank=True)
    views_count = models.IntegerField(default=0)
    favorites_count = models.IntegerField(default=0)

    @builtins.property
    def is_promoted(self):
        return bool(self.promoted_until and self.promoted_until > timezone.now())


class PriceHistory(BaseModel):
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="price_history")
    old_price = models.DecimalField(max_digits=14, decimal_places=2)
    new_price = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=3, default="USD")


class Favorite(BaseModel):
    account = models.ForeignKey(User, on_delete=models.CASCADE, related_name="favorites")
    listing = models.ForeignKey(Listing, null=True, blank=True, on_delete=models.CASCADE)
    pro = models.ForeignKey(RoleProfile, null=True, blank=True, on_delete=models.CASCADE)


class SavedSearch(BaseModel):
    account = models.ForeignKey(User, on_delete=models.CASCADE, related_name="saved_searches")
    name = models.CharField(max_length=200)
    params = models.JSONField(default=dict)
    notify = models.CharField(max_length=8, default="DAILY")  # INSTANT / DAILY / OFF
    last_seen_at = models.DateTimeField(default=timezone.now)
    last_notified_at = models.DateTimeField(null=True, blank=True)


class ViewHistory(BaseModel):
    account = models.ForeignKey(User, on_delete=models.CASCADE, related_name="view_history")
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE)
    viewed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = [("account", "listing")]
        ordering = ["-viewed_at"]


class ListingEvent(models.Model):
    """Сырые события статистики объявления: impression / view / favorite / *_click / reveal_phone."""
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=20, db_index=True)
    account = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    at = models.DateTimeField(default=timezone.now, db_index=True)


class ContactEvent(BaseModel):
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="contact_events")
    account = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    kind = models.CharField(max_length=20)  # reveal_phone / call_click / whatsapp_click / telegram_click
    consent_given = models.BooleanField(default=False)
    lead = models.ForeignKey("crm.Lead", null=True, blank=True, on_delete=models.SET_NULL)


class Reel(BaseModel):
    STATUSES = [(s, s) for s in ["PENDING", "PUBLISHED", "REJECTED", "HIDDEN", "DELETED"]]
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reels")
    author_pro = models.ForeignKey(RoleProfile, null=True, blank=True, on_delete=models.SET_NULL)
    listing = models.ForeignKey(Listing, null=True, blank=True, on_delete=models.SET_NULL, related_name="reels")
    media = models.ForeignKey(Media, on_delete=models.CASCADE)
    caption = models.CharField(max_length=300, blank=True)
    status = models.CharField(max_length=10, choices=STATUSES, default="PENDING", db_index=True)
    rejection_comment = models.TextField(blank=True)
    city = models.ForeignKey(City, null=True, blank=True, on_delete=models.SET_NULL)
    is_new_building = models.BooleanField(default=False)
    views = models.IntegerField(default=0)
    saves = models.IntegerField(default=0)
    clicks = models.IntegerField(default=0)
    likes = models.IntegerField(default=0)


class ReelLike(BaseModel):
    reel = models.ForeignKey(Reel, on_delete=models.CASCADE, related_name="like_set")
    account = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reel_likes")

    class Meta:
        unique_together = [("reel", "account")]


class Comment(BaseModel):
    """Публичный комментарий под Reels или объявлением. Заполнено ровно одно из полей reel / listing."""
    STATUSES = [(s, s) for s in ["PUBLISHED", "HIDDEN"]]
    MAX_LENGTH = 500
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name="comments")
    reel = models.ForeignKey(Reel, null=True, blank=True, on_delete=models.CASCADE, related_name="comments")
    listing = models.ForeignKey(Listing, null=True, blank=True, on_delete=models.CASCADE, related_name="comments")
    text = models.CharField(max_length=MAX_LENGTH)
    status = models.CharField(max_length=10, choices=STATUSES, default="PUBLISHED", db_index=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.CheckConstraint(
            name="comment_one_target",
            condition=models.Q(reel__isnull=False, listing__isnull=True) | models.Q(reel__isnull=True, listing__isnull=False))]


class Complaint(BaseModel):
    STATUSES = [(s, s) for s in ["NEW", "IN_PROGRESS", "CONFIRMED", "DISMISSED", "APPEAL", "RESTORED"]]
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name="complaints")
    target_type = models.CharField(max_length=10)  # listing / reel / profile / comment
    listing = models.ForeignKey(Listing, null=True, blank=True, on_delete=models.CASCADE)
    reel = models.ForeignKey(Reel, null=True, blank=True, on_delete=models.CASCADE)
    pro = models.ForeignKey(RoleProfile, null=True, blank=True, on_delete=models.CASCADE)
    content_comment = models.ForeignKey(Comment, null=True, blank=True, on_delete=models.CASCADE, related_name="complaints")
    reason = models.ForeignKey(Dictionary, null=True, on_delete=models.SET_NULL)
    comment = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=STATUSES, default="NEW", db_index=True)
    handled_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decision = models.TextField(blank=True)
    handled_at = models.DateTimeField(null=True, blank=True)


class ComplexRequest(BaseModel):
    complex = models.ForeignKey(Complex, on_delete=models.CASCADE, related_name="requests")
    account = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    layout = models.ForeignKey(Layout, null=True, blank=True, on_delete=models.SET_NULL)
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    comment = models.TextField(blank=True)


class ListingCoauthor(BaseModel):
    listing = models.ForeignKey(Listing, on_delete=models.CASCADE, related_name="coauthors")
    membership = models.ForeignKey("accounts.Membership", on_delete=models.CASCADE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["listing", "membership"], name="unique_listing_coauthor")]


class Conversation(BaseModel):
    listing = models.ForeignKey(Listing, null=True, blank=True, on_delete=models.CASCADE, related_name="conversations")
    realtor_request = models.ForeignKey("crm.RealtorRequest", null=True, blank=True, on_delete=models.CASCADE,
                                       related_name="conversations")
    buyer = models.ForeignKey(User, on_delete=models.CASCADE, related_name="buyer_conversations")
    seller = models.ForeignKey(User, on_delete=models.CASCADE, related_name="seller_conversations")
    lead = models.ForeignKey("crm.Lead", null=True, blank=True, on_delete=models.SET_NULL)
    origin = models.CharField(max_length=20, default="CATALOG")
    last_message_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["listing", "buyer", "seller"], name="unique_listing_conversation"),
            models.UniqueConstraint(fields=["realtor_request", "seller"], name="unique_realtor_request_conversation"),
            models.CheckConstraint(condition=(
                models.Q(listing__isnull=False, realtor_request__isnull=True)
                | models.Q(listing__isnull=True, realtor_request__isnull=False)
            ), name="chat_has_one_subject"),
        ]


class ChatMessage(BaseModel):
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(User, on_delete=models.CASCADE)
    client_id = models.UUIDField(null=True, blank=True)
    text = models.TextField(blank=True)
    attachment = models.FileField(storage=ChatStorage(), upload_to="%Y/%m/", blank=True)
    filename = models.CharField(max_length=180, blank=True)
    kind = models.CharField(max_length=8, default="text")
    mime_type = models.CharField(max_length=100, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["conversation", "-created_at", "-id"])]
        constraints = [models.UniqueConstraint(fields=["conversation", "sender", "client_id"],
                                               name="unique_chat_client_message")]
