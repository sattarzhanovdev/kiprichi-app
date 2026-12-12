from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.accounts.models import Account, Workspace
from apps.listings.models import Listing, Property

from .geocoder import reverse, search
from .models import City


@override_settings(GEOCODER="nominatim")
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


def _ya_geo(street, house, lng=74.57, lat=42.87, kind="house"):
    comps = [{"kind": "country", "name": "Киргизия"}, {"kind": "locality", "name": "Бишкек"},
             {"kind": "district", "name": "Первомайский район"}, {"kind": "street", "name": street}]
    if house:
        comps.append({"kind": "house", "name": house})
    return {"GeoObject": {"name": f"{street}, {house}", "Point": {"pos": f"{lng} {lat}"},
            "metaDataProperty": {"GeocoderMetaData": {"kind": kind, "text": f"Киргизия, Бишкек, {street}, {house}",
                                                      "Address": {"Components": comps}}}}}


@override_settings(GEOCODER="yandex", YANDEX_GEOCODER_API_KEY="geo-key", YANDEX_SUGGEST_API_KEY="suggest-key")
class YandexGeocoderTests(TestCase):
    def setUp(self):
        cache.clear()
        self.city = City.objects.create(name_ru="Бишкек", slug="bishkek", lat=42.87, lng=74.57)

    @patch("apps.core.geocoder._yandex_geocode")
    def test_search_uses_yandex_and_marks_exact_house(self, geo):
        geo.return_value = [_ya_geo("улица Токтогула", "12"), _ya_geo("улица Токтогула", "12/1", lat=42.871)]
        results = search("Токтогула 12/1", self.city)
        self.assertEqual(results[0]["address"], "ул. Токтогула, 12/1")
        self.assertTrue(results[0]["matches_house"])
        self.assertEqual(results[0]["source"], "yandex")
        self.assertEqual(geo.call_args.kwargs["geocode"], "Бишкек, Токтогула 12/1")
        self.assertIn("bbox", geo.call_args.kwargs)

    @patch("apps.core.geocoder._nominatim")
    @patch("apps.core.geocoder._yandex_geocode", side_effect=RuntimeError("down"))
    def test_search_falls_back_to_nominatim_when_yandex_fails(self, _geo, osm):
        osm.return_value = [GeocoderTests.result("12")]
        self.assertEqual(search("Токтогула 12", self.city)[0]["address"], "ул. Токтогула, 12")

    @patch("apps.core.geocoder._yandex_geocode")
    def test_reverse_keeps_pin(self, geo):
        geo.return_value = [_ya_geo("проспект Чуй", "100", lat=42.87001)]
        result = reverse(42.87, 74.57, self.city)
        self.assertEqual(result["address"], "пр. Чуй, 100")
        self.assertEqual((result["lat"], result["lng"]), (42.87, 74.57))

    @patch("apps.core.address_directory.suggestions", return_value=[])
    @patch("apps.core.geocoder._yandex_geocode")
    @patch("apps.core.geocoder.requests.get")
    def test_autocomplete_puts_yandex_suggestions_first(self, http, geo, _directory):
        http.return_value.json.return_value = {"results": [{"title": {"text": "улица Токтогула, 125"}, "uri": "ymapsbm1://geo?x"}]}
        geo.return_value = [_ya_geo("улица Токтогула", "125")]
        response = APIClient().get("/api/v1/geo/address-suggestions/", {"q": "Токтогула 125", "city": self.city.id})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["address"], "ул. Токтогула, 125")
        self.assertTrue(response.data[0]["matches_house"])
        self.assertEqual(geo.call_args.kwargs["uri"], "ymapsbm1://geo?x")

    @patch("apps.core.geocoder._yandex_geocode")
    def test_search_drops_other_towns(self, geo):
        geo.return_value = [_ya_geo("улица Токтогула", "125"), _ya_geo("улица Токтогула", "125", lng=73.85, lat=42.81)]
        results = search("Токтогула 125", self.city)
        self.assertEqual(len(results), 1)

    @patch("apps.core.geocoder._yandex_geocode")
    def test_search_drops_nearby_villages(self, geo):
        village = _ya_geo("улица Токтогула", "125", lat=42.88)
        village["GeoObject"]["metaDataProperty"]["GeocoderMetaData"]["Address"]["Components"][1]["name"] = "село Кожомкул"
        geo.return_value = [_ya_geo("улица Токтогула", "125"), village]
        self.assertEqual([r["locality"] for r in search("Токтогула 125", self.city)], ["Бишкек"])


class MapPinTests(TestCase):
    def test_renders_png_and_rejects_unknown_style(self):
        ok = APIClient().get("/api/v1/geo/map-pin.png", {"style": "active", "label": "85 тыс $"})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok["Content-Type"], "image/png")
        self.assertTrue(ok.content.startswith(b"\x89PNG"))
        self.assertEqual(APIClient().get("/api/v1/geo/map-pin.png", {"style": "x"}).status_code, 400)
