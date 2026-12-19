from rest_framework.routers import DefaultRouter
from .views import TimetableEntryViewSet

router = DefaultRouter()
router.register(r"", TimetableEntryViewSet, basename="timetable")

urlpatterns = router.urls
