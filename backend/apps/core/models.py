import uuid

from django.conf import settings
from django.db import models


class BaseModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
        ordering = ["-created_at"]


def tr(names, lang="ru"):
    """Локализованное значение из JSON {ru, ky, en} с откатом на ru."""
    if not names:
        return ""
    if isinstance(names, str):
        return names
    return names.get(lang) or names.get("ru") or next(iter(names.values()), "")


# ---------- Гео ----------
class City(BaseModel):
    name_ru = models.CharField(max_length=100)
    name_ky = models.CharField(max_length=100, blank=True)
    name_en = models.CharField(max_length=100, blank=True)
    slug = models.SlugField(unique=True)
    country = models.CharField(max_length=2, default="KG")
    lat = models.FloatField(default=0)
    lng = models.FloatField(default=0)
    sort = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort", "name_ru"]
        verbose_name_plural = "cities"

    def name(self, lang="ru"):
        return getattr(self, f"name_{lang}", "") or self.name_ru

    def __str__(self):
        return self.name_ru


class District(BaseModel):
    city = models.ForeignKey(City, on_delete=models.CASCADE, related_name="districts")
    name_ru = models.CharField(max_length=100)
    name_ky = models.CharField(max_length=100, blank=True)
    name_en = models.CharField(max_length=100, blank=True)
    slug = models.SlugField()
    lat = models.FloatField(default=0)
    lng = models.FloatField(default=0)
    sort = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort", "name_ru"]
        unique_together = [("city", "slug")]

    def name(self, lang="ru"):
        return getattr(self, f"name_{lang}", "") or self.name_ru

    def __str__(self):
        return self.name_ru


# ---------- Справочники ----------
class Category(BaseModel):
    code = models.CharField(max_length=40, unique=True)
    names = models.JSONField(default=dict)
    deal_types = models.JSONField(default=list)  # ["SALE", "RENT"]
    icon = models.CharField(max_length=40, blank=True)
    sort = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort"]

    def __str__(self):
        return self.code


class AttributeDefinition(BaseModel):
    TYPES = [(t, t) for t in ["int", "decimal", "bool", "enum", "multienum", "text", "date"]]
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="attributes")
    code = models.CharField(max_length=40)
    names = models.JSONField(default=dict)
    type = models.CharField(max_length=12, choices=TYPES)
    unit = models.CharField(max_length=20, blank=True)
    required = models.BooleanField(default=False)
    filterable = models.BooleanField(default=False)
    public = models.BooleanField(default=True)
    key = models.BooleanField(default=False, help_text="Показывать в ключевых параметрах карточки")
    validation = models.JSONField(default=dict, blank=True)  # {min, max, regex}
    sort = models.IntegerField(default=0)

    class Meta:
        ordering = ["sort"]
        unique_together = [("category", "code")]

    def __str__(self):
        return f"{self.category.code}.{self.code}"


class AttributeOption(BaseModel):
    attribute = models.ForeignKey(AttributeDefinition, on_delete=models.CASCADE, related_name="options")
    code = models.CharField(max_length=40)
    names = models.JSONField(default=dict)
    sort = models.IntegerField(default=0)

    class Meta:
        ordering = ["sort"]


class Dictionary(BaseModel):
    KINDS = [(k, k) for k in ["complaint_reason", "reject_reason", "amenity", "document_type",
                              "renovation", "building_type", "lost_reason"]]
    kind = models.CharField(max_length=30, choices=KINDS, db_index=True)
    code = models.CharField(max_length=40)
    names = models.JSONField(default=dict)
    sort = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["kind", "sort"]
        unique_together = [("kind", "code")]
        verbose_name_plural = "dictionaries"


# ---------- Конфигурация и контент ----------
class ConfigKey(BaseModel):
    key = models.CharField(max_length=80, unique=True)
    value = models.JSONField(default=dict)
    description = models.TextField(blank=True)
    critical = models.BooleanField(default=False)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["key"]

    @classmethod
    def get(cls, key, default=None):
        obj = cls.objects.filter(key=key).first()
        return obj.value if obj else default


class ContentBlock(BaseModel):
    KINDS = [(k, k) for k in ["HOME_BLOCK", "ONBOARDING", "BANNER", "FAQ", "LEGAL"]]
    kind = models.CharField(max_length=20, choices=KINDS, db_index=True)
    code = models.CharField(max_length=60)
    title = models.JSONField(default=dict)
    body = models.JSONField(default=dict)
    payload = models.JSONField(default=dict, blank=True)
    version = models.CharField(max_length=20, default="1.0")
    sort = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["kind", "sort"]


# ---------- Сервисные ----------
class Notification(BaseModel):
    account = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    type = models.CharField(max_length=40)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    deep_link = models.CharField(max_length=300, blank=True)
    cabinet = models.CharField(max_length=10, default="b2c")  # какой кабинет открыть
    read_at = models.DateTimeField(null=True, blank=True)


class NotificationTemplate(BaseModel):
    event = models.CharField(max_length=60)
    locale = models.CharField(max_length=5, default="ru")
    channel = models.CharField(max_length=10, default="push")
    title = models.CharField(max_length=200)
    text = models.TextField()

    class Meta:
        unique_together = [("event", "locale", "channel")]


class ImmutableError(Exception):
    pass


class AuditEvent(BaseModel):
    """Неизменяемый журнал аудита."""
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=80, db_index=True)
    entity_type = models.CharField(max_length=60)
    entity_id = models.CharField(max_length=64, blank=True)
    workspace_id = models.UUIDField(null=True, blank=True, db_index=True)
    before = models.JSONField(null=True, blank=True)
    after = models.JSONField(null=True, blank=True)
    comment = models.TextField(blank=True)
    ip = models.CharField(max_length=64, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ImmutableError("AuditEvent нельзя изменять")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ImmutableError("AuditEvent нельзя удалять")


class IdempotencyRecord(BaseModel):
    key = models.CharField(max_length=100)
    account = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.CASCADE)
    scope = models.CharField(max_length=100)
    status_code = models.IntegerField()
    body = models.JSONField(null=True)

    class Meta:
        unique_together = [("key", "account", "scope")]


class AnalyticsEvent(BaseModel):
    event = models.CharField(max_length=60, db_index=True)
    account = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    device_id = models.CharField(max_length=100, blank=True)
    entity = models.CharField(max_length=100, blank=True)
    props = models.JSONField(default=dict, blank=True)
    at = models.DateTimeField()
