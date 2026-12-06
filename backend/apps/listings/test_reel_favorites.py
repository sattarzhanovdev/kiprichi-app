from rest_framework.test import APITestCase

from apps.accounts.models import Account, Workspace

from .models import Listing, Media, Property, Reel


class ReelFavoritesTests(APITestCase):
    def test_liking_reel_and_saving_listing_are_independent(self):
        seller = Account.objects.create(phone="+996500000131")
        buyer = Account.objects.create(phone="+996500000132")
        workspace = Workspace.objects.create(kind="PERSONAL", account=seller)
        prop = Property.objects.create(workspace=workspace, created_by=seller)
        listing = Listing.objects.create(property=prop, author=seller, status="PUBLISHED", title="Квартира")
        media = Media.objects.create(property=prop, uploaded_by=seller)
        reel = Reel.objects.create(author=seller, listing=listing, media=media, status="PUBLISHED")
        self.client.force_authenticate(buyer)
        favorites = "/api/v1/me/favorites/"
        like = f"/api/v1/reels/{reel.id}/like/"
        feed = "/api/v1/reels/feed/"

        self.assertEqual(self.client.post(like).status_code, 200)
        self.assertEqual(self.client.get(favorites).data["results"], [])
        item = self.client.get(feed).data["results"][0]
        self.assertTrue(item["is_liked"])
        self.assertFalse(item["is_saved"])

        payload = {"listing_id": str(listing.id)}
        self.assertEqual(self.client.post(favorites, payload, format="json").status_code, 201)
        self.assertEqual(len(self.client.get(favorites).data["results"]), 1)

        self.assertEqual(self.client.delete(like).status_code, 200)
        item = self.client.get(feed).data["results"][0]
        self.assertFalse(item["is_liked"])
        self.assertTrue(item["is_saved"])

        self.client.post(like)
        self.assertEqual(self.client.delete(favorites, payload, format="json").status_code, 204)
        item = self.client.get(feed).data["results"][0]
        self.assertTrue(item["is_liked"])
        self.assertFalse(item["is_saved"])

    def test_only_author_can_edit_or_delete_reel(self):
        seller = Account.objects.create(phone="+996500000141")
        other = Account.objects.create(phone="+996500000142")
        media = Media.objects.create(uploaded_by=seller)
        reel = Reel.objects.create(author=seller, media=media, caption="Старая подпись", status="PUBLISHED")
        endpoint = f"/api/v1/reels/mine/{reel.id}/"
        self.client.force_authenticate(other)
        self.assertEqual(self.client.patch(endpoint, {"caption": "Новая подпись"}).status_code, 404)
        self.assertEqual(self.client.delete(endpoint).status_code, 404)

        self.client.force_authenticate(seller)
        response = self.client.patch(endpoint, {"caption": "Новая подпись"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["caption"], "Новая подпись")
        self.assertEqual(response.data["status"], "PENDING")
        self.assertEqual(self.client.delete(endpoint).status_code, 204)
        self.assertEqual(self.client.get("/api/v1/reels/mine/").data, [])
        self.assertEqual(self.client.get("/api/v1/reels/feed/").data["results"], [])
        self.assertEqual(self.client.patch(endpoint, {"caption": "Возврат"}).status_code, 404)
