from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import (
    AttendanceSessionViewSet, AttendanceRecordViewSet, ClassroomViewSet,
    MyAttendanceView, MyAttendanceSummaryView, AttendanceReportView, MyActiveAttendanceSessionsView
)

router = DefaultRouter()
router.register(r"classrooms", ClassroomViewSet, basename="attendance-classroom")
router.register(r"sessions", AttendanceSessionViewSet, basename="attendance-session")
router.register(r"records", AttendanceRecordViewSet, basename="attendance-record")

urlpatterns = [
    path("my-attendance/", MyAttendanceView.as_view(), name="my-attendance"),
    path("my-attendance/summary/", MyAttendanceSummaryView.as_view(), name="my-attendance-summary"),
    path("my-attendance/active-sessions/", MyActiveAttendanceSessionsView.as_view(), name="my-attendance-active-sessions"),
    path("reports/", AttendanceReportView.as_view(), name="attendance-reports"),
] + router.urls
