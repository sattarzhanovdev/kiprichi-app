from django.urls import path
from rest_framework.routers import SimpleRouter

from . import catalog, views

router = SimpleRouter()
router.register("dict/cities", views.CityAdmin, basename="a-cities")
router.register("dict/districts", views.DistrictAdmin, basename="a-districts")
router.register("dict/categories", views.CategoryAdmin, basename="a-categories")
router.register("dict/attributes", views.AttributeAdmin, basename="a-attributes")
router.register("dict/options", views.OptionAdmin, basename="a-options")
router.register("dict/dictionaries", views.DictionaryAdmin, basename="a-dictionaries")
router.register("plans", views.PlanAdmin, basename="a-plans")
router.register("products", views.ProductAdmin, basename="a-products")
router.register("quests", views.QuestAdmin, basename="a-quests")
router.register("reward-items", views.RewardItemAdmin, basename="a-reward-items")
router.register("content", views.ContentAdmin, basename="a-content")
router.register("notification-templates", views.TemplateAdmin, basename="a-templates")
router.register("config", views.ConfigAdmin, basename="a-config")

urlpatterns = [
    path("auth/login/", views.login),
    path("auth/verify/", views.verify),
    path("me/", views.me),
    path("maps/config/", views.maps_config),
    path("dashboard/", views.Dashboard.as_view()),
    path("users/", views.Users.as_view()),
    path("users/<uuid:pk>/", views.UserDetail.as_view()),
    path("organizations/", views.Organizations.as_view()),
    path("organizations/<uuid:pk>/", catalog.OrganizationDetail.as_view()),
    path("listings/", catalog.AllListings.as_view()),
    path("listings/filters/", catalog.ListingFilters.as_view()),
    path("listings/<uuid:pk>/", catalog.ListingDetail.as_view()),
    path("map/listings/", catalog.MapListings.as_view()),
    path("reels/", catalog.AllReels.as_view()),
    path("leads/", catalog.AllLeads.as_view()),
    path("leads/board/", catalog.LeadsBoard.as_view()),
    path("overview/", catalog.Overview.as_view()),
    path("role-applications/", views.RoleApps.as_view()),
    path("role-applications/<uuid:pk>/documents/<uuid:doc_id>/", views.RoleAppDocument.as_view()),
    path("role-applications/<uuid:pk>/<str:act>/", views.RoleAppAction.as_view()),
    path("moderation/listings/", views.ModerationListings.as_view()),
    path("moderation/listings/<uuid:pk>/<str:act>/", views.ModerationListingAction.as_view()),
    path("moderation/reels/", views.ModerationReels.as_view()),
    path("moderation/reels/<uuid:pk>/<str:act>/", views.ModerationReelAction.as_view()),
    path("complaints/", views.Complaints.as_view()),
    path("complaints/<uuid:pk>/<str:act>/", views.ComplaintAction.as_view()),
    path("quest-reviews/", views.QuestReviews.as_view()),
    path("ledger/", views.Ledger.as_view()),
    path("orders/", views.Orders.as_view()),
    path("orders/<uuid:pk>/", views.OrderDetail.as_view()),
    path("promotions/", views.Promotions.as_view()),
    path("broadcast/", views.Broadcast.as_view()),
    path("staff/", views.Staff.as_view()),
    path("audit/", views.Audit.as_view()),
] + router.urls
