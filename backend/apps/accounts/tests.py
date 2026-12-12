from unittest.mock import patch

from django.test import override_settings
from rest_framework.test import APITestCase


@override_settings(SMS_PROVIDER="chatflow", DEBUG=False, OTP_FIXED_FOR_ALL=True, OTP_FAKE_CODE="0000")
class FixedOtpForAllTests(APITestCase):
    def test_any_phone_logs_in_with_0000_without_sms(self):
        with patch("apps.accounts.services.SmsProvider.send") as send, \
                patch("apps.accounts.services.SmsProvider.send_otp") as send_otp:
            r = self.client.post("/api/v1/auth/otp/request/", {"phone": "+996700987654", "consent": True}, format="json")
            self.assertEqual(r.status_code, 200, r.data)
            send.assert_not_called()
            send_otp.assert_not_called()
        r = self.client.post("/api/v1/auth/otp/verify/", {"phone": "+996700987654", "code": "0000", "consent": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("access", r.data)
