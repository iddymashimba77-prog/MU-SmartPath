from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import MaterialCategoryViewSet, LearningMaterialViewSet, AttachmentDownloadView

router = DefaultRouter()
router.register(r"categories", MaterialCategoryViewSet, basename="library-category")
router.register(r"materials", LearningMaterialViewSet, basename="library-material")

urlpatterns = [
    path("attachments/<int:pk>/download/", AttachmentDownloadView.as_view(), name="library-attachment-download"),
] + router.urls
