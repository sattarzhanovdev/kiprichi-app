from rest_framework.test import APITestCase

from apps.accounts.models import Account
from apps.billing.models import Order
from apps.billing.services import FakeProvider

from .services import get_balance


class BricksTopupTests(APITestCase):
    def setUp(self):
        self.user = Account.objects.create(phone="+996500000301")
        self.client.force_authenticate(self.user)

    def _pay(self, order_id):
        order = Order.objects.get(pk=order_id)
        payload = {"event": "payment.succeeded", "payment_id": order.provider_payment_id}
        return self.client.post("/api/v1/billing/webhooks/fake/", payload, format="json",
                                HTTP_X_SIGNATURE=FakeProvider.sign(payload))

    def test_one_som_is_one_brick_after_payment(self):
        r = self.client.post("/api/v1/rewards/topup/", {"amount": 12000}, format="json", HTTP_IDEMPOTENCY_KEY="t1")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["bricks"], 12000)
        self.assertEqual(get_balance(self.user), 0)  # до оплаты ничего не начислено
        self.assertEqual(self._pay(r.data["order_id"]).status_code, 200)
        self.assertEqual(get_balance(self.user), 12000)
        self._pay(r.data["order_id"])  # повторный webhook не начисляет второй раз
        self.assertEqual(get_balance(self.user), 12000)

    def test_amount_limits(self):
        r = self.client.post("/api/v1/rewards/topup/", {"amount": 50}, format="json", HTTP_IDEMPOTENCY_KEY="t2")
        self.assertEqual(r.status_code, 400)
