from unittest.mock import Mock, patch
from xml.etree import ElementTree as ET

from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import OtpRequest
from apps.accounts.services import SmsProvider
from apps.core.utils import ApiError


@override_settings(SMS_PROVIDER="nikita", SMS_NIKITA_LOGIN="partner",
                   SMS_NIKITA_PASSWORD="example", SMS_NIKITA_SENDER="Kirpichi")
class NikitaSmsTests(SimpleTestCase):
    @patch("apps.accounts.services.requests.post")
    def test_uses_https_and_requires_gateway_acceptance(self, post):
        def respond(url, *, data, **kwargs):
            message = ET.fromstring(data)
            self.assertEqual(url, "https://smspro.nikita.kg/api/message")
            self.assertEqual(message.findtext("phones/phone"), "996555000001")
            self.assertEqual(message.findtext("text"), "Кирпичи: код 123456")
            self.assertFalse(kwargs["allow_redirects"])
            return Mock(content=(
                f'<response xmlns="http://Giper.mobi/schema/Message"><id>{message.findtext('id')}</id><status>0</status><phones>1</phones></response>'
            ).encode())

        post.side_effect = respond
        self.assertTrue(SmsProvider.send("+996555000001", "Кирпичи: код 123456"))
        post.side_effect = None
        post.return_value = Mock(content=b"<response><status>2</status></response>")
        with self.assertRaises(ApiError):
            SmsProvider.send("+996555000001", "Кирпичи: код 123456")


class OtpProductionGuardTests(APITestCase):
    url = "/api/v1/auth/otp/request/"

    @override_settings(DEBUG=False, SMS_PROVIDER="fake", OTP_TEST_PHONES=set())
    def test_fake_code_is_refused_in_production(self):
        r = self.client.post(self.url, {"phone": "+996555123456", "consent": True}, format="json")
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.data["error"]["code"], "sms_unavailable")

    @override_settings(DEBUG=False, SMS_PROVIDER="nikita", OTP_TEST_PHONES={"+996555123456"}, OTP_FAKE_CODE="0000")
    @patch("apps.accounts.services.SmsProvider.send")
    def test_review_phone_gets_fixed_code_without_sms(self, send):
        r = self.client.post(self.url, {"phone": "+996555123456", "consent": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        send.assert_not_called()
        r = self.client.post("/api/v1/auth/otp/verify/", {"phone": "+996555123456", "code": "0000"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)

    @override_settings(DEBUG=False, SMS_PROVIDER="nikita", OTP_TEST_PHONES=set())
    @patch("apps.accounts.services.SmsProvider.send", return_value=True)
    def test_real_phone_gets_random_code_by_sms(self, send):
        r = self.client.post(self.url, {"phone": "+996700111222", "consent": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        text = send.call_args.args[1]
        self.assertRegex(text, r"^Кирпичи: код \d{4}$")
        r = self.client.post("/api/v1/auth/otp/verify/", {"phone": "+996700111222", "code": "0000"}, format="json")
        self.assertEqual(r.status_code, 400)


@override_settings(DEBUG=False, SMS_PROVIDER="nikita_otp", SMS_NIKITA_OTP_API_KEY="secret-otp-key",
                   OTP_TEST_PHONES={"+996555123456"}, OTP_FAKE_CODE="0000")
class NikitaOtpApiTests(APITestCase):
    request_url = "/api/v1/auth/otp/request/"
    verify_url = "/api/v1/auth/otp/verify/"

    @patch("apps.accounts.services.requests.post")
    def test_send_and_verify_via_nikita_otp(self, post):
        def respond(url, *, json, headers, **kwargs):
            self.assertEqual(headers["X-API-KEY"], "secret-otp-key")
            self.assertFalse(kwargs["allow_redirects"])
            if url.endswith("/send"):
                self.assertEqual(json["phone"], "996700111222")
                self.assertTrue(json["transaction_id"])
                return Mock(json=lambda: {"token": "tok-123", "status": 0, "description": "Code Sent"})
            self.assertEqual(url, "https://smspro.nikita.kg/api/otp/verify")
            self.assertEqual(json["token"], "tok-123")
            if json["code"] == "4321":
                return Mock(json=lambda: {"status": 0, "description": "Code Valid"})
            return Mock(json=lambda: {"status": 14, "description": "Invalid Code"})

        post.side_effect = respond
        r = self.client.post(self.request_url, {"phone": "+996700111222", "consent": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        otp = OtpRequest.objects.get(phone="+996700111222")
        self.assertEqual(otp.provider_token, "tok-123")
        self.assertEqual(otp.code_hash, "")

        r = self.client.post(self.verify_url, {"phone": "+996700111222", "code": "0000"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["details"]["attempts_left"], 4)

        r = self.client.post(self.verify_url, {"phone": "+996700111222", "code": "4321"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("access", r.data)
        otp.refresh_from_db()
        self.assertEqual(otp.status, "USED")

    @patch("apps.accounts.services.requests.post")
    def test_expired_token_marks_expired(self, post):
        post.side_effect = [
            Mock(json=lambda: {"token": "tok-exp", "status": 0}),
            Mock(json=lambda: {"status": 13, "description": "Time-Expired"}),
        ]
        r = self.client.post(self.request_url, {"phone": "+996700111333", "consent": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        r = self.client.post(self.verify_url, {"phone": "+996700111333", "code": "1111"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["code"], "otp_expired")
        self.assertEqual(OtpRequest.objects.get(phone="+996700111333").status, "EXPIRED")

    @patch("apps.accounts.services.requests.post")
    def test_failed_send_deletes_otp_record(self, post):
        post.return_value = Mock(json=lambda: {"status": 5, "description": "Sender or text are not set"})
        r = self.client.post(self.request_url, {"phone": "+996700111444", "consent": True}, format="json")
        self.assertEqual(r.status_code, 503)
        self.assertFalse(OtpRequest.objects.filter(phone="+996700111444").exists())

    @patch("apps.accounts.services.requests.post")
    def test_review_phone_skips_nikita_otp_api(self, post):
        r = self.client.post(self.request_url, {"phone": "+996555123456", "consent": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        post.assert_not_called()
        r = self.client.post(self.verify_url, {"phone": "+996555123456", "code": "0000"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)


@override_settings(SMS_PROVIDER="chatflow", CHATFLOW_API_TOKEN="test-token", CHATFLOW_INSTANCE_ID="test-instance")
class ChatflowTests(SimpleTestCase):
    @patch("apps.accounts.services.requests.get")
    def test_sends_to_whatsapp_and_checks_gateway_response(self, get):
        get.return_value = Mock(ok=True, **{"json.return_value": {"success": True}})
        self.assertTrue(SmsProvider.send("+996555000001", "Кирпичи: код 123456"))
        self.assertEqual(get.call_args.kwargs["params"]["jid"], "996555000001@c.us")
        self.assertFalse(get.call_args.kwargs["allow_redirects"])
        get.return_value.json.return_value = {"success": False}
        with self.assertRaises(ApiError):
            SmsProvider.send("+996555000001", "Кирпичи: код 123456")
