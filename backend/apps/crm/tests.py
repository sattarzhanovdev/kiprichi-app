from rest_framework.test import APITestCase

from apps.accounts.models import Account, RoleProfile
from apps.crm.models import Contact, Lead, Task


class LeadDeleteTests(APITestCase):
    def setUp(self):
        self.acc = Account.objects.create(phone="+996700000011", name="Риелтор")
        RoleProfile.objects.create(account=self.acc, type="REALTOR", status="APPROVED", full_name="Риелтор")
        self.ws = self.acc.personal_workspace
        self.contact = Contact.objects.create(workspace=self.ws, name="Клиент", phone="+996555000011", responsible=self.acc)
        self.lead = Lead.objects.create(workspace=self.ws, contact=self.contact, source="MANUAL", responsible=self.acc)
        self.task = Task.objects.create(workspace=self.ws, title="Позвонить", lead=self.lead)

    def test_delete_keeps_contact_and_task(self):
        self.client.force_authenticate(self.acc)
        r = self.client.delete(f"/api/v1/crm/leads/{self.lead.id}/", HTTP_X_WORKSPACE_ID=str(self.ws.id))
        self.assertEqual(r.status_code, 204)
        self.assertFalse(Lead.objects.filter(pk=self.lead.pk).exists())
        self.assertTrue(Contact.objects.filter(pk=self.contact.pk).exists())
        self.task.refresh_from_db()
        self.assertIsNone(self.task.lead_id)

    def test_other_user_cannot_delete(self):
        other = Account.objects.create(phone="+996700000012", name="Чужой")
        RoleProfile.objects.create(account=other, type="REALTOR", status="APPROVED", full_name="Чужой")
        self.client.force_authenticate(other)
        r = self.client.delete(f"/api/v1/crm/leads/{self.lead.id}/", HTTP_X_WORKSPACE_ID=str(other.personal_workspace.id))
        self.assertEqual(r.status_code, 404)
        self.assertTrue(Lead.objects.filter(pk=self.lead.pk).exists())
