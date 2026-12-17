from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import Account, RoleProfile, Workspace
from apps.core.models import Dictionary, Notification
from apps.crm.models import Lead, RealtorRequest

from .models import Comment, Listing, Media, Property, Reel


class CommentTests(APITestCase):
    def setUp(self):
        self.seller = Account.objects.create(phone="+996500000201", name="Автор")
        self.buyer = Account.objects.create(phone="+996500000202", name="Покупатель")
        self.other = Account.objects.create(phone="+996500000203", name="Другой")
        workspace = Workspace.objects.create(kind="PERSONAL", account=self.seller)
        prop = Property.objects.create(workspace=workspace, created_by=self.seller)
        self.listing = Listing.objects.create(property=prop, author=self.seller, status="PUBLISHED", title="Квартира",
                                              channels=["call", "whatsapp"])
        media = Media.objects.create(property=prop, uploaded_by=self.seller)
        self.reel = Reel.objects.create(author=self.seller, media=media, status="PUBLISHED")
        self.reel_url = f"/api/v1/reels/{self.reel.id}/comments/"
        self.listing_url = f"/api/v1/catalog/listings/{self.listing.id}/comments/"

    def test_guest_reads_but_cannot_write(self):
        for url in (self.reel_url, self.listing_url):
            self.assertEqual(self.client.get(url).data["count"], 0)
            self.assertEqual(self.client.post(url, {"text": "Привет"}).status_code, 401)

    def test_comment_on_reel_and_listing(self):
        self.client.force_authenticate(self.buyer)
        for url, link in ((self.reel_url, f"/reels?start={self.reel.id}"), (self.listing_url, f"/listing/{self.listing.id}")):
            r = self.client.post(url, {"text": "  Торг есть?  "})
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(r.data["text"], "Торг есть?")
            data = self.client.get(url).data
            self.assertEqual(data["count"], 1)
            self.assertTrue(data["results"][0]["is_own"])
            self.assertNotIn(self.buyer.phone, str(data))
            self.assertTrue(Notification.objects.filter(account=self.seller, type="comment_new", deep_link=link).exists())
        self.assertEqual(self.client.get("/api/v1/reels/feed/").data["results"][0]["comments_count"], 1)
        self.assertEqual(self.client.get(f"/api/v1/catalog/listings/{self.listing.id}/").data["comments_count"], 1)

    def test_validation_and_rate_limit(self):
        self.client.force_authenticate(self.buyer)
        self.assertEqual(self.client.post(self.reel_url, {"text": "   "}).status_code, 400)
        self.assertEqual(self.client.post(self.reel_url, {"text": "а" * 501}).status_code, 400)
        for _ in range(5):
            self.assertEqual(self.client.post(self.reel_url, {"text": "ок"}).status_code, 201)
        self.assertEqual(self.client.post(self.reel_url, {"text": "ок"}).status_code, 429)

    def test_unpublished_target_has_no_comments(self):
        Reel.objects.filter(pk=self.reel.pk).update(status="HIDDEN")
        self.assertEqual(self.client.get(self.reel_url).status_code, 404)

    def test_only_comment_or_content_author_can_delete(self):
        mine = Comment.objects.create(author=self.buyer, reel=self.reel, text="1")
        second = Comment.objects.create(author=self.buyer, listing=self.listing, text="2")
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.delete(f"/api/v1/comments/{mine.id}/").status_code, 404)
        self.client.force_authenticate(self.buyer)
        self.assertEqual(self.client.delete(f"/api/v1/comments/{mine.id}/").status_code, 204)
        self.client.force_authenticate(self.seller)
        self.assertEqual(self.client.delete(f"/api/v1/comments/{second.id}/").status_code, 204)

    def test_complaint_hides_and_restores_comment(self):
        Dictionary.objects.create(kind="complaint_reason", code="spam", names={"ru": "Спам"})
        comment = Comment.objects.create(author=self.buyer, reel=self.reel, text="Реклама")
        self.client.force_authenticate(self.other)
        r = self.client.post("/api/v1/complaints/", {"target_type": "comment", "target_id": str(comment.id), "reason": "spam"})
        self.assertEqual(r.status_code, 201, r.data)
        staff = Account.objects.create(phone="+996500000204", is_staff=True, staff_role="SUPERADMIN")
        self.client.force_authenticate(staff)
        listed = self.client.get("/admin-api/complaints/").data["results"][0]
        self.assertEqual(listed["target"]["type"], "comment")
        self.assertEqual(self.client.post(f"/admin-api/complaints/{r.data['id']}/confirm/").status_code, 200)
        self.assertEqual(self.client.get(self.reel_url).data["count"], 0)
        self.client.post(f"/admin-api/complaints/{r.data['id']}/restore/")
        self.assertEqual(self.client.get(self.reel_url).data["count"], 1)

    def test_whatsapp_access_setting(self):
        url = f"/api/v1/catalog/listings/{self.listing.id}/"
        self.assertIn("whatsapp", self.client.get(url).data["channels"])
        self.client.force_authenticate(self.seller)
        r = self.client.patch("/api/v1/me/settings/", {"whatsapp_access": False}, format="json")
        self.assertFalse(r.data["whatsapp_access"])
        self.client.force_authenticate(self.buyer)
        self.assertNotIn("whatsapp", self.client.get(url).data["channels"])
        events = url + "contact-events/"
        self.assertEqual(self.client.post(events, {"kind": "whatsapp_click"}).status_code, 422)
        self.assertIsNone(self.client.post(events, {"kind": "call_click"}).data["whatsapp_url"])

    def test_requirements_text_reaches_realtor(self):
        pro = RoleProfile.objects.create(account=self.seller, status="APPROVED", type="REALTOR")
        req = RealtorRequest.objects.create(client=self.buyer, goal="BUY", comment="Дом с садом, тихая улица")
        self.client.force_authenticate(self.buyer)
        r = self.client.post(f"/api/v1/realtor-requests/{req.pk}/choose/", {"pro_id": str(pro.id)}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Lead.objects.get().comment, "Дом с садом, тихая улица")


@override_settings(SMS_PROVIDER="fake", OTP_FIXED_FOR_ALL=True, OTP_FAKE_CODE="0000")
class PhoneChangeTests(APITestCase):
    def test_change_phone(self):
        user = Account.objects.create(phone="+996500000211", name="А")
        Account.objects.create(phone="+996500000212", name="Б")
        req, confirm = "/api/v1/me/phone/request/", "/api/v1/me/phone/confirm/"
        self.assertEqual(self.client.post(req, {"phone": "+996500000213"}).status_code, 401)
        self.client.force_authenticate(user)
        self.assertEqual(self.client.post(req, {"phone": "+996500000212"}).status_code, 409)
        self.assertEqual(self.client.post(req, {"phone": "+996500000211"}).status_code, 400)
        self.assertEqual(self.client.post(req, {"phone": "+996500000213"}).status_code, 200)
        self.assertEqual(self.client.post(confirm, {"phone": "+996500000213", "code": "9999"}).status_code, 400)
        self.assertEqual(self.client.post(confirm, {"phone": "+996500000213", "code": "0000"}).status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.phone, "+996500000213")
