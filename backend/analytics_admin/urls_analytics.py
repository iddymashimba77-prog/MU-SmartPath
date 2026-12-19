from django.urls import path
from .views import (
    OverviewAnalyticsView, UsersAnalyticsView, AcademicsAnalyticsView, AttendanceAnalyticsView,
    AppointmentsAnalyticsView, TimetableAnalyticsView, LibraryAnalyticsView, CommunicationsAnalyticsView,
    EventsAnalyticsView, StudyPlannerAnalyticsView, ReportView, ReportExportView
)

urlpatterns = [
    path("overview/", OverviewAnalyticsView.as_view()),
    path("users/", UsersAnalyticsView.as_view()),
    path("academics/", AcademicsAnalyticsView.as_view()),
    path("attendance/", AttendanceAnalyticsView.as_view()),
    path("appointments/", AppointmentsAnalyticsView.as_view()),
    path("timetable/", TimetableAnalyticsView.as_view()),
    path("library/", LibraryAnalyticsView.as_view()),
    path("communications/", CommunicationsAnalyticsView.as_view()),
    path("events/", EventsAnalyticsView.as_view()),
    path("study-planner/", StudyPlannerAnalyticsView.as_view()),
    path("reports/", ReportView.as_view()),
    path("reports/export/", ReportExportView.as_view()),
]
