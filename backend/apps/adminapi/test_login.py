from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import Account


@override_settings(ADMIN_TEST_OTP_CODE="382470")
class AdminLoginTests(APITestCase):
    def test_test_code_requires_staff_password_and_cannot_be_reused(self):
        phone = "+996555000001"
        password = "test-admin-password"
        Account.objects.create_superuser(phone, password)
        login = "/admin-api/auth/login/"
        verify = "/admin-api/auth/verify/"
        payload = {"phone": phone, "code": "382470"}

        self.assertEqual(self.client.post(verify, payload, format="json").status_code, 400)
        response = self.client.post(login, {"phone": phone, "password": password}, format="json", secure=True)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.cookies["admin_login"]["secure"])
        self.assertEqual(APIClient().post(verify, payload, format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/v1/auth/otp/verify/", payload, format="json").status_code, 400)
        self.assertEqual(self.client.post(verify, payload | {"code": "0000"}, format="json").status_code, 400)
        response = self.client.post(verify, payload, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("access", response.data)
        self.assertEqual(self.client.post(verify, payload, format="json").status_code, 400)
