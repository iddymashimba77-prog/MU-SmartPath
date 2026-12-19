from rest_framework.routers import DefaultRouter
from .views import EventCategoryViewSet, UniversityEventViewSet
router=DefaultRouter()
router.register(r"categories", EventCategoryViewSet, basename="event-category")
router.register(r"events", UniversityEventViewSet, basename="university-event")
urlpatterns=router.urls
