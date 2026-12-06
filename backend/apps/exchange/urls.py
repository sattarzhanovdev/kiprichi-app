from django.urls import path

from . import views

urlpatterns = [
    path("exchange/wallet/", views.wallet),
    path("exchange/wallet/topup/", views.Topup.as_view()),
    path("exchange/offers/", views.Offers.as_view()),
    path("exchange/offers/<uuid:pk>/", views.offer_detail),
    path("exchange/offers/<uuid:pk>/cancel/", views.offer_cancel),
    path("exchange/offers/<uuid:pk>/buy/", views.OfferBuy.as_view()),
    path("exchange/purchases/", views.purchases),
    path("exchange/recipients/", views.recipient_lookup),
    path("crm/contacts/<uuid:pk>/transfer-consent/", views.contact_consent),
    path("crm/contacts/<uuid:pk>/reassign/", views.contact_reassign),
    path("consent/<str:token>/", views.consent_page),
]
