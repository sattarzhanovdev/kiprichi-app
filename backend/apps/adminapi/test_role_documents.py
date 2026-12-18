import tempfile

from django.core.files.base import ContentFile
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import Account, RoleDocument, RoleProfile
from apps.core.models import AuditEvent


@override_settings(MEDIA_ROOT=tempfile.mkdtemp())
class RoleDocumentTests(APITestCase):
    def setUp(self):
        self.user = Account.objects.create(phone="+996500000501")
        self.rp = RoleProfile.objects.create(account=self.user, type="REALTOR", status="PENDING")

    def doc(self, name):
        d = RoleDocument(role_profile=self.rp, kind="passport", name=name)
        d.file.save(name, ContentFile(b"body"), save=True)
        return d, f"/admin-api/role-applications/{self.rp.id}/documents/{d.id}/"

    def staff(self, phone, role):
        return Account.objects.create(phone=phone, is_staff=True, staff_role=role)

    def test_only_role_reviewers_can_open_and_it_is_audited(self):
        d, url = self.doc("pass.jpg")
        self.assertIn(self.client.get(url).status_code, (401, 403))
        for a in (self.user, self.staff("+996500000502", "CONTENT")):
            self.client.force_authenticate(a)
            self.assertEqual(self.client.get(url).status_code, 403)
        self.client.force_authenticate(self.staff("+996500000503", "SUPERADMIN"))
        r = self.client.get(url)
        self.assertEqual((r.status_code, b"".join(r.streaming_content)), (200, b"body"))
        self.assertEqual((r["Content-Type"], r["Cache-Control"]), ("image/jpeg", "private, no-store"))
        self.assertEqual(AuditEvent.objects.filter(action="pd.view_document").count(), 1)
        other = RoleProfile.objects.create(account=self.user, type="AGENCY")
        self.assertEqual(self.client.get(url.replace(str(self.rp.id), str(other.id))).status_code, 404)
        d.file.storage.delete(d.file.name)
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_html_is_never_rendered_inline(self):
        _, url = self.doc("x.html")
        self.client.force_authenticate(self.staff("+996500000504", "SUPERADMIN"))
        r = self.client.get(url)
        self.assertEqual(r["Content-Type"], "application/octet-stream")
        self.assertTrue(r["Content-Disposition"].startswith("attachment"))
