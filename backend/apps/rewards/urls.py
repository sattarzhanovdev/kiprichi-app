from django.urls import path

from . import views

urlpatterns = [
    path("rewards/balance/", views.balance),
    path("rewards/ledger/", views.ledger),
    path("rewards/quests/", views.quests),
    path("rewards/quests/<uuid:pk>/", views.quest_detail),
    path("rewards/quests/<uuid:pk>/claim/", views.quest_claim),
    path("rewards/items/", views.items),
    path("rewards/redeem/", views.Redeem.as_view()),
    path("rewards/referrals/", views.referrals),
    path("rewards/topup/", views.topup),
]
