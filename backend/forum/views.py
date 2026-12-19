from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.http import FileResponse, Http404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ForumCategory, DiscussionTopic, DiscussionPost, DiscussionAttachment, DiscussionReaction, DiscussionReport, DiscussionModerationHistory
from .serializers import (
    ForumCategorySerializer, DiscussionTopicSerializer, DiscussionPostSerializer,
    DiscussionAttachmentSerializer, DiscussionReportSerializer
)
from .services import (
    ensure_default_categories, can_view_topic, can_post_in_topic, can_moderate_topic, can_moderate_post,
    create_post, moderate_post, moderate_topic, validate_attachment, is_admin, is_officer, is_lecturer, is_student,
    student_course_ids, lecturer_course_ids
)


class ForumCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ForumCategorySerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        ensure_default_categories()
        qs = ForumCategory.objects.all()
        if not (is_admin(self.request.user) or is_officer(self.request.user)):
            qs = qs.filter(is_active=True)
        return qs


class DiscussionTopicViewSet(viewsets.ModelViewSet):
    serializer_class = DiscussionTopicSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        ensure_default_categories()
        user = self.request.user
        qs = DiscussionTopic.objects.select_related("category","course","academic_period","created_by").all()
        p = self.request.query_params
        if p.get("course"): qs = qs.filter(course_id=p.get("course"))
        if p.get("category"): qs = qs.filter(category_id=p.get("category"))
        if p.get("topic_type"): qs = qs.filter(topic_type=p.get("topic_type"))
        if p.get("academic_period"): qs = qs.filter(academic_period_id=p.get("academic_period"))
        if p.get("status") and (is_admin(user) or is_officer(user)):
            qs = qs.filter(status=p.get("status"))
        if p.get("search"):
            s = p.get("search")
            qs = qs.filter(Q(title__icontains=s) | Q(description__icontains=s) | Q(posts__content__icontains=s)).distinct()

        if is_admin(user) or is_officer(user):
            return qs.distinct()
        allowed = []
        for t in qs:
            if can_view_topic(user, t):
                allowed.append(t.id)
        return qs.filter(id__in=allowed).distinct()

    def perform_create(self, serializer):
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        topic = self.get_object()
        if not can_moderate_topic(request.user, topic):
            return Response({"detail":"Not allowed."}, status=403)
        topic.status = DiscussionTopic.Status.ARCHIVED
        topic.save(update_fields=["status","updated_at"])
        DiscussionModerationHistory.objects.create(topic=topic, actor=request.user, action="ARCHIVE_TOPIC", reason=request.data.get("reason","Archived"))
        return Response(status=204)

    @action(detail=True, methods=["get","post"], url_path="posts")
    def posts(self, request, pk=None):
        topic = self.get_object()
        if not can_view_topic(request.user, topic):
            return Response({"detail":"Not allowed."}, status=403)
        if request.method == "GET":
            qs = topic.posts.select_related("author","parent_post").prefetch_related("attachments","reactions","replies","replies__author","replies__attachments","replies__reactions").filter(parent_post__isnull=True)
            if not can_moderate_topic(request.user, topic):
                qs = qs.filter(status=DiscussionPost.Status.VISIBLE)
            return Response(DiscussionPostSerializer(qs, many=True, context={"request":request}).data)
        # POST
        if not can_post_in_topic(request.user, topic):
            return Response({"detail":"Not allowed to post in this topic."}, status=403)
        parent = None
        parent_id = request.data.get("parent_post")
        if parent_id:
            parent = get_object_or_404(DiscussionPost, pk=parent_id, topic=topic)
        try:
            post = create_post(topic=topic, author=request.user, content=request.data.get("content",""), parent_post=parent)
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(DiscussionPostSerializer(post, context={"request":request}).data, status=201)

    @action(detail=True, methods=["post"], url_path="close")
    def close(self, request, pk=None):
        topic = self.get_object()
        try:
            moderate_topic(topic=topic, actor=request.user, action="CLOSE_TOPIC", reason=request.data.get("reason",""), status=DiscussionTopic.Status.CLOSED, is_locked=True)
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(topic).data)

    @action(detail=True, methods=["post"], url_path="lock")
    def lock(self, request, pk=None):
        topic = self.get_object()
        try:
            moderate_topic(topic=topic, actor=request.user, action="LOCK_TOPIC", reason=request.data.get("reason",""), is_locked=True)
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(topic).data)

    @action(detail=True, methods=["post"], url_path="pin")
    def pin(self, request, pk=None):
        topic = self.get_object()
        try:
            moderate_topic(topic=topic, actor=request.user, action="PIN_TOPIC", reason=request.data.get("reason",""), is_pinned=bool(request.data.get("is_pinned", True)))
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(topic).data)


class DiscussionPostViewSet(viewsets.ModelViewSet):
    serializer_class = DiscussionPostSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get","post","patch","delete","head","options"]

    def create(self, request, *args, **kwargs):
        return Response({"detail":"Create posts via /api/v1/forum/topics/{id}/posts/."}, status=405)

    def get_queryset(self):
        qs = DiscussionPost.objects.select_related("topic","author","parent_post").prefetch_related("attachments","reactions","replies")
        user = self.request.user
        if is_admin(user) or is_officer(user):
            return qs
        # only posts from visible topics
        allowed_topic_ids = [t.id for t in DiscussionTopic.objects.all() if can_view_topic(user, t)]
        qs = qs.filter(topic_id__in=allowed_topic_ids)
        # hide non-visible posts from non-moderators unless author
        return qs.filter(Q(status=DiscussionPost.Status.VISIBLE) | Q(author=user))

    def destroy(self, request, *args, **kwargs):
        post = self.get_object()
        if not (can_moderate_post(request.user, post)):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            moderate_post(post=post, actor=request.user, action="HIDE_POST", reason=request.data.get("reason",""), new_status=DiscussionPost.Status.HIDDEN)
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(status=204)

    @action(detail=True, methods=["post"], url_path="reactions")
    def reactions(self, request, pk=None):
        post = self.get_object()
        if not can_view_topic(request.user, post.topic):
            return Response({"detail":"Not allowed."}, status=403)
        reaction_type = request.data.get("reaction_type", "LIKE")
        existing = DiscussionReaction.objects.filter(post=post, user=request.user, reaction_type=reaction_type).first()
        if existing:
            existing.delete()
            return Response({"status":"removed"})
        DiscussionReaction.objects.create(post=post, user=request.user, reaction_type=reaction_type)
        return Response({"status":"added"}, status=201)

    @action(detail=True, methods=["post"], url_path="report")
    def report(self, request, pk=None):
        post = self.get_object()
        if not can_view_topic(request.user, post.topic):
            return Response({"detail":"Not allowed."}, status=403)
        ser = DiscussionReportSerializer(data={**request.data, "post": post.id})
        ser.is_valid(raise_exception=True)
        report = DiscussionReport.objects.create(post=post, reported_by=request.user, reason=ser.validated_data["reason"], description=ser.validated_data.get("description",""))
        return Response(DiscussionReportSerializer(report).data, status=201)

    @action(detail=True, methods=["post"], url_path="attachments")
    def attachments(self, request, pk=None):
        post = self.get_object()
        if post.author_id != request.user.id and not can_moderate_post(request.user, post):
            return Response({"detail":"Not allowed."}, status=403)
        f = request.FILES.get("file")
        if not f:
            return Response({"detail":"file is required."}, status=400)
        try:
            ext, ctype, size = validate_attachment(f)
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        att = DiscussionAttachment.objects.create(post=post, uploaded_by=request.user, file=f, original_filename=f.name, file_type=ctype, file_size=size)
        return Response(DiscussionAttachmentSerializer(att, context={"request":request}).data, status=201)


class DiscussionReportViewSet(viewsets.ModelViewSet):
    serializer_class = DiscussionReportSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get","post","head","options"]

    def get_queryset(self):
        user = self.request.user
        qs = DiscussionReport.objects.select_related("post","post__topic","reported_by","reviewed_by").all()
        if is_admin(user) or is_officer(user):
            return qs
        if is_lecturer(user):
            # reports for topics they moderate
            course_ids = lecturer_course_ids(user)
            return qs.filter(post__topic__course_id__in=course_ids)
        return qs.filter(reported_by=user)

    def create(self, request, *args, **kwargs):
        # convenience endpoint; also supported via /posts/{id}/report/
        post_id = request.data.get("post")
        post = get_object_or_404(DiscussionPost, pk=post_id)
        if not can_view_topic(request.user, post.topic):
            return Response({"detail":"Not allowed."}, status=403)
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        report = DiscussionReport.objects.create(post=post, reported_by=request.user, reason=ser.validated_data["reason"], description=ser.validated_data.get("description",""))
        return Response(self.get_serializer(report).data, status=201)

    @action(detail=True, methods=["post"], url_path="review")
    def review(self, request, pk=None):
        report = self.get_object()
        if not can_moderate_post(request.user, report.post):
            return Response({"detail":"Not allowed."}, status=403)
        action = request.data.get("action", "DISMISS") # DISMISS/HIDE/REMOVE/RESTORE
        note = request.data.get("resolution_notes","")
        report.reviewed_by = request.user
        from django.utils import timezone
        report.reviewed_at = timezone.now()
        report.resolution_notes = note
        if action == "DISMISS":
            report.status = DiscussionReport.Status.DISMISSED
        elif action == "HIDE":
            moderate_post(post=report.post, actor=request.user, action="HIDE_POST", reason=note, new_status=DiscussionPost.Status.HIDDEN)
            report.status = DiscussionReport.Status.ACTION_TAKEN
        elif action == "REMOVE":
            moderate_post(post=report.post, actor=request.user, action="REMOVE_POST", reason=note, new_status=DiscussionPost.Status.REMOVED)
            report.status = DiscussionReport.Status.ACTION_TAKEN
        elif action == "RESTORE":
            moderate_post(post=report.post, actor=request.user, action="RESTORE_POST", reason=note, new_status=DiscussionPost.Status.VISIBLE)
            report.status = DiscussionReport.Status.REVIEWED
        else:
            return Response({"detail":"Invalid action."}, status=400)
        report.save()
        return Response(self.get_serializer(report).data)


class ForumAttachmentDownloadView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request, pk):
        att = get_object_or_404(DiscussionAttachment.objects.select_related("post","post__topic"), pk=pk)
        if not can_view_topic(request.user, att.post.topic):
            return Response({"detail":"Not allowed."}, status=403)
        if att.post.status != DiscussionPost.Status.VISIBLE and not (can_moderate_post(request.user, att.post) or att.post.author_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        if not att.file:
            raise Http404
        return FileResponse(att.file.open("rb"), as_attachment=True, filename=att.original_filename)
