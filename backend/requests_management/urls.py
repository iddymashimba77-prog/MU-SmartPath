from rest_framework.routers import DefaultRouter
from .views import RequestViewSet, RequestCategoryViewSet

router = DefaultRouter()
router.register(r"categories", RequestCategoryViewSet, basename="request-category")
router.register(r"", RequestViewSet, basename="request")

urlpatterns = router.urls
