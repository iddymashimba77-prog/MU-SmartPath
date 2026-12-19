from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import ForumCategoryViewSet, DiscussionTopicViewSet, DiscussionPostViewSet, DiscussionReportViewSet, ForumAttachmentDownloadView

router = DefaultRouter()
router.register(r"categories", ForumCategoryViewSet, basename="forum-category")
router.register(r"topics", DiscussionTopicViewSet, basename="forum-topic")
router.register(r"posts", DiscussionPostViewSet, basename="forum-post")
router.register(r"reports", DiscussionReportViewSet, basename="forum-report")

urlpatterns = [
    path("attachments/<int:pk>/download/", ForumAttachmentDownloadView.as_view(), name="forum-attachment-download"),
] + router.urls
