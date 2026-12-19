from rest_framework import serializers
from django.utils import timezone
from academics.models import Course, AcademicPeriod
from .models import ForumCategory, DiscussionTopic, DiscussionPost, DiscussionAttachment, DiscussionReaction, DiscussionReport, DiscussionModerationHistory
from .services import ensure_default_categories, can_create_topic, can_view_topic, can_post_in_topic, can_moderate_topic, validate_attachment, post_depth, MAX_THREAD_DEPTH


class ForumCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ForumCategory
        fields = ["id", "name", "description", "is_active"]


class DiscussionAttachmentSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()
    class Meta:
        model = DiscussionAttachment
        fields = ["id","post","original_filename","file_type","file_size","uploaded_by","uploaded_at","download_url"]
        read_only_fields = fields
    def get_download_url(self, obj):
        request = self.context.get("request")
        path = f"/api/v1/forum/attachments/{obj.id}/download/"
        return request.build_absolute_uri(path) if request else path


class DiscussionPostSerializer(serializers.ModelSerializer):
    author_username = serializers.CharField(source="author.username", read_only=True)
    replies = serializers.SerializerMethodField()
    attachments = DiscussionAttachmentSerializer(many=True, read_only=True)
    reaction_counts = serializers.SerializerMethodField()

    class Meta:
        model = DiscussionPost
        fields = ["id","topic","parent_post","author","author_username","content","status","is_answer","created_at","updated_at","edited_at","attachments","reaction_counts","replies"]
        read_only_fields = ["author","status","is_answer","created_at","updated_at","edited_at","attachments","reaction_counts","replies"]

    def get_reaction_counts(self, obj):
        counts = {}
        for r in obj.reactions.all():
            counts[r.reaction_type] = counts.get(r.reaction_type, 0) + 1
        return counts

    def get_replies(self, obj):
        # only one level nesting in payload to avoid deep recursion
        depth = self.context.get("depth", 0)
        if depth >= 1:
            return []
        qs = obj.replies.all().select_related("author").prefetch_related("attachments","reactions","replies")
        return DiscussionPostSerializer(qs, many=True, context={**self.context, "depth": depth + 1}).data

    def validate(self, attrs):
        request = self.context["request"]
        topic = attrs.get("topic") or getattr(self.instance, "topic", None)
        parent = attrs.get("parent_post") or getattr(self.instance, "parent_post", None)
        if topic and not can_post_in_topic(request.user, topic):
            raise serializers.ValidationError("Not allowed to post in this topic.")
        if parent and topic and parent.topic_id != topic.id:
            raise serializers.ValidationError("Parent post must belong to same topic.")
        if parent and post_depth(parent) >= MAX_THREAD_DEPTH:
            raise serializers.ValidationError("Thread depth limit exceeded (max 2 reply levels).")
        return attrs

    def create(self, validated_data):
        validated_data["author"] = self.context["request"].user
        return super().create(validated_data)

    def update(self, instance, validated_data):
        request = self.context["request"]
        user = request.user
        if instance.author_id != user.id and not can_moderate_topic(user, instance.topic):
            raise serializers.ValidationError("Not allowed to edit this post.")
        if instance.author_id == user.id and instance.topic.is_locked:
            raise serializers.ValidationError("Topic is locked.")
        instance.content = validated_data.get("content", instance.content)
        instance.edited_at = timezone.now()
        instance.save()
        return instance


class DiscussionTopicSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)
    course_code = serializers.CharField(source="course.code", read_only=True)
    posts_count = serializers.SerializerMethodField()

    class Meta:
        model = DiscussionTopic
        fields = [
            "id","title","description","category","category_name","course","course_code","academic_period","created_by","created_by_username",
            "topic_type","status","is_pinned","is_locked","is_university_wide","posts_count","created_at","updated_at"
        ]
        read_only_fields = ["created_by","is_pinned","is_locked","created_at","updated_at","posts_count"]

    def get_posts_count(self, obj):
        return obj.posts.count()

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        course = attrs.get("course") or getattr(self.instance, "course", None)
        is_university_wide = attrs.get("is_university_wide", getattr(self.instance, "is_university_wide", False))
        topic_type = attrs.get("topic_type", getattr(self.instance, "topic_type", DiscussionTopic.TopicType.DISCUSSION))
        status_val = attrs.get("status", getattr(self.instance, "status", DiscussionTopic.Status.PUBLISHED))
        if self.instance is None:
            if not can_create_topic(user, course=course, is_university_wide=is_university_wide, topic_type=topic_type):
                raise serializers.ValidationError("Not allowed to create this topic.")
        else:
            if self.instance.created_by_id != user.id and not can_moderate_topic(user, self.instance):
                raise serializers.ValidationError("Not allowed to edit this topic.")
            # non-moderators cannot pin/lock by serializer
        if is_university_wide and course:
            raise serializers.ValidationError("University-wide topic cannot be linked to a course.")
        if not is_university_wide and not course:
            raise serializers.ValidationError("Course is required for course-based topics.")
        if topic_type == DiscussionTopic.TopicType.ANNOUNCEMENT:
            # only lecturer for course or admin/officer
            if not (can_moderate_topic(user, DiscussionTopic(course=course, created_by=user, is_university_wide=is_university_wide)) or False):
                # create check handled above; for edit ensure moderator/owner with rights
                pass
        return attrs

    def create(self, validated_data):
        validated_data["created_by"] = self.context["request"].user
        return super().create(validated_data)


class DiscussionReportSerializer(serializers.ModelSerializer):
    reported_by_username = serializers.CharField(source="reported_by.username", read_only=True)
    class Meta:
        model = DiscussionReport
        fields = ["id","post","reported_by","reported_by_username","reason","description","status","reviewed_by","reviewed_at","resolution_notes","created_at"]
        read_only_fields = ["reported_by","status","reviewed_by","reviewed_at","resolution_notes","created_at"]
