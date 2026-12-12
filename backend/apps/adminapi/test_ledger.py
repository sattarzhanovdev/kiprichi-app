from rest_framework.test import APITestCase

from apps.accounts.models import Account
from apps.core.models import Notification
from apps.rewards.services import get_balance


class GiveBricksTests(APITestCase):
    def setUp(self):
        self.admin = Account.objects.create_superuser("+996555000001", "test-admin-password")
        self.user = Account.objects.create(phone="+996555000002")

    def give(self, amount, key, reason="Подарок"):
        return self.client.post("/admin-api/ledger/", {"account_id": str(self.user.id), "amount": amount, "reason": reason},
                                format="json", headers={"Idempotency-Key": key})

    def test_give_take_and_repeat(self):
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.give(100, "k1").data["balance"], 100)
        self.assertEqual(self.give(100, "k1").data["balance"], 100)  # повтор клика не начисляет дважды
        self.assertEqual(self.give(-30, "k2").data["balance"], 70)
        self.assertEqual(self.give(-500, "k3").status_code, 422)
        self.assertEqual(self.give(10, "k4", reason="").status_code, 400)
        self.assertEqual(get_balance(self.user), 70)
        titles = list(Notification.objects.filter(account=self.user).order_by("created_at").values_list("title", flat=True))
        self.assertEqual(titles, ["+100 кирпичей", "-30 кирпичей"])  # повтор клика — без второго уведомления

    def test_regular_user_cannot_give(self):
        self.client.force_authenticate(self.user)
        self.assertEqual(self.give(100, "k5").status_code, 403)
        self.assertEqual(get_balance(self.user), 0)
