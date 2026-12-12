from decimal import Decimal

from rest_framework.test import APITestCase

from apps.accounts.models import Account, Workspace

from .models import Listing, PriceHistory, Property


class HomeDealsTests(APITestCase):
    def _listing(self, seller, title, price):
        workspace = Workspace.objects.create(kind="PERSONAL", account=seller)
        prop = Property.objects.create(workspace=workspace, created_by=seller)
        return Listing.objects.create(property=prop, author=seller, status="PUBLISHED", title=title, price=price)

    def test_deals_block_sorted_by_discount(self):
        a = Account.objects.create(phone="+996500000201")
        b = Account.objects.create(phone="+996500000202")
        small = self._listing(a, "Малая скидка", Decimal(95000))
        big = self._listing(b, "Большая скидка", Decimal(80000))
        PriceHistory.objects.create(listing=small, old_price=Decimal(100000), new_price=Decimal(95000))
        PriceHistory.objects.create(listing=big, old_price=Decimal(100000), new_price=Decimal(80000))

        blocks = self.client.get("/api/v1/catalog/home/").data["blocks"]
        deals = next(b for b in blocks if b["type"] == "deals")
        self.assertEqual([i["title"] for i in deals["items"]], ["Большая скидка", "Малая скидка"])
        self.assertEqual(deals["items"][0]["discount_pct"], 20)
        self.assertEqual(Decimal(deals["items"][0]["old_price"]), Decimal(100000))

    def test_no_deals_block_without_price_drops(self):
        blocks = self.client.get("/api/v1/catalog/home/").data["blocks"]
        self.assertFalse(any(b["type"] == "deals" for b in blocks))
