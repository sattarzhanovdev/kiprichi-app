from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import Account


class MapsConfigTests(APITestCase):
    @override_settings(YANDEX_MAPS_API_KEY="maps-key")
    def test_only_staff_gets_yandex_maps_key(self):
        url = "/admin-api/maps/config/"
        user = Account.objects.create(phone="+996555000071")
        staff = Account.objects.create(phone="+996555000072", is_staff=True, staff_role="SUPPORT")

        self.assertIn(self.client.get(url).status_code, (401, 403))
        self.client.force_authenticate(user)
        self.assertEqual(self.client.get(url).status_code, 403)
        self.client.force_authenticate(staff)
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"yandex_key": "maps-key"})
