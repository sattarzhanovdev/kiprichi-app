from django.urls import path

from . import views

urlpatterns = [
    path("app/config/", views.app_config),
    path("geo/cities/", views.cities),
    path("geo/districts/", views.districts),
    path("geo/suggest/", views.geo_suggest),
    path("geo/address-suggestions/", views.address_suggestions),
    path("geo/geocode/", views.geocode),
    path("geo/reverse/", views.reverse_geocode),
    path("geo/map-pin.png", views.map_pin),
    path("dictionaries/categories/", views.categories),
    path("dictionaries/categories/<str:code>/form/", views.category_form),
    path("dictionaries/<str:kind>/", views.dictionary),
    path("content/legal/<str:doc>/", views.legal),
    path("content/<str:kind>/", views.content),
    path("me/notifications/", views.NotificationsView.as_view()),
    path("me/notifications/read-all/", views.notifications_read_all),
    path("events/batch/", views.events_batch),
]
