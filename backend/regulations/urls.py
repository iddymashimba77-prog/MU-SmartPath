from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import RegulationCategoryViewSet, RegulationDocumentViewSet, RegulationClauseViewSet, RegulationBookmarkViewSet, RegulationDailyView, RegulationDocumentDownloadView

router = DefaultRouter()
router.register(r"categories", RegulationCategoryViewSet, basename="regulation-category")
router.register(r"documents", RegulationDocumentViewSet, basename="regulation-document")
router.register(r"clauses", RegulationClauseViewSet, basename="regulation-clause")
router.register(r"bookmarks", RegulationBookmarkViewSet, basename="regulation-bookmark")

urlpatterns = [
    path("daily/", RegulationDailyView.as_view(), name="regulation-daily"),
    path("documents/<int:pk>/download/", RegulationDocumentDownloadView.as_view(), name="regulation-document-download"),
] + router.urls
