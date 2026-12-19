from rest_framework.routers import DefaultRouter
from .views import LeadershipPositionViewSet, LeadershipAssignmentViewSet, ClassRepresentativeAssignmentViewSet

router = DefaultRouter()
router.register(r"positions", LeadershipPositionViewSet)
router.register(r"assignments", LeadershipAssignmentViewSet, basename="leadership-assignment")
router.register(r"class-representatives", ClassRepresentativeAssignmentViewSet, basename="class-representative")

urlpatterns = router.urls
