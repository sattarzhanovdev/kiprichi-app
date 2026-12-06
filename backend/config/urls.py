import os

from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.billing.views import fake_payment_page
from apps.core.media_serve import serve_media
from apps.core.views import legal_page

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/v1/", include("apps.core.urls")),
    path("api/v1/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.listings.urls")),
    path("api/v1/", include("apps.crm.urls")),
    path("api/v1/", include("apps.billing.urls")),
    path("api/v1/", include("apps.rewards.urls")),
    path("api/v1/", include("apps.exchange.urls")),
    path("admin-api/", include("apps.adminapi.urls")),
    path("pay/fake/<uuid:order_id>/", fake_payment_page, name="fake-payment"),
    path("legal/<str:doc>/", legal_page),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]

if settings.DEBUG or os.environ.get("SERVE_MEDIA") == "1":
    urlpatterns.append(re_path(r"^media/(?P<path>.+)$", serve_media))
