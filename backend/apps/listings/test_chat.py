from io import BytesIO
from urllib.parse import quote
from tempfile import TemporaryDirectory
from uuid import uuid4

from django.core.files.uploadedfile import SimpleUploadedFile
from reportlab.pdfgen.canvas import Canvas
from rest_framework.test import APITestCase

from apps.accounts.models import Account, Membership, Organization, RoleProfile, Workspace
from apps.crm.models import Lead, RealtorRequest

from .models import Listing, Property


class ListingChatTests(APITestCase):
    def setUp(self):
        self.seller = Account.objects.create(phone="+996500000001", name="Автор")
        self.buyer = Account.objects.create(phone="+996500000002", name="Покупатель")
        self.other = Account.objects.create(phone="+996500000003", name="Другой")
        self.organization = Organization.objects.create(name="Команда")
        self.workspace = Workspace.objects.create(kind="ORGANIZATION", organization=self.organization)
        prop = Property.objects.create(workspace=self.workspace, created_by=self.seller)
        pro = RoleProfile.objects.create(account=self.seller, status="APPROVED", type="REALTOR")
        self.listing = Listing.objects.create(property=prop, author=self.seller, author_pro=pro,
                                              status="PUBLISHED", title="Квартира")
        self.client.force_authenticate(self.buyer)
        self.start_path = f"/api/v1/catalog/listings/{self.listing.id}/chat/"
        self.path = f"/api/v1/chat/{self.client.post(self.start_path, {}, format='json').data['id']}/"

    def test_realtor_can_reply_to_request_in_chat(self):
        request = RealtorRequest.objects.create(client=self.buyer, goal="BUY")
        request_url = f"/api/v1/realtor-requests/{request.pk}/"
        payload = {"pro_id": str(self.listing.author_pro_id)}
        chosen = self.client.post(request_url + "choose/", payload, format="json")
        self.assertEqual(chosen.status_code, 200, chosen.data)
        chat_id = chosen.data["chosen"]["conversation_id"]
        repeated = self.client.post(request_url + "choose/", payload, format="json")
        self.assertEqual(repeated.data["chosen"]["conversation_id"], chat_id)
        self.assertEqual(Lead.objects.filter(source="REALTOR_REQUEST").count(), 1)
        chat_url = f"/api/v1/chat/{chat_id}/"
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(chat_url).status_code, 404)
        self.client.force_authenticate(self.seller)
        inbox = self.client.get("/api/v1/chat/").data
        self.assertEqual(inbox[0]["id"], chat_id)
        self.assertIsNone(inbox[0]["listing"])
        message = self.client.post(chat_url, {"text": "Здравствуйте!"}, format="json")
        self.assertEqual(message.status_code, 201, message.data)

        self.client.force_authenticate(self.buyer)
        self.assertEqual(self.client.get("/api/v1/chat/unread/").data["count"], 1)
        self.assertEqual(self.client.get(chat_url).data["results"][0]["text"], "Здравствуйте!")
        self.assertEqual(self.client.post(request_url + "cancel/", {}, format="json").status_code, 200)
        self.client.force_authenticate(self.seller)
        self.assertFalse(self.client.get(chat_url).data["conversation"]["can_send"])
        self.assertEqual(self.client.post(chat_url, {"text": "Ещё сообщение"}, format="json").status_code, 422)

    def test_messages_and_private_range_download(self):
        with TemporaryDirectory() as directory, self.settings(CHAT_MEDIA_ROOT=directory):
            upload = SimpleUploadedFile("voice.m4a", b"voice file", content_type="audio/mp4")
            sent = self.client.post(self.path, {"attachment": upload}, format="multipart")
            self.assertEqual(sent.status_code, 201, sent.data)
            self.assertEqual(sent.data["kind"], "audio")
            self.assertFalse(Lead.objects.exists())
            url = sent.data["attachment"]

            self.client.force_authenticate(self.other)
            self.assertEqual(self.client.get(url).status_code, 404)
            self.assertEqual(self.client.get(self.path).status_code, 404)

            self.client.force_authenticate(self.seller)
            received = self.client.get(self.path).data["results"][0]
            self.assertFalse(received["mine"])
            partial = self.client.get(url, HTTP_RANGE="bytes=0-4")
            self.assertEqual(partial.status_code, 206)
            self.assertEqual(partial.content, b"voice")
            self.assertEqual(partial["Cache-Control"], "private, no-store")
            reply = {"text": "Ответ", "client_id": str(uuid4())}
            first = self.client.post(self.path, reply, format="json")
            repeated = self.client.post(self.path, reply, format="json")
            self.assertEqual(first.status_code, 201)
            self.assertEqual(first.data["id"], repeated.data["id"])
            self.assertEqual(len(self.client.get(self.path).data["results"]), 2)

    def test_encoded_pdf_filename_and_private_page_preview(self):
        buffer = BytesIO()
        pdf = Canvas(buffer)
        for page in ("First", "Second"):
            pdf.drawString(40, 40, page)
            pdf.showPage()
        pdf.save()
        name = "Договор №1.pdf"
        with TemporaryDirectory() as directory, self.settings(CHAT_MEDIA_ROOT=directory):
            upload = SimpleUploadedFile(quote(name), buffer.getvalue(), content_type="application/pdf")
            sent = self.client.post(self.path, {"attachment": upload}, format="multipart")
            self.assertEqual(sent.status_code, 201, sent.data)
            self.assertEqual(sent.data["filename"], name)
            preview_url = sent.data["attachment"] + "preview/"
            self.client.force_authenticate(self.seller)
            response = self.client.get(preview_url + "2/")
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(response.data["page_count"], 2)
            self.assertTrue(response.data["image"].startswith("/9j/"))
            self.assertEqual(self.client.get(preview_url + "3/").status_code, 404)
            self.client.force_authenticate(self.other)
            self.assertEqual(self.client.get(preview_url + "1/").status_code, 404)

    def test_consent_links_conversation_to_lead_and_deal_source(self):
        self.assertEqual(self.client.post(self.path, {"text": "Вопрос"}, format="json").status_code, 201)
        self.assertFalse(Lead.objects.exists())
        payload = {"text": "Перезвоните", "consent": True}
        for _ in range(2):
            self.assertEqual(self.client.post(self.path, payload, format="json").status_code, 201)
        lead = Lead.objects.get()
        self.assertEqual(lead.source, "CATALOG_CHAT")
        self.assertEqual(lead.property_id, self.listing.property_id)
        self.assertFalse(self.client.get(self.path).data["conversation"]["can_share_contact"])
        lead.stage = "WON"
        lead.save(update_fields=["stage"])
        workspace = self.seller.personal_workspace
        Property.objects.filter(pk=self.listing.property_id).update(workspace=workspace)
        Lead.objects.filter(pk=lead.pk).update(workspace=workspace)
        self.client.force_authenticate(self.seller)
        close = self.client.post(f"/api/v1/listings/{self.listing.id}/mark-sold/", {"lead_id": str(lead.id)}, format="json")
        self.assertEqual(close.status_code, 200, close.data)
        self.listing.refresh_from_db()
        self.assertEqual(self.listing.closing_source["code"], "CATALOG_CHAT")

    def test_coauthors_can_only_be_set_by_author_and_from_active_team(self):
        member = Membership.objects.create(account=self.other, organization=self.organization)
        url = f"/api/v1/listings/{self.listing.id}/coauthors/"
        self.assertEqual(self.client.put(url, {"memberships": [str(member.id)]}, format="json").status_code, 404)
        self.client.force_authenticate(self.seller)
        response = self.client.put(url, {"memberships": [str(member.id)]}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["selected"], [member.id])
        member.status = "DEACTIVATED"
        member.save(update_fields=["status"])
        self.assertEqual(self.client.get(url).data["selected"], [])


    def test_only_recipient_can_mark_messages_read(self):
        first = self.client.post(self.path, {"text": "Первое"}, format="json").data
        second = self.client.post(self.path, {"text": "Второе"}, format="json").data
        payload = {"message_id": str(first["id"])}
        self.assertEqual(self.client.post(self.path + "read/", payload, format="json").status_code, 404)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.post(self.path + "read/", payload, format="json").status_code, 404)
        self.client.force_authenticate(self.seller)
        self.assertEqual(self.client.post(self.path + "read/", payload, format="json").status_code, 204)
        self.client.force_authenticate(self.buyer)
        messages = self.client.get(self.path).data["results"]
        self.assertEqual(messages[0]["id"], second["id"])
        self.assertIsNone(messages[0]["read_at"])
        self.assertIsNotNone(messages[1]["read_at"])


    def test_unread_counts_track_recipient_and_clear_after_reading(self):
        sent = self.client.post(self.path, {"text": "Сообщение"}, format="json").data
        unread = "/api/v1/chat/unread/"
        self.assertEqual(self.client.get(unread).data["count"], 0)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(unread).data, {"count": 0, "latest": None})
        self.client.force_authenticate(self.seller)
        response = self.client.get(unread).data
        self.assertEqual(response["count"], 1)
        self.assertEqual(response["latest"]["id"], sent["id"])
        self.assertEqual(self.client.get("/api/v1/chat/").data[0]["unread_count"], 1)
        self.client.post(self.path + "read/", {"message_id": str(sent["id"])}, format="json")
        self.assertEqual(self.client.get(unread).data["count"], 0)
        self.assertEqual(self.client.get("/api/v1/chat/").data[0]["unread_count"], 0)
