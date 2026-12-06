from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import Account, Membership, Organization, RoleProfile, Workspace
from apps.crm.models import Contact, Lead

from . import services
from .models import ConsentRequest, OfferItem, PurchaseItem, WalletEntry


def realtor(phone, name):
    acc = Account.objects.create(phone=phone, name=name)
    RoleProfile.objects.create(account=acc, type="REALTOR", status="APPROVED", full_name=name)
    return acc, acc.personal_workspace


@override_settings(SMS_PROVIDER="fake")
class ExchangeTests(APITestCase):
    def setUp(self):
        self.seller, self.seller_ws = realtor("+996700000001", "Продавец")
        self.buyer, self.buyer_ws = realtor("+996700000002", "Покупатель")
        self.with_consent = Contact.objects.create(
            workspace=self.seller_ws, name="Асель", phone="+996555000001", responsible=self.seller,
            request={"deal": "SALE", "rooms": "2", "budget_max": 80000}, transfer_consent_at=timezone.now())
        self.without = Contact.objects.create(workspace=self.seller_ws, name="Бакыт", phone="+996555000002",
                                              responsible=self.seller, request={"deal": "RENT", "rooms": "1"})

    def as_(self, user, ws):
        self.client.force_authenticate(user)
        self.ws = ws

    def call(self, method, url, data=None, key=None):
        headers = {"HTTP_X_WORKSPACE_ID": str(self.ws.id)}
        if key:
            headers["HTTP_IDEMPOTENCY_KEY"] = key
        return getattr(self.client, method)(url, data or {}, format="json", **headers)

    def offer(self, price=500):
        self.as_(self.seller, self.seller_ws)
        r = self.call("post", "/api/v1/exchange/offers/", {
            "title": "Покупатели квартир", "price_per_contact": price,
            "contact_ids": [str(self.with_consent.id), str(self.without.id)]})
        self.assertEqual(r.status_code, 201, r.data)
        return r.data["id"]

    def test_market_hides_names_and_phones(self):
        offer_id = self.offer()
        self.as_(self.buyer, self.buyer_ws)
        r = self.call("get", f"/api/v1/exchange/offers/{offer_id}/")
        self.assertEqual(r.status_code, 200)
        body = str(r.data)
        self.assertNotIn("+996555000001", body)
        self.assertNotIn("Асель", body)
        self.assertEqual(r.data["available"], 2)
        self.assertEqual(r.data["consented"], 1)
        self.assertIn("2", [i["summary"]["rooms"] for i in r.data["items"]])

    def test_buy_needs_balance(self):
        offer_id = self.offer()
        self.as_(self.buyer, self.buyer_ws)
        r = self.call("post", f"/api/v1/exchange/offers/{offer_id}/buy/", key="k1")
        self.assertEqual(r.status_code, 402)
        self.assertFalse(OfferItem.objects.filter(status="SOLD").exists())

    def test_consented_delivered_and_unconsented_waits_for_client(self):
        offer_id = self.offer(price=500)
        services.post_entry(self.buyer_ws, 2000, "ADJUST", "test", "seed")
        self.as_(self.buyer, self.buyer_ws)
        r = self.call("post", f"/api/v1/exchange/offers/{offer_id}/buy/", key="k2")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["awaiting_consent"], 1)
        # повтор с тем же ключом не списывает деньги второй раз
        self.assertEqual(self.call("post", f"/api/v1/exchange/offers/{offer_id}/buy/", key="k2").status_code, 201)
        self.assertEqual(services.wallet_of(self.buyer_ws).balance, Decimal("1000"))
        # контакт с согласием уже у покупателя, продавцу пришло 500 − 10 %
        self.assertTrue(Contact.objects.filter(workspace=self.buyer_ws, phone="+996555000001").exists())
        self.assertEqual(Lead.objects.filter(workspace=self.buyer_ws, source="EXCHANGE").count(), 1)
        self.assertEqual(services.wallet_of(self.seller_ws).balance, Decimal("450"))
        self.assertFalse(Contact.objects.filter(workspace=self.buyer_ws, phone="+996555000002").exists())

        req = ConsentRequest.objects.get(contact=self.without)
        page = self.client.get(f"/api/v1/consent/{req.token}/")
        self.assertContains(page, "Покупатель")
        self.client.post(f"/api/v1/consent/{req.token}/", {"answer": "yes"})
        self.assertTrue(Contact.objects.filter(workspace=self.buyer_ws, phone="+996555000002").exists())
        self.assertEqual(services.wallet_of(self.seller_ws).balance, Decimal("900"))

    def test_decline_and_expiry_refund_buyer(self):
        offer_id = self.offer(price=300)
        services.post_entry(self.buyer_ws, 1000, "ADJUST", "test", "seed")
        self.as_(self.buyer, self.buyer_ws)
        self.call("post", f"/api/v1/exchange/offers/{offer_id}/buy/", key="k3")
        req = ConsentRequest.objects.get(contact=self.without)
        self.client.post(f"/api/v1/consent/{req.token}/", {"answer": "no"})
        self.assertEqual(PurchaseItem.objects.get(consent_request=req).status, "DECLINED")
        self.assertEqual(services.wallet_of(self.buyer_ws).balance, Decimal("700"))
        self.assertFalse(Contact.objects.filter(workspace=self.buyer_ws, phone="+996555000002").exists())
        self.assertTrue(WalletEntry.objects.filter(kind="REFUND").exists())

    def test_expired_consent_refunds(self):
        offer_id = self.offer(price=300)
        services.post_entry(self.buyer_ws, 1000, "ADJUST", "test", "seed")
        self.as_(self.buyer, self.buyer_ws)
        self.call("post", f"/api/v1/exchange/offers/{offer_id}/buy/", key="k4")
        ConsentRequest.objects.update(expires_at=timezone.now() - timedelta(minutes=1))
        self.call("get", "/api/v1/exchange/purchases/")
        self.assertEqual(PurchaseItem.objects.get(item__contact=self.without).status, "EXPIRED")
        self.assertEqual(services.wallet_of(self.buyer_ws).balance, Decimal("700"))

    def test_free_direct_transfer_only_for_recipient(self):
        self.as_(self.seller, self.seller_ws)
        r = self.call("post", "/api/v1/exchange/offers/", {
            "title": "Коллеге", "kind": "DIRECT", "recipient_phone": "+996700000002", "price_per_contact": 0,
            "contact_ids": [str(self.with_consent.id)]})
        self.assertEqual(r.status_code, 201, r.data)
        other, other_ws = realtor("+996700000003", "Чужой")
        self.as_(other, other_ws)
        self.assertEqual(self.call("get", f"/api/v1/exchange/offers/{r.data['id']}/").status_code, 404)
        self.as_(self.buyer, self.buyer_ws)
        self.assertEqual(len(self.call("get", "/api/v1/exchange/offers/?scope=incoming").data["results"]), 1)
        self.assertEqual(self.call("post", f"/api/v1/exchange/offers/{r.data['id']}/buy/", key="k5").status_code, 201)
        self.assertTrue(Contact.objects.filter(workspace=self.buyer_ws, phone="+996555000001").exists())

    def test_market_offer_requires_price(self):
        self.as_(self.seller, self.seller_ws)
        r = self.call("post", "/api/v1/exchange/offers/", {"title": "x", "price_per_contact": 0,
                                                           "contact_ids": [str(self.with_consent.id)]})
        self.assertEqual(r.status_code, 400)
        bare = Contact.objects.create(workspace=self.seller_ws, name="Пусто", phone="+996555000003")
        r = self.call("post", "/api/v1/exchange/offers/", {"title": "x", "price_per_contact": 100,
                                                           "contact_ids": [str(bare.id)]})
        self.assertEqual(r.data["error"]["code"], "request_required")

    def test_reassign_inside_organization(self):
        org = Organization.objects.create(name="АН", type="AGENCY")
        ws = Workspace.objects.create(kind="ORGANIZATION", organization=org, name="АН")
        Membership.objects.create(account=self.seller, organization=org, org_role="OWNER")
        colleague = Account.objects.create(phone="+996700000009", name="Коллега")
        Membership.objects.create(account=colleague, organization=org, org_role="REALTOR")
        contact = Contact.objects.create(workspace=ws, name="К", phone="+996555000009", responsible=self.seller)
        self.as_(self.seller, ws)
        r = self.call("post", f"/api/v1/crm/contacts/{contact.id}/reassign/", {"account_id": str(colleague.id)})
        self.assertEqual(r.status_code, 200, r.data)
        contact.refresh_from_db()
        self.assertEqual(contact.responsible, colleague)

    @patch("apps.accounts.services.SmsProvider.send", return_value=True)
    def test_request_general_consent(self, send):
        self.as_(self.seller, self.seller_ws)
        r = self.call("post", f"/api/v1/crm/contacts/{self.without.id}/transfer-consent/")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("/api/v1/consent/", send.call_args.args[1])
        req = ConsentRequest.objects.get(contact=self.without)
        self.client.post(f"/api/v1/consent/{req.token}/", {"answer": "yes"})
        self.without.refresh_from_db()
        self.assertIsNotNone(self.without.transfer_consent_at)


class AnonymousAccessTests(APITestCase):
    def test_b2b_endpoints_require_login(self):
        for url in ("/api/v1/exchange/offers/", "/api/v1/crm/contacts/", "/api/v1/exchange/wallet/"):
            self.assertEqual(self.client.get(url).status_code, 401, url)
