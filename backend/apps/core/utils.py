"""Общие утилиты: ошибки API, пагинация, идемпотентность, аудит, уведомления."""
import functools
import json
import logging

from django.conf import settings
from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.utils.encoders import JSONEncoder as DRFJSONEncoder

log = logging.getLogger("kirpichi")


class ApiError(APIException):
    """Ошибка с машинным кодом: {"error": {"code", "message", "details"}}."""

    def __init__(self, code, message, status_code=400, details=None):
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}
        super().__init__(message)


def lang_of(request):
    if request is None:
        return "ru"
    raw = (request.headers.get("Accept-Language") or "ru")[:2].lower()
    return {"kg": "ky"}.get(raw, raw) if raw in ("ru", "ky", "kg", "en") else "ru"


def client_ip(request):
    fwd = request.META.get("HTTP_X_FORWARDED_FOR")
    return fwd.split(",")[0].strip() if fwd else request.META.get("REMOTE_ADDR", "")


def mask_phone(phone):
    if not phone or len(phone) < 6:
        return phone
    return f"{phone[:4]} *** ** {phone[-2:]}"


def audit(action, entity, actor=None, before=None, after=None, comment="", request=None, workspace_id=None):
    from .models import AuditEvent

    AuditEvent.objects.create(
        actor=actor if (actor and actor.is_authenticated) else None,
        action=action,
        entity_type=entity.__class__.__name__ if entity is not None else "",
        entity_id=str(getattr(entity, "pk", "") or ""),
        workspace_id=workspace_id,
        before=before,
        after=after,
        comment=comment or "",
        ip=client_ip(request) if request else "",
        user_agent=(request.headers.get("User-Agent", "")[:300] if request else ""),
    )


def notify(account, type, title, body="", deep_link="", cabinet="b2c"):
    """Уведомление в центр уведомлений + push (без персональных данных клиентов)."""
    from .models import Notification

    n = Notification.objects.create(account=account, type=type, title=title, body=body,
                                    deep_link=deep_link, cabinet=cabinet)
    push_settings = (account.settings or {}).get("push", {})
    if push_settings.get("all", True) and push_settings.get(type.split("_")[0], True):
        send_push(account, title, body, {"deep_link": deep_link, "cabinet": cabinet})
    return n


def send_push(account, title, body, data):
    tokens = list(account.devices.exclude(push_token="").values_list("push_token", flat=True))
    if not tokens:
        return
    if not settings.EXPO_PUSH_ENABLED:
        log.info("[push:fake] %s → %s: %s", mask_phone(account.phone), title, body)
        return
    import threading

    import requests

    def _send():
        try:
            requests.post("https://exp.host/--/api/v2/push/send", timeout=10,
                          json=[{"to": t, "title": title, "body": body, "data": data} for t in tokens])
        except Exception as exc:  # pragma: no cover
            log.warning("push failed: %s", exc)

    threading.Thread(target=_send, daemon=True).start()


def idempotent(scope):
    """Декоратор для POST-действий: повтор с тем же Idempotency-Key возвращает прежний ответ."""

    def deco(fn):
        @functools.wraps(fn)
        def wrapper(self, request, *args, **kwargs):
            from .models import IdempotencyRecord

            key = request.headers.get("Idempotency-Key")
            if not key:
                raise ApiError("idempotency_key_required", "Нужен заголовок Idempotency-Key", 400)
            account = request.user if request.user.is_authenticated else None
            rec = IdempotencyRecord.objects.filter(key=key, account=account, scope=scope).first()
            if rec:
                return Response(rec.body, status=rec.status_code)
            try:
                # Действие и запись ключа — одна транзакция: при сбое ничего не создаётся наполовину.
                with transaction.atomic():
                    response = fn(self, request, *args, **kwargs)
                    if 200 <= response.status_code < 300:
                        body = json.loads(json.dumps(response.data, cls=DRFJSONEncoder))  # UUID, Decimal, даты → JSON
                        IdempotencyRecord.objects.create(key=key, account=account, scope=scope,
                                                         status_code=response.status_code, body=body)
            except IntegrityError:
                rec = IdempotencyRecord.objects.filter(key=key, account=account, scope=scope).first()
                if not rec:
                    raise
                return Response(rec.body, status=rec.status_code)
            return response

        return wrapper

    return deco


def person_photo(request, pro=None, account=None):
    """Фото человека: фото из анкеты специалиста, иначе аватар его аккаунта."""
    if pro is not None and pro.photo:
        return abs_url(request, pro.photo.url)
    account = account if account is not None else (pro.account if pro is not None else None)
    return abs_url(request, account.avatar.url) if account is not None and account.avatar else None


def abs_url(request, path):
    if not path:
        return None
    if path.startswith("http"):
        return path
    if request is not None:
        return request.build_absolute_uri(path)
    return settings.PUBLIC_BASE_URL.rstrip("/") + path


OK = status.HTTP_200_OK
