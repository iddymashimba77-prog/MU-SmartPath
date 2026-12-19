from django.contrib import admin
from django.urls import path, include
from config.api_docs import AdminSpectacularAPIView, AdminSpectacularSwaggerView, AdminSpectacularRedocView
import config.api_docs  # registers spectacular extensions

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/schema/", AdminSpectacularAPIView.as_view(), name="schema"),
    path("api/v1/docs/", AdminSpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/v1/redoc/", AdminSpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    path("api/v1/", include("accounts.urls")),
    path("api/v1/academics/", include("academics.urls")),
    path("api/v1/leadership/", include("leadership.urls")),
    path("api/v1/requests/", include("requests_management.urls")),
    path("api/v1/", include("appointments.urls")),
    path("api/v1/timetable/", include("timetable.urls")),
    path("api/v1/notifications/", include("notifications.urls")),
    path("api/v1/library/", include("library.urls")),
    path("api/v1/attendance/", include("attendance.urls")),
    path("api/v1/forum/", include("forum.urls")),
    path("api/v1/office-hours/", include("office_hours.urls")),
    path("api/v1/regulations/", include("regulations.urls")),
    path("api/v1/events/", include("events.urls")),
    path("api/v1/study-planner/", include("study_planner.urls")),
    path("api/v1/announcements/", include("announcements.urls")),
    path("api/v1/analytics/", include("analytics_admin.urls_analytics")),
    path("api/v1/administration/", include("analytics_admin.urls_admin")),
]
