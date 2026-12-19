from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import OfficeHourScheduleViewSet, OfficeHourBookingViewSet, MyOfficeHourBookingsView

router = DefaultRouter()
router.register(r"schedules", OfficeHourScheduleViewSet, basename="office-hour-schedule")
router.register(r"bookings", OfficeHourBookingViewSet, basename="office-hour-booking")

urlpatterns = [
    path("my-bookings/", MyOfficeHourBookingsView.as_view(), name="office-hour-my-bookings"),
] + router.urls
