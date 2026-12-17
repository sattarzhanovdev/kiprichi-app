import json
from unittest.mock import Mock, patch

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import Account
from apps.rewards.services import get_balance

from . import finik
from .models import Order


def keypair():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    public = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    return private.decode(), public.decode()


OUR_PRIVATE, OUR_PUBLIC = keypair()
FINIK_PRIVATE, FINIK_PUBLIC = keypair()


class FinikSignatureTests(SimpleTestCase):
    def test_official_example_from_docs(self):
        """Пример «Как правильно проверить подпись» из документации Finik."""
        body = {
            "fields": {
                "amount": 1, "webhook_url": "https://huntpro.kg/finik-callback",
                "paymentId": "141fc797-0366-480e-8ba7-2982632b2b2c",
                "success_redirect_url": "https://api.acquiring.averspay.kg/v1/redirect?paymentId=141fc797-0366-480e-8ba7-2982632b2b2c&clientId=1295102413&status=succeeded",
                "name": "HuntPro", "qrTransactionId": "aaa76e79-f808-4ac5-b88e-76a9b4055832"},
            "amount": 1, "transactionDate": 1781697937466, "clientId": "25c1aabe-fc4a-4968-85d9-90600466e9a5",
            "id": "320259584_aaa76e79-f808-4ac5-b88e-76a9b4055832_DEBIT", "status": "succeeded",
            "transactionId": "141fc797-0366-480e-8ba7-2982632b2b2c",
            "data": {"accountId": "8d4e1d11-e50c-4278-a5e2-4e55de196c6a", "description": "Order 2606",
                     "webhookUrl": "https://huntpro.kg/finik-callback", "name_en": "HuntPro"}}
        signature = (
            "jS1a8HW4BTIea8iCmoW/EF7FXUA0JSsHe/kSRBfCYdxFwvyrMe0SOfU9pAKzOOO0bIsa9FW+WqAzqxExHjcscmG8k/vwgB+dCMcM04K91vTL"
            "6eZAVOE/Hcx2iALNZnG6UVnP/jnUt8MjK+xwBhamwFktxdUovf+cVFZ2io10RAT1pOEIHtZceXbQeg7XlhcPuTAKmOuF1B4gGoksRtGglGww"
            "yvYaa9ml8OPMP3uoCaauYqT0aUKLTNsJdFfO0Q3Dvsy9uyWvuVa5t6adbIm+SHlbz9VGSZ2xrwgETUBVj86dfA3oiAgERLKhQTBSMTxRYlUK"
            "hPVHGfR3kjAhD3g4JQ==")
        text = finik.canonical_string("POST", "/finik-callback",
                                      {"Content-Type": "application/json", "Host": "huntpro.kg", "x-api-timestamp": "1781763261255"}, body)
        self.assertTrue(finik.verify(text, signature, finik.PROD_PUBLIC_KEY))
        self.assertFalse(finik.verify(text + " ", signature, finik.PROD_PUBLIC_KEY))


@override_settings(FINIK_ACCOUNT_ID="acc-1", FINIK_API_KEY="key-1", FINIK_PRIVATE_KEY=OUR_PRIVATE, FINIK_BETA=False,
                   PUBLIC_BASE_URL="https://kirpichi.test")
@patch.object(finik, "PROD_PUBLIC_KEY", FINIK_PUBLIC)
class FinikTopupTests(APITestCase):
    def setUp(self):
        self.user = Account.objects.create(phone="+996500000311")
        self.client.force_authenticate(self.user)

    def topup(self, response=None, key="f1", amount=250):
        response = response or Mock(status_code=302, headers={"location": "https://qr.finik.kg/abc"}, text="")
        with patch.object(finik.requests, "post", return_value=response) as post:
            r = self.client.post("/api/v1/rewards/topup/", {"amount": amount, "return_url": "kirpichi://pay/return"},
                                 format="json", HTTP_IDEMPOTENCY_KEY=key)
        return r, post

    def webhook(self, order, private=FINIK_PRIVATE, token=None, **changes):
        payload = {"id": "t1_DEBIT", "transactionId": "t1", "status": "SUCCEEDED", "amount": 250,
                   "fields": {"amount": 250, "paymentId": str(order.id)}, "data": {"accountId": "acc-1"}, **changes}
        token = token or finik.FinikProvider.webhook_token(order.id)
        path = f"/api/v1/billing/finik/webhook/{order.id}/{token}/"
        text = finik.canonical_string("POST", path, {"host": "testserver", "x-api-timestamp": "1"}, payload)
        return self.client.generic("POST", path, json.dumps(payload), content_type="application/json",
                                   HTTP_X_API_TIMESTAMP="1", HTTP_SIGNATURE=finik.sign(text, private))

    def order(self):
        self.topup()
        return Order.objects.get()

    def test_request_is_signed_and_link_returned(self):
        r, post = self.topup()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["payment_url"], "https://qr.finik.kg/abc")
        self.assertEqual(post.call_args.args[0], "https://api.acquiring.averspay.kg/v1/payment")
        kw = post.call_args.kwargs
        body = json.loads(kw["data"])
        self.assertEqual(body["Amount"], 250)
        self.assertEqual(body["Data"]["accountId"], "acc-1")
        text = finik.canonical_string("POST", "/v1/payment", {"host": "api.acquiring.averspay.kg", **kw["headers"]}, body)
        self.assertTrue(finik.verify(text, kw["headers"]["signature"], OUR_PUBLIC))
        self.assertFalse(kw["allow_redirects"])
        d = self.client.get(f"/api/v1/billing/orders/{r.data['order_id']}/")
        self.assertEqual(d.data["payment_url"], "https://qr.finik.kg/abc")
        self.assertEqual(get_balance(self.user), 0)

    def test_paid_once(self):
        o = self.order()
        self.assertEqual(self.webhook(o).status_code, 200)
        self.assertEqual(self.webhook(o).status_code, 200)
        o.refresh_from_db()
        self.assertEqual(o.status, "PAID")
        self.assertEqual(get_balance(self.user), 250)

    def test_late_payment_after_expiry_is_credited(self):
        o = self.order()
        Order.objects.update(status="EXPIRED")
        self.webhook(o)
        self.assertEqual(get_balance(self.user), 250)

    def test_forged_or_foreign_webhooks_give_nothing(self):
        o = self.order()
        self.assertEqual(self.webhook(o, private=OUR_PRIVATE).status_code, 400)
        self.assertEqual(self.webhook(o, token="0" * 40).status_code, 404)
        self.webhook(o, data={"accountId": "other-shop"})
        self.webhook(o, amount=1)
        self.webhook(o, amount="NaN")
        self.webhook(o, fields={"paymentId": "other"})
        o.refresh_from_db()
        self.assertEqual(o.status, "PENDING")
        self.assertEqual(get_balance(self.user), 0)

    def test_finik_error_is_reported(self):
        r, _ = self.topup(Mock(status_code=401, headers={}, text='{"ErrorMessage": "An invalid signature is provided"}'))
        self.assertEqual(r.status_code, 502)
        self.assertEqual(Order.objects.get().status, "FAILED")

    def test_fake_page_cannot_pay_finik_order(self):
        o = self.order()
        self.assertEqual(self.client.post(f"/pay/fake/{o.id}/", {"result": "ok"}).status_code, 404)
        self.assertEqual(get_balance(self.user), 0)

    def test_return_opens_only_the_app(self):
        o = self.order()
        url = f"/api/v1/billing/finik/return/{o.id}/"
        self.assertEqual(self.client.get(url)["Location"], f"kirpichi://pay/return?order_id={o.id}")
        Order.objects.update(return_url="https://evil.example/")
        self.assertEqual(self.client.get(url)["Location"], f"kirpichi://pay/return?order_id={o.id}")

    @override_settings(FINIK_PRIVATE_KEY="")
    def test_without_private_key_finik_is_off(self):
        r, post = self.topup()
        post.assert_not_called()
        self.assertEqual(Order.objects.get().provider, "fake")
