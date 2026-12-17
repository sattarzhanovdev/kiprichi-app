from django.urls import path

from . import views

urlpatterns = [
    path("auth/otp/request/", views.otp_request),
    path("auth/otp/verify/", views.otp_verify),
    path("auth/token/refresh/", views.token_refresh),
    path("auth/logout/", views.logout),
    path("me/", views.MeView.as_view()),
    path("me/settings/", views.me_settings),
    path("me/phone/request/", views.me_phone_request),
    path("me/phone/confirm/", views.me_phone_confirm),
    path("me/consents/", views.me_consents),
    path("me/devices/", views.me_devices),
    path("me/cabinets/", views.me_cabinets),
    path("me/data-export/", views.me_data_export),
    path("me/delete/", views.me_delete),
    path("roles/applications/", views.RoleApplications.as_view()),
    path("roles/applications/<uuid:pk>/", views.RoleApplicationDetail.as_view()),
    path("roles/applications/<uuid:pk>/documents/", views.role_document_upload),
    path("roles/applications/<uuid:pk>/documents/<uuid:doc_id>/", views.role_document_delete),
    path("roles/applications/<uuid:pk>/submit/", views.role_submit),
    path("invitations/<str:code>/accept/", views.invitation_accept),
    path("referrals/<str:code>/", views.referral_info),
]
