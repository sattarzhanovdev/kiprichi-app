from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import Account, Membership, Organization, RoleProfile
from apps.billing.models import Order


class UserDetailTests(APITestCase):
    def setUp(self):
        self.admin = Account.objects.create(phone="+996500000401", is_staff=True, staff_role="SUPERADMIN")
        self.user = Account.objects.create(phone="+996500000402", name="Айгуль Тестова")
        self.client.force_authenticate(self.admin)

    def order(self, key, status, minutes):
        return Order.objects.create(account=self.user, title="Пополнение", amount=100, status=status, idempotency_key=key,
                                    expires_at=timezone.now() + timedelta(minutes=minutes))

    def test_card_has_named_roles_totals_and_real_order_state(self):
        RoleProfile.objects.create(account=self.user, type="REALTOR", status="APPROVED")
        org = Organization.objects.create(type="AGENCY", name="Тест")
        Membership.objects.create(account=self.user, organization=org, org_role="OWNER")
        self.order("a", "PAID", -5), self.order("b", "PENDING", 20), self.order("c", "PENDING", -20)
        d = self.client.get(f"/admin-api/users/{self.user.id}/").data
        self.assertEqual(d["roles"][0]["name"], "Риелтор")
        self.assertEqual(d["memberships"][0]["id"], org.id)
        self.assertEqual([o["status"] for o in d["orders"]], ["EXPIRED", "PENDING", "PAID"])
        self.assertEqual((d["stats"]["orders"], d["stats"]["paid"]), (3, 100))
        self.assertEqual(d["listings"], [])
        self.assertEqual(self.client.get(f"/admin-api/organizations/{org.id}/").data["members"][0]["photo"], None)
