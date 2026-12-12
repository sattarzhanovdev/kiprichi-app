import hashlib
import logging
import re
import secrets
from datetime import timedelta
from xml.etree import ElementTree as ET

import requests

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.core.utils import ApiError, mask_phone

from .models import Account, Consent, Membership, OtpRequest, RoleProfile, Workspace

log = logging.getLogger("kirpichi")


def normalize_phone(raw):
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("0") and len(digits) == 10:
        digits = "996" + digits[1:]
    if len(digits) == 9:
        digits = "996" + digits
    if not re.fullmatch(r"\d{11,15}", digits):
        raise ApiError("invalid_phone", "Неверный номер телефона", 400)
    return "+" + digits


def _hash(phone, code):
    return hashlib.sha256(f"{phone}:{code}:{settings.SECRET_KEY}".encode()).hexdigest()


class SmsProvider:
    """Адаптер SMS-шлюза. В dev — фейк, код пишется в лог."""

    @staticmethod
    def send(phone, text):
        if settings.SMS_PROVIDER == "fake":
            log.info("[sms:fake] %s → %s", mask_phone(phone), text)
            return True
        if settings.SMS_PROVIDER == "chatflow":
            return SmsProvider.send_chatflow(phone, text)
        if settings.SMS_PROVIDER not in ("nikita", "nikita_otp") or not all((
            settings.SMS_NIKITA_LOGIN, settings.SMS_NIKITA_PASSWORD, settings.SMS_NIKITA_SENDER,
        )):
            raise ApiError("sms_unavailable", "SMS-сервис пока недоступен", 503)

        message_id = secrets.token_hex(6)
        message = ET.Element("message")
        for name, value in (
            ("login", settings.SMS_NIKITA_LOGIN), ("pwd", settings.SMS_NIKITA_PASSWORD),
            ("id", message_id), ("sender", settings.SMS_NIKITA_SENDER), ("text", text),
        ):
            ET.SubElement(message, name).text = value
        ET.SubElement(ET.SubElement(message, "phones"), "phone").text = phone.lstrip("+")
        try:
            response = requests.post(
                "https://smspro.nikita.kg/api/message",
                data=ET.tostring(message, encoding="utf-8", xml_declaration=True),
                headers={"Content-Type": "application/xml; charset=utf-8"},
                timeout=(3, 8), allow_redirects=False,
            )
            response.raise_for_status()
            result = ET.fromstring(response.content)
            if result.tag.rsplit("}", 1)[-1] == "response" and result.findtext("{*}id") == message_id \
                    and result.findtext("{*}status") == "0" and result.findtext("{*}phones") == "1":
                return True
        except (requests.RequestException, ET.ParseError):
            pass
        log.warning("Nikita SMS request was not accepted, id=%s", message_id)
        raise ApiError("sms_unavailable", "Не удалось отправить SMS. Попробуйте позже", 503)


    @staticmethod
    def send_chatflow(phone, text):
        if not settings.CHATFLOW_API_TOKEN or not settings.CHATFLOW_INSTANCE_ID:
            raise ApiError("sms_unavailable", "Отправка кодов пока недоступна", 503)
        try:
            response = requests.get(
                "https://app.chatflow.kz/api/v1/send-text",
                params={"token": settings.CHATFLOW_API_TOKEN, "instance_id": settings.CHATFLOW_INSTANCE_ID,
                        "msg": text, "jid": f"{phone.lstrip('+')}@c.us"},
                timeout=(3, 8), allow_redirects=False,
            )
            if response.ok and response.json().get("success") is True:
                return True
        except (requests.RequestException, ValueError, AttributeError):
            pass
        log.warning("Chatflow did not accept the verification message")
        raise ApiError("sms_unavailable", "Не удалось отправить код в WhatsApp. Попробуйте позже", 503)

    @staticmethod
    def _nikita_otp_post(endpoint, payload, error_message):
        if not settings.SMS_NIKITA_OTP_API_KEY:
            raise ApiError("sms_unavailable", "SMS-сервис пока недоступен", 503)
        try:
            response = requests.post(
                f"https://smspro.nikita.kg/api/otp/{endpoint}",
                json=payload,
                headers={"X-API-KEY": settings.SMS_NIKITA_OTP_API_KEY},
                timeout=(3, 8),
                allow_redirects=False,
            )
            response.raise_for_status()
            return response.json()
        except (requests.RequestException, ValueError):
            log.warning("Nikita OTP request failed on %s", endpoint)
            raise ApiError("sms_unavailable", error_message, 503)

    @staticmethod
    def send_otp(phone):
        tx_id = secrets.token_hex(12)
        data = SmsProvider._nikita_otp_post(
            "send",
            {"transaction_id": tx_id, "phone": phone.lstrip("+")},
            "Не удалось отправить SMS. Попробуйте позже",
        )
        token = str(data.get("token") or "") if isinstance(data, dict) else ""
        if isinstance(data, dict) and str(data.get("status")) == "0" and token:
            return token
        log.warning("Nikita OTP send rejected, tx=%s status=%s", tx_id,
                    data.get("status") if isinstance(data, dict) else None)
        raise ApiError("sms_unavailable", "Не удалось отправить SMS. Попробуйте позже", 503)

    @staticmethod
    def verify_otp(token, code):
        if not code:
            return "invalid"
        data = SmsProvider._nikita_otp_post(
            "verify",
            {"code": code, "token": token},
            "Не удалось проверить код. Попробуйте позже",
        )
        status_code = str(data.get("status", "")) if isinstance(data, dict) else ""
        if status_code == "0":
            return "valid"
        if status_code in ("12", "13"):
            return "expired"
        if status_code == "14":
            return "invalid"
        log.warning("Nikita OTP verify failed, status=%s", status_code)
        raise ApiError("sms_unavailable", "Не удалось проверить код. Попробуйте позже", 503)


def request_otp(phone, ip="", device_id="", purpose="login"):
    phone = normalize_phone(phone)
    now = timezone.now()
    recent = OtpRequest.objects.filter(phone=phone, created_at__gte=now - timedelta(hours=1))
    last = recent.order_by("-created_at").first()
    if last and (now - last.created_at).total_seconds() < 60:
        wait = 60 - int((now - last.created_at).total_seconds())
        raise ApiError("otp_too_often", f"Повторный код можно запросить через {wait} с", 429, {"retry_after": wait})
    if recent.count() >= 5:
        raise ApiError("otp_limit", "Слишком много запросов кода. Попробуйте через час", 429, {"retry_after": 3600})
    if ip and OtpRequest.objects.filter(ip=ip, created_at__gte=now - timedelta(hours=1)).count() >= 20:
        raise ApiError("otp_limit", "Слишком много запросов с этого адреса", 429, {"retry_after": 3600})

    test_admin = purpose == "admin" and settings.ADMIN_TEST_OTP_CODE
    # Фиксированный код: в dev для всех, в prod — только для номеров из OTP_TEST_PHONES (ревью сторов, QA).
    test_phone = phone in settings.OTP_TEST_PHONES or settings.OTP_FIXED_FOR_ALL
    if settings.SMS_PROVIDER == "fake" and not settings.DEBUG and not test_admin and not test_phone:
        raise ApiError("sms_unavailable", "SMS-сервис пока недоступен", 503)
    uses_external_otp = settings.SMS_PROVIDER == "nikita_otp" and not test_admin and not test_phone
    code = ""
    if not uses_external_otp:
        fixed = settings.SMS_PROVIDER == "fake" or test_phone
        code = settings.OTP_FAKE_CODE if fixed else \
            "".join(secrets.choice("0123456789") for _ in range(settings.OTP_LENGTH))
        if test_admin:
            code = test_admin
    OtpRequest.objects.filter(phone=phone, purpose=purpose, status="SENT").update(status="EXPIRED")
    otp = OtpRequest.objects.create(phone=phone, code_hash=_hash(phone, code) if code else "", ip=ip,
                                    device_id=device_id, purpose=purpose,
                                    expires_at=now + timedelta(seconds=settings.OTP_TTL_SECONDS))
    if uses_external_otp:
        try:
            otp.provider_token = SmsProvider.send_otp(phone)
            otp.save(update_fields=["provider_token"])
        except ApiError:
            otp.delete()
            raise
    elif not test_admin and not (test_phone and settings.SMS_PROVIDER != "fake"):
        try:
            SmsProvider.send(phone, f"Кирпичи: код {code}")
        except ApiError:
            otp.delete()
            raise
    return {"phone": phone, "resend_in": 60, "length": settings.OTP_LENGTH, "ttl": settings.OTP_TTL_SECONDS}


def check_otp(phone, code, purpose="login"):
    phone = normalize_phone(phone)
    otp = OtpRequest.objects.filter(phone=phone, purpose=purpose, status="SENT").order_by("-created_at").first()
    if not otp or otp.expires_at < timezone.now():
        raise ApiError("otp_expired", "Код истёк. Запросите новый", 400)
    if otp.attempts >= 5:
        otp.status = "BLOCKED"
        otp.save(update_fields=["status"])
        raise ApiError("otp_attempts", "Превышено число попыток. Запросите новый код", 429)
    if otp.provider_token:
        verdict = SmsProvider.verify_otp(otp.provider_token, code)
        if verdict == "expired":
            OtpRequest.objects.filter(pk=otp.pk, status="SENT").update(status="EXPIRED")
            raise ApiError("otp_expired", "Код истёк. Запросите новый", 400)
        if verdict != "valid":
            OtpRequest.objects.filter(pk=otp.pk, status="SENT").update(attempts=F("attempts") + 1)
            otp.attempts += 1
            raise ApiError("otp_invalid", "Неверный код", 400, {"attempts_left": 5 - otp.attempts})
    elif otp.code_hash != _hash(phone, code):
        OtpRequest.objects.filter(pk=otp.pk, status="SENT").update(attempts=F("attempts") + 1)
        otp.attempts += 1
        raise ApiError("otp_invalid", "Неверный код", 400, {"attempts_left": 5 - otp.attempts})
    if not OtpRequest.objects.filter(pk=otp.pk, status="SENT", attempts=otp.attempts).update(status="USED"):
        raise ApiError("otp_expired", "Запросите новый код", 400)
    return phone


@transaction.atomic
def login_or_register(phone, consent_version="1.0", device=None):
    account, is_new = Account.objects.get_or_create(phone=phone)
    if account.deleted_at:
        raise ApiError("account_deleted", "Аккаунт удалён", 403)
    if account.is_blocked:
        raise ApiError("account_blocked", "Аккаунт заблокирован", 403, {"reason": account.blocked_reason})
    if is_new:
        for t in ("terms", "privacy"):
            Consent.objects.create(account=account, type=t, document_version=consent_version, source="AUTH-04")
        Workspace.objects.get_or_create(kind=Workspace.PERSONAL, account=account, defaults={"name": phone})
    if device and device.get("device_id"):
        from .models import Device

        Device.objects.update_or_create(account=account, device_id=device["device_id"], defaults={
            "platform": device.get("platform", ""), "app_version": device.get("app_version", ""),
            "last_seen_at": timezone.now()})
    return account, is_new or not account.name


def approved_pro(account):
    return account.role_profiles.filter(status="APPROVED").order_by("-reviewed_at").first()


def get_cabinets(account):
    cabinets = [{"key": "b2c", "kind": "b2c", "title": "Личный", "subtitle": "Покупатель / арендатор",
                 "workspace_id": None}]
    for rp in account.role_profiles.exclude(status__in=["DRAFT"]).select_related("organization"):
        if rp.type == "REALTOR" and not rp.organization_id:
            ws = account.personal_workspace
            cabinets.append({"key": f"pro:{ws.id}", "kind": "b2b", "title": "Кабинет риелтора",
                             "subtitle": rp.full_name or account.name, "workspace_id": str(ws.id),
                             "status": rp.status, "role": "REALTOR"})
    for m in account.memberships.filter(status="ACTIVE").select_related("organization"):
        ws, _ = Workspace.objects.get_or_create(kind=Workspace.ORGANIZATION, organization=m.organization,
                                                defaults={"name": m.organization.name})
        rp = account.role_profiles.filter(organization=m.organization).first()
        cabinets.append({"key": f"org:{ws.id}", "kind": "b2b",
                         "title": m.organization.name, "subtitle": {
                             "OWNER": "Руководитель", "MANAGER": "Менеджер команды", "REALTOR": "Риелтор",
                             "ASSISTANT": "Ассистент", "OBSERVER": "Наблюдатель"}[m.org_role],
                         "workspace_id": str(ws.id), "status": rp.status if rp else "APPROVED",
                         "role": m.org_role, "org_type": m.organization.type})
    return cabinets


def resolve_workspace(request):
    """Шаги 2–3 проверки доступа. Устанавливает request.workspace и request.membership."""
    account = request.user
    ws_id = request.headers.get("X-Workspace-Id") or (str(account.last_workspace_id) if account.last_workspace_id else None)
    request.membership = None
    roles = list(account.role_profiles.all())
    if ws_id:
        ws = Workspace.objects.filter(id=ws_id).select_related("organization").first()
        if ws and ws.kind == Workspace.PERSONAL and ws.account_id == account.id:
            _require_role(roles, None)
            request.workspace = ws
            return ws
        if ws and ws.kind == Workspace.ORGANIZATION:
            m = Membership.objects.filter(account=account, organization=ws.organization).first()
            if not m or m.status != "ACTIVE":
                raise ApiError("membership_required", "Вы не состоите в этой организации", 403)
            request.workspace, request.membership = ws, m
            return ws
    # Без явного workspace: первое активное членство или личный кабинет риелтора
    m = Membership.objects.filter(account=account, status="ACTIVE").select_related("organization").first()
    if m:
        ws, _ = Workspace.objects.get_or_create(kind=Workspace.ORGANIZATION, organization=m.organization,
                                                defaults={"name": m.organization.name})
        request.workspace, request.membership = ws, m
        return ws
    _require_role(roles, None)
    request.workspace = account.personal_workspace
    return request.workspace


def _require_role(roles, org_id):
    personal = [r for r in roles if r.type == "REALTOR" and r.organization_id == org_id]
    if not personal:
        raise ApiError("role_required", "Подключите профессиональную роль", 403)
    if not any(r.status == "APPROVED" for r in personal):
        code = "role_pending" if any(r.status in ("PENDING", "NEEDS_INFO") for r in personal) else "role_required"
        raise ApiError(code, "Роль ещё не одобрена", 403)


def role_label(rp):
    return {"REALTOR": "Риелтор", "AGENCY": "Агентство", "COMPANY": "Риелторская компания",
            "DEVELOPER": "Застройщик"}.get(rp.type, rp.type) if rp else "Собственник"


@transaction.atomic
def approve_role(rp: RoleProfile, staff, comment=""):
    from apps.core.utils import audit, notify

    from .models import Organization

    before = rp.status
    if rp.type in ("AGENCY", "COMPANY", "DEVELOPER") and not rp.organization_id:
        d = rp.org_data or {}
        org = Organization.objects.create(type=rp.type, name=d.get("name") or rp.full_name, inn=d.get("inn", ""),
                                          legal_form=d.get("legal_form", ""), legal_address=d.get("legal_address", ""),
                                          actual_address=d.get("actual_address", ""), phone=rp.account.phone,
                                          contact_person=rp.full_name, website=d.get("website", ""),
                                          verification_status="APPROVED")
        Workspace.objects.create(kind=Workspace.ORGANIZATION, organization=org, name=org.name)
        Membership.objects.create(account=rp.account, organization=org, org_role="OWNER", status="ACTIVE",
                                  joined_at=timezone.now())
        rp.organization = org
    rp.status = "APPROVED"
    rp.reviewed_by, rp.reviewed_at, rp.decision_comment = staff, timezone.now(), comment
    rp.save()
    audit("role.approve", rp, staff, {"status": before}, {"status": "APPROVED"}, comment)
    notify(rp.account, "role_approved", "Роль подтверждена",
           "Профессиональный кабинет доступен. Переключитесь в профиле.", "/role/status", "b2c")
    from apps.rewards.services import track

    track(rp.account, "role_approved")
    return rp
