from django.urls import path

from . import views

urlpatterns = [
    path("billing/plans/", views.plans),
    path("billing/products/", views.products),
    path("billing/orders/", views.Orders.as_view()),
    path("billing/orders/<uuid:pk>/", views.order_detail),
    path("billing/webhooks/<str:provider>/", views.webhook),
    path("billing/finik/webhook/<uuid:order_id>/<str:token>/", views.finik_webhook),
    path("billing/finik/return/<uuid:order_id>/", views.finik_return),
    path("billing/subscription/", views.subscription),
    path("me/purchases/", views.purchases),
]
