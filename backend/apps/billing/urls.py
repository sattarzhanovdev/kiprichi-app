from django.urls import path

from . import views

urlpatterns = [
    path("billing/plans/", views.plans),
    path("billing/products/", views.products),
    path("billing/orders/", views.Orders.as_view()),
    path("billing/orders/<uuid:pk>/", views.order_detail),
    path("billing/webhooks/<str:provider>/", views.webhook),
    path("billing/subscription/", views.subscription),
    path("me/purchases/", views.purchases),
]
