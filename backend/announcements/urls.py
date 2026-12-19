from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import AnnouncementCategoryViewSet, AnnouncementViewSet, AnnouncementAttachmentDownloadView

router=DefaultRouter()
router.register(r"categories", AnnouncementCategoryViewSet, basename="announcement-category")
router.register(r"announcements", AnnouncementViewSet, basename="announcement")
urlpatterns=[
    path("attachments/<int:pk>/download/", AnnouncementAttachmentDownloadView.as_view(), name="announcement-attachment-download"),
] + router.urls
