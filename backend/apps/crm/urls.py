from django.urls import path

from . import views

urlpatterns = [
    path("crm/contacts/", views.ContactsView.as_view()),
    path("crm/contacts/<uuid:pk>/", views.ContactDetail.as_view()),
    path("crm/contacts/<uuid:pk>/match-properties/", views.contact_match),
    path("crm/leads/", views.LeadsView.as_view()),
    path("crm/leads/<uuid:pk>/", views.LeadDetail.as_view()),
    path("crm/leads/<uuid:pk>/stage/", views.lead_stage),
    path("crm/leads/<uuid:pk>/activities/", views.lead_activities),
    path("crm/tasks/", views.TasksView.as_view()),
    path("crm/tasks/<uuid:pk>/", views.TaskDetail.as_view()),
    path("crm/pdf/", views.presentation_pdf),
    path("crm/pdf/sent/", views.presentation_sent),
    path("crm/development-projects/", views.development_projects),
    path("crm/team/", views.team_members),
    path("crm/profile/", views.my_pro_profile),
    path("analytics/portfolio/", views.portfolio),
    path("realtor-requests/", views.RealtorRequests.as_view()),
    path("realtor-requests/<uuid:pk>/", views.realtor_request_detail),
    path("realtor-requests/<uuid:pk>/matches/", views.realtor_request_matches),
    path("realtor-requests/<uuid:pk>/choose/", views.realtor_request_choose),
    path("realtor-requests/<uuid:pk>/cancel/", views.realtor_request_cancel),
]
