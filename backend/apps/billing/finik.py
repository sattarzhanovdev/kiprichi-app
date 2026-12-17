"""Finik (эквайринг, Web SDK): https://www.finik.kg/documentation/web-sdk/integration/

Запрос подписываем своим приватным ключом (RSA-SHA256), уведомление проверяем публичным ключом Finik.
Ключи живут только на сервере: в приложение они не попадают.
"""
import base64
import hashlib
import hmac
import json
import logging
import time
from decimal import Decimal, InvalidOperation
from urllib.parse import quote, urlsplit

import requests
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from django.conf import settings

from apps.core.utils import ApiError

log = logging.getLogger("kirpichi")

PROD_URL = "https://api.acquiring.averspay.kg"
BETA_URL = "https://beta.api.acquiring.averspay.kg"
PAYMENT_PATH = "/v1/payment"

# Публичные ключи Finik из раздела «Справочник» документации.
PROD_PUBLIC_KEY = """-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuF/PUmhMPPidcMxhZBPb
BSGJoSphmCI+h6ru8fG8guAlcPMVlhs+ThTjw2LHABvciwtpj51ebJ4EqhlySPyT
hqSfXI6Jp5dPGJNDguxfocohaz98wvT+WAF86DEglZ8dEsfoumojFUy5sTOBdHEu
g94B4BbrJvjmBa1YIx9Azse4HFlWhzZoYPgyQpArhokeHOHIN2QFzJqeriANO+wV
aUMta2AhRVZHbfyJ36XPhGO6A5FYQWgjzkI65cxZs5LaNFmRx6pjnhjIeVKKgF99
4OoYCzhuR9QmWkPl7tL4Kd68qa/xHLz0Psnuhm0CStWOYUu3J7ZpzRK8GoEXRcr8
tQIDAQAB
-----END PUBLIC KEY-----
"""
BETA_PUBLIC_KEY = """-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwlrlKz/8gLWd1ARWGA/8
o3a3Qy8G+hPifyqiPosiTY6nCHovANMIJXk6DH4qAqqZeLu8pLGxudkPbv8dSyG7
F9PZEAryMPzjoB/9P/F6g0W46K/FHDtwTM3YIVvstbEbL19m8yddv/xCT9JPPJTb
LsSTVZq5zCqvKzpupwlGS3Q3oPyLAYe+ZUn4Bx2J1WQrBu3b08fNaR3E8pAkCK27
JqFnP0eFfa817VCtyVKcFHb5ij/D0eUP519Qr/pgn+gsoG63W4pPHN/pKwQUUiAy
uLSHqL5S2yu1dffyMcMVi9E/Q2HCTcez5OvOllgOtkNYHSv9pnrMRuws3u87+hNT
ZwIDAQAB
-----END PUBLIC KEY-----
"""


def _js_numbers(value):
    """Как JSON.stringify: 100.0 пишется как 100."""
    if isinstance(value, dict):
        return {k: _js_numbers(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_js_numbers(v) for v in value]
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def canonical_json(body) -> str:
    """Библиотека Finik сортирует только ключи верхнего уровня, порядок вложенных оставляет как пришёл."""
    return json.dumps(_js_numbers(dict(sorted(body.items()))), separators=(",", ":"), ensure_ascii=False)


def canonical_string(method, path, headers, body, query=None) -> str:
    """Строка для подписи: метод, путь, host и x-api-*, query (если есть), тело с отсортированными верхними ключами."""
    lower = {k.lower(): str(v) for k, v in headers.items()}
    api = sorted(k for k in lower if k.startswith("x-api-"))
    parts = [method.lower(), path, "&".join(f"{k}:{lower[k]}" for k in ["host", *api])]
    if query:
        parts.append("&".join(f"{quote(k, safe='')}={quote(str(v or ''), safe='')}" for k, v in sorted(query.items())))
    parts.append(canonical_json(body))
    return "\n".join(parts)


def sign(text: str, private_pem: str) -> str:
    key = serialization.load_pem_private_key(private_pem.encode(), password=None)
    return base64.b64encode(key.sign(text.encode(), padding.PKCS1v15(), hashes.SHA256())).decode()


def verify(text: str, signature: str, public_pem: str) -> bool:
    try:
        key = serialization.load_pem_public_key(public_pem.encode())
        key.verify(base64.b64decode(signature or "", validate=True), text.encode(), padding.PKCS1v15(), hashes.SHA256())
        return True
    except (InvalidSignature, ValueError):
        return False


class FinikProvider:
    code = "finik"

    @staticmethod
    def configured():
        return bool(settings.FINIK_API_KEY and settings.FINIK_ACCOUNT_ID and settings.FINIK_PRIVATE_KEY)

    @staticmethod
    def webhook_token(order_id) -> str:
        """Секрет в адресе уведомления. Finik подписывает уведомления всех магазинов одним ключом, поэтому
        без секрета чужой магазин мог бы прислать нам своё настоящее уведомление с номером нашего заказа."""
        return hmac.new(settings.SECRET_KEY.encode(), f"finik-webhook:{order_id}".encode(), hashlib.sha256).hexdigest()[:40]

    def create_payment(self, order):
        base = BETA_URL if settings.FINIK_BETA else PROD_URL
        site = settings.PUBLIC_BASE_URL.rstrip("/")
        order.provider_payment_id = str(order.id)
        body = {
            "Amount": int(order.amount) if order.amount == int(order.amount) else float(order.amount),
            "CardType": "FINIK_QR",
            "PaymentId": order.provider_payment_id,
            "RedirectUrl": f"{site}/api/v1/billing/finik/return/{order.id}/",
            "Lang": "ru",
            "Data": {
                "accountId": settings.FINIK_ACCOUNT_ID,
                "name_en": "Kirpichi",
                "description": order.title,
                "webhookUrl": f"{site}/api/v1/billing/finik/webhook/{order.id}/{self.webhook_token(order.id)}/",
                "endDate": int(order.expires_at.timestamp() * 1000),
            },
        }
        headers = {"x-api-key": settings.FINIK_API_KEY, "x-api-timestamp": str(int(time.time() * 1000))}
        text = canonical_string("POST", PAYMENT_PATH, {"host": urlsplit(base).netloc, **headers}, body)
        unavailable = ApiError("payment_unavailable", "Не удалось открыть оплату. Попробуйте ещё раз чуть позже", 502)
        try:
            response = requests.post(
                base + PAYMENT_PATH, data=canonical_json(body).encode(), allow_redirects=False,
                headers={**headers, "content-type": "application/json", "signature": sign(text, settings.FINIK_PRIVATE_KEY)},
                timeout=settings.FINIK_TIMEOUT_SECONDS)
        except (requests.RequestException, ValueError) as e:
            log.error("finik: заказ %s, запрос не прошёл: %s", order.id, type(e).__name__)
            raise unavailable
        url = response.headers.get("location", "")
        if response.status_code != 302 or not url.startswith("https://"):
            log.error("finik: заказ %s, ответ %s: %s", order.id, response.status_code, response.text[:300])
            raise unavailable
        return url

    def refund(self, order, amount):
        raise ApiError("refund_manual", "Возврат по Finik оформляется в кабинете Finik", 422)

    def verify_request(self, request, payload) -> bool:
        headers = {"host": request.get_host(),
                   **{k: v for k, v in request.headers.items() if k.lower().startswith("x-api-")}}
        text = canonical_string(request.method, request.path, headers, payload, request.GET.dict())
        return verify(text, request.headers.get("signature", ""), BETA_PUBLIC_KEY if settings.FINIK_BETA else PROD_PUBLIC_KEY)

    @staticmethod
    def matches(order, payload) -> bool:
        """Уведомление относится к этому заказу: наш счёт, тот же платёж и полная сумма."""
        fields = payload.get("fields") if isinstance(payload.get("fields"), dict) else {}
        data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        try:
            paid = Decimal(str(payload.get("amount")))
        except InvalidOperation:
            return False
        return (paid.is_finite() and paid == order.amount
                and str(fields.get("paymentId") or "") == order.provider_payment_id
                and data.get("accountId", settings.FINIK_ACCOUNT_ID) == settings.FINIK_ACCOUNT_ID)
