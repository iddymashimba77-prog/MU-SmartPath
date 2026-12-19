from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import StaffAvailabilityViewSet, AvailabilityExceptionViewSet, AppointmentSlotViewSet, AppointmentViewSet
from .queue_views import QueueEntryViewSet

router = DefaultRouter()
router.register(r"availability", StaffAvailabilityViewSet, basename="availability")
router.register(r"availability-exceptions", AvailabilityExceptionViewSet, basename="availability-exception")
router.register(r"slots", AppointmentSlotViewSet, basename="appointment-slot")
router.register(r"appointment-slots", AppointmentSlotViewSet, basename="appointment-slot-alias")
router.register(r"appointments", AppointmentViewSet, basename="appointment")
router.register(r"queues", QueueEntryViewSet, basename="queue")
router.register(r"queue-management", QueueEntryViewSet, basename="queue-management")

urlpatterns = router.urls
