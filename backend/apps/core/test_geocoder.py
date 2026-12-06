from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import Account, Workspace
from apps.listings.models import Listing, Property

from .geocoder import reverse, search
from .models import City


class GeocoderTests(TestCase):
    def setUp(self):
        cache.clear()
        self.city = City.objects.create(name_ru="Бишкек", slug="bishkek", lat=42.87, lng=74.57)

    @staticmethod
    def result(number, lat=42.87):
        return {
            "lat": str(lat), "lon": "74.57", "display_name": "улица Токтогула, Бишкек",
            "address": {"road": "улица Токтогула", "house_number": number, "city": "Бишкек"},
        }

    @patch("apps.core.geocoder._nominatim")
    def test_search_prefers_exact_house_and_bounds_results_to_selected_city(self, request):
        request.return_value = [self.result("12"), self.result("12/1")]
        results = search("Токтогула 12/1", self.city)
        self.assertEqual(results[0]["address"], "ул. Токтогула, 12/1")
        self.assertTrue(results[0]["matches_house"])
        self.assertFalse(results[1]["matches_house"])
        self.assertEqual(request.call_args.args[1]["bounded"], 1)

    @patch("apps.core.geocoder._nominatim")
    def test_reverse_keeps_pin_and_ignores_distant_address(self, request):
        request.return_value = self.result("12", lat=42.872)
        result = reverse(42.87, 74.57, self.city)
        self.assertEqual((result["lat"], result["lng"]), (42.87, 74.57))
        self.assertEqual(result["address"], "")
        self.assertFalse(result["has_house"])


    @patch("apps.core.address_directory.suggestions", return_value=[])
    def test_autocomplete_only_returns_public_exact_addresses(self, _directory):
        user = Account.objects.create(phone="+996500000111")
        workspace = Workspace.objects.create(kind="PERSONAL", account=user)
        for house, status, hidden in [("12/1", "PUBLISHED", False), ("12/2", "PUBLISHED", True), ("12/3", "DRAFT", False)]:
            prop = Property.objects.create(workspace=workspace, created_by=user, hide_exact_address=hidden)
            Listing.objects.create(property=prop, author=user, city=self.city, status=status,
                                   lat=42.87, lng=74.57, snapshot={"address": f"ул. Токтогула, {house}"})
        response = APIClient().get("/api/v1/geo/address-suggestions/", {"q": "токт 12", "city": self.city.id})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([value["address"] for value in response.data], ["ул. Токтогула, 12/1"])
