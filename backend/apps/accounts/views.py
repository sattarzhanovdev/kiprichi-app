from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.models import ConfigKey, District
from apps.core.permissions import IsAuthenticatedActive
from apps.core.utils import ApiError, abs_url, audit, client_ip

from . import services
from .models import Account, Consent, Device, Invitation, Membership, RoleDocument, RoleProfile


def tokens_for(account):
    refresh = RefreshToken.for_user(account)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class MeSerializer(serializers.ModelSerializer):
    avatar_url = serializers.SerializerMethodField()
    city_name = serializers.SerializerMethodField()
    initials = serializers.CharField(read_only=True)
    balance = serializers.SerializerMethodField()
    has_pro = serializers.SerializerMethodField()

    class Meta:
        model = Account
        fields = ["id", "phone", "name", "email", "email_verified", "avatar", "avatar_url", "language", "city",
                  "city_name", "display_currency", "last_active_role", "last_workspace_id", "referral_code",
                  "settings", "initials", "balance", "has_pro", "date_joined", "is_staff", "staff_role"]
        read_only_fields = ["id", "phone", "email_verified", "referral_code", "date_joined", "is_staff", "staff_role"]
        extra_kwargs = {"avatar": {"write_only": True, "required": False}}

    def get_avatar_url(self, obj):
        return abs_url(self.context.get("request"), obj.avatar.url) if obj.avatar else None

    def get_city_name(self, obj):
        return obj.city.name_ru if obj.city else None

    def get_balance(self, obj):
        from apps.rewards.services import get_balance

        return get_balance(obj)

    def get_has_pro(self, obj):
        return obj.role_profiles.filter(status="APPROVED").exists() or obj.memberships.filter(status="ACTIVE").exists()


@api_view(["POST"])
@permission_classes([AllowAny])
def otp_request(request):
    """AUTH-04."""
    if not request.data.get("consent"):
        raise ApiError("consent_required", "Примите условия и политику конфиденциальности", 400)
    data = services.request_otp(request.data.get("phone", ""), client_ip(request),
                                request.headers.get("X-Device-Id", ""))
    return Response(data)


@api_view(["POST"])
@permission_classes([AllowAny])
def otp_verify(request):
    """AUTH-05 → {access, refresh, is_new}."""
    phone = services.check_otp(request.data.get("phone", ""), str(request.data.get("code", "")))
    device = request.data.get("device") or {"device_id": request.headers.get("X-Device-Id", "")}
    account, needs_profile = services.login_or_register(phone, request.data.get("consent_version", "1.0"), device)
    account.last_login = timezone.now()
    account.save(update_fields=["last_login"])
    return Response({**tokens_for(account), "is_new": needs_profile,
                     "account": MeSerializer(account, context={"request": request}).data})


@api_view(["POST"])
@permission_classes([AllowAny])
def token_refresh(request):
    try:
        old = RefreshToken(request.data.get("refresh", ""))
        account = Account.objects.get(id=old["user_id"])
        if account.is_blocked:
            raise ApiError("account_blocked", "Аккаунт заблокирован", 403)
        old.blacklist()
    except TokenError:
        raise ApiError("token_not_valid", "Сессия истекла, войдите снова", 401)
    except Account.DoesNotExist:
        raise ApiError("token_not_valid", "Сессия истекла", 401)
    return Response(tokens_for(account))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    try:
        RefreshToken(request.data.get("refresh", "")).blacklist()
    except TokenError:
        pass
    did = request.headers.get("X-Device-Id")
    if did:
        Device.objects.filter(account=request.user, device_id=did).update(push_token="")
    return Response(status=204)


class MeView(APIView):
    permission_classes = [IsAuthenticatedActive]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request):
        return Response(MeSerializer(request.user, context={"request": request}).data)

    def patch(self, request):
        user = request.user
        was_incomplete = not user.name
        ser = MeSerializer(user, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
        ref = request.data.get("referral_code")
        from apps.rewards import services as rw

        if ref and not user.referred_by_id:
            rw.register_referral(user, ref, request.headers.get("X-Device-Id", ""))
        if was_incomplete and user.name:
            rw.qualify_referral(user)
        if user.name and user.city_id and user.avatar:
            rw.track(user, "profile_completed")
        if user.personal_workspace.name != (user.name or user.phone):
            ws = user.personal_workspace
            ws.name = user.name or user.phone
            ws.save(update_fields=["name"])
        return Response(MeSerializer(user, context={"request": request}).data)


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticatedActive])
def me_settings(request):
    user = request.user
    if request.method == "PATCH":
        for f in ("language", "display_currency"):
            if f in request.data:
                setattr(user, f, request.data[f])
        if "city" in request.data:
            user.city_id = request.data["city"]
        if "push" in request.data:
            user.settings = {**(user.settings or {}), "push": {**(user.settings or {}).get("push", {}),
                                                              **request.data["push"]}}
        if "whatsapp_access" in request.data:
            user.settings = {**(user.settings or {}), "whatsapp_access": bool(request.data["whatsapp_access"])}
        user.save()
    return Response({"language": user.language, "city": user.city_id, "display_currency": user.display_currency,
                     "whatsapp_access": (user.settings or {}).get("whatsapp_access", True),
                     "push": {"all": True, "chat": True, "comment": True, "lead": True, "listing": True, "price": True, "bonus": True, "role": True,
                              "payment": True, **(user.settings or {}).get("push", {})}})


def _phone_is_free(phone, user):
    if phone == user.phone:
        raise ApiError("validation_error", "Это ваш текущий номер", 400)
    if Account.objects.filter(phone=phone).exists():
        raise ApiError("phone_taken", "Этот номер уже привязан к другому аккаунту", 409)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def me_phone_request(request):
    """Смена номера, шаг 1: код на новый номер."""
    phone = services.normalize_phone(request.data.get("phone", ""))
    _phone_is_free(phone, request.user)
    return Response(services.request_otp(phone, client_ip(request), request.headers.get("X-Device-Id", ""),
                                         purpose="change_phone"))


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def me_phone_confirm(request):
    """Смена номера, шаг 2: подтверждение кодом. Данные аккаунта остаются прежними, меняется только номер входа."""
    user = request.user
    phone = services.check_otp(request.data.get("phone", ""), str(request.data.get("code", "")), purpose="change_phone")
    _phone_is_free(phone, user)
    before = user.phone
    user.phone = phone
    try:
        with transaction.atomic():
            user.save(update_fields=["phone"])
    except IntegrityError:
        raise ApiError("phone_taken", "Этот номер уже привязан к другому аккаунту", 409)
    audit("account.phone_change", user, user, {"phone": before}, {"phone": phone}, request=request)
    return Response(MeSerializer(user, context={"request": request}).data)


@api_view(["GET", "POST", "DELETE"])
@permission_classes([IsAuthenticatedActive])
def me_consents(request):
    if request.method == "POST":
        Consent.objects.create(account=request.user, type=request.data["type"], source="P-03",
                               document_version=request.data.get("version", "1.0"))
    if request.method == "DELETE":
        Consent.objects.filter(account=request.user, type=request.data.get("type"), revoked_at__isnull=True) \
            .update(revoked_at=timezone.now())
    qs = Consent.objects.filter(account=request.user).order_by("-granted_at")
    return Response([{"id": c.id, "type": c.type, "version": c.document_version, "granted_at": c.granted_at,
                      "revoked_at": c.revoked_at, "source": c.source} for c in qs])


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def me_devices(request):
    did = request.data.get("device_id") or request.headers.get("X-Device-Id")
    if not did:
        raise ApiError("validation_error", "device_id обязателен", 400)
    Device.objects.update_or_create(account=request.user, device_id=did, defaults={
        "platform": request.data.get("platform", ""), "push_token": request.data.get("push_token", ""),
        "app_version": request.data.get("app_version", ""), "last_seen_at": timezone.now()})
    return Response({"ok": True})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticatedActive])
def me_cabinets(request):
    """AUTH-08. POST {key} — сохранить активный кабинет."""
    cabinets = services.get_cabinets(request.user)
    if request.method == "POST":
        key = request.data.get("key")
        cab = next((c for c in cabinets if c["key"] == key), None)
        if not cab:
            raise ApiError("not_found", "Кабинет недоступен", 404)
        if cab["kind"] == "b2b" and cab.get("status") != "APPROVED":
            raise ApiError("role_pending", "Роль ещё на проверке", 403)
        request.user.last_active_role = key
        request.user.last_workspace_id = cab["workspace_id"]
        request.user.save(update_fields=["last_active_role", "last_workspace_id"])
        audit("cabinet.switch", request.user, request.user, None, {"key": key}, request=request)
    return Response({"active": request.user.last_active_role, "cabinets": cabinets})


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def me_data_export(request):
    from apps.listings.models import Favorite, SavedSearch, ViewHistory

    u = request.user
    data = {
        "account": MeSerializer(u, context={"request": request}).data,
        "consents": list(Consent.objects.filter(account=u).values("type", "document_version", "granted_at", "revoked_at")),
        "favorites": list(Favorite.objects.filter(account=u).values("listing_id", "created_at")),
        "saved_searches": list(SavedSearch.objects.filter(account=u).values("name", "params", "created_at")),
        "history": list(ViewHistory.objects.filter(account=u).values("listing_id", "viewed_at")),
    }
    audit("pd.export", u, u, request=request)
    return Response(data)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def me_delete(request):
    """Мягкое удаление; ПД обезличиваются отложенно (правило 11.13)."""
    u = request.user
    u.deleted_at = timezone.now()
    u.is_active = False
    u.save(update_fields=["deleted_at", "is_active"])
    audit("account.delete", u, u, request=request)
    return Response(status=204)


# ---------------- Роли (ROLE-01…06) ----------------
class RoleDocSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = RoleDocument
        fields = ["id", "kind", "name", "status", "url", "created_at"]

    def get_url(self, obj):
        return abs_url(self.context.get("request"), obj.file.url) if obj.file else None


class RoleProfileSerializer(serializers.ModelSerializer):
    documents = RoleDocSerializer(many=True, read_only=True)
    district_ids = serializers.PrimaryKeyRelatedField(source="districts", many=True, queryset=District.objects.all(),
                                                      required=False)
    photo_url = serializers.SerializerMethodField()
    organization_name = serializers.CharField(source="organization.name", read_only=True, default=None)

    class Meta:
        model = RoleProfile
        fields = ["id", "type", "status", "full_name", "experience_years", "specializations", "district_ids", "about",
                  "public_phone", "whatsapp", "telegram", "org_data", "documents", "photo", "photo_url",
                  "decision_comment", "submitted_at", "reviewed_at", "organization_name", "created_at"]
        read_only_fields = ["status", "decision_comment", "submitted_at", "reviewed_at"]
        extra_kwargs = {"photo": {"write_only": True, "required": False}}

    def get_photo_url(self, obj):
        return abs_url(self.context.get("request"), obj.photo.url) if obj.photo else None


class RoleApplications(APIView):
    permission_classes = [IsAuthenticatedActive]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request):
        qs = RoleProfile.objects.filter(account=request.user).prefetch_related("documents")
        return Response(RoleProfileSerializer(qs, many=True, context={"request": request}).data)

    def post(self, request):
        t = request.data.get("type")
        if t not in dict(RoleProfile.TYPES):
            raise ApiError("validation_error", "Выберите роль", 400)
        if RoleProfile.objects.filter(account=request.user, type=t,
                                      status__in=["PENDING", "APPROVED", "NEEDS_INFO"]).exists():
            raise ApiError("conflict", "Заявка на эту роль уже есть", 409)
        rp = RoleProfile.objects.filter(account=request.user, type=t, status="DRAFT").first() or \
            RoleProfile.objects.create(account=request.user, type=t, full_name=request.user.name,
                                       public_phone=request.user.phone)
        return Response(RoleProfileSerializer(rp, context={"request": request}).data, status=201)


class RoleApplicationDetail(APIView):
    permission_classes = [IsAuthenticatedActive]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def obj(self, request, pk):
        rp = RoleProfile.objects.filter(account=request.user, pk=pk).first()
        if not rp:
            raise ApiError("not_found", "Заявка не найдена", 404)
        return rp

    def get(self, request, pk):
        return Response(RoleProfileSerializer(self.obj(request, pk), context={"request": request}).data)

    def patch(self, request, pk):
        rp = self.obj(request, pk)
        if rp.status not in ("DRAFT", "NEEDS_INFO", "REJECTED", "APPROVED"):
            raise ApiError("invalid_state", "Заявка на проверке — изменения недоступны", 422)
        ser = RoleProfileSerializer(rp, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def role_document_upload(request, pk):
    rp = RoleProfile.objects.filter(account=request.user, pk=pk).first()
    if not rp or "file" not in request.FILES:
        raise ApiError("validation_error", "Файл не передан", 400)
    f = request.FILES["file"]
    if f.size > 20 * 1024 * 1024:
        raise ApiError("file_too_large", "Файл больше 20 МБ", 400)
    doc = RoleDocument.objects.create(role_profile=rp, kind=request.data.get("kind", "other"), name=f.name, file=f)
    return Response(RoleDocSerializer(doc, context={"request": request}).data, status=201)


@api_view(["DELETE"])
@permission_classes([IsAuthenticatedActive])
def role_document_delete(request, pk, doc_id):
    RoleDocument.objects.filter(role_profile__account=request.user, role_profile_id=pk, id=doc_id).delete()
    return Response(status=204)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def role_submit(request, pk):
    rp = RoleProfile.objects.filter(account=request.user, pk=pk).first()
    if not rp:
        raise ApiError("not_found", "Заявка не найдена", 404)
    errors = {}
    if not rp.full_name:
        errors["full_name"] = ["Укажите ФИО"]
    if rp.type in ("AGENCY", "COMPANY", "DEVELOPER"):
        d = rp.org_data or {}
        if not d.get("name"):
            errors["org_name"] = ["Укажите название организации"]
        if not (d.get("inn") or "").isdigit() or len(d.get("inn", "")) != 14:
            errors["inn"] = ["ИНН — 14 цифр"]
    if not rp.documents.exists():
        errors["documents"] = ["Загрузите документы"]
    if not request.data.get("consent"):
        errors["consent"] = ["Подтвердите согласие на проверку данных"]
    if errors:
        raise ApiError("validation_error", next(iter(errors.values()))[0], 400, {"fields": errors})
    Consent.objects.create(account=request.user, type="verification", source="ROLE-04")
    rp.status, rp.submitted_at = "PENDING", timezone.now()
    rp.save(update_fields=["status", "submitted_at"])
    audit("role.submit", rp, request.user, request=request)
    return Response(RoleProfileSerializer(rp, context={"request": request}).data)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticatedActive])
def invitation_accept(request, code):
    """ROLE-06."""
    inv = Invitation.objects.filter(code=code).select_related("organization").first()
    if not inv or inv.expires_at < timezone.now():
        raise ApiError("invitation_invalid", "Приглашение недействительно или истекло", 404)
    info = {"organization": inv.organization.name, "org_role": inv.org_role, "expires_at": inv.expires_at,
            "accepted": bool(inv.accepted_at)}
    if request.method == "GET":
        return Response(info)
    if inv.accepted_at:
        raise ApiError("conflict", "Приглашение уже принято", 409)
    if inv.phone and inv.phone != request.user.phone:
        raise ApiError("permission_denied", "Приглашение выписано на другой номер", 403)
    with transaction.atomic():
        Membership.objects.update_or_create(account=request.user, organization=inv.organization, defaults={
            "org_role": inv.org_role, "status": "ACTIVE", "invited_by": inv.created_by, "joined_at": timezone.now()})
        RoleProfile.objects.get_or_create(account=request.user, type="REALTOR", organization=inv.organization,
                                          defaults={"status": "APPROVED", "full_name": request.user.name,
                                                    "public_phone": request.user.phone, "reviewed_at": timezone.now()})
        inv.accepted_at = timezone.now()
        inv.save(update_fields=["accepted_at"])
    audit("invitation.accept", inv, request.user, request=request)
    return Response({**info, "accepted": True}, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([AllowAny])
def referral_info(request, code):
    acc = Account.objects.filter(referral_code=code.upper()).first()
    if not acc:
        raise ApiError("not_found", "Код не найден", 404)
    return Response({"code": acc.referral_code, "referrer_name": (acc.name or "").split(" ")[0],
                     "bonus": ConfigKey.get("referral_rewards", {"referee": 100})["referee"]})
