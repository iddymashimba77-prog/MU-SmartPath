from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


class ForumCategory(models.Model):
    name = models.CharField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "forum_categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class DiscussionTopic(models.Model):
    class TopicType(models.TextChoices):
        QUESTION = "QUESTION", "Question"
        DISCUSSION = "DISCUSSION", "Discussion"
        ANNOUNCEMENT = "ANNOUNCEMENT", "Announcement"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"
        CLOSED = "CLOSED", "Closed"
        ARCHIVED = "ARCHIVED", "Archived"

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    category = models.ForeignKey(ForumCategory, on_delete=models.PROTECT, related_name="topics")
    course = models.ForeignKey("academics.Course", on_delete=models.PROTECT, null=True, blank=True, related_name="discussion_topics")
    academic_period = models.ForeignKey("academics.AcademicPeriod", on_delete=models.PROTECT, null=True, blank=True, related_name="discussion_topics")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="discussion_topics")
    topic_type = models.CharField(max_length=20, choices=TopicType.choices, default=TopicType.DISCUSSION)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PUBLISHED)
    is_pinned = models.BooleanField(default=False)
    is_locked = models.BooleanField(default=False)
    is_university_wide = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "forum_topics"
        ordering = ["-is_pinned", "-created_at"]
        indexes = [
            models.Index(fields=["course", "status"]),
            models.Index(fields=["category", "status"]),
        ]

    def clean(self):
        if self.is_university_wide and self.course_id:
            raise ValidationError("University-wide topic should not be tied to a course.")
        if not self.is_university_wide and not self.course_id:
            # allow only if admin-managed? keep simple: non-university-wide must have course
            raise ValidationError("Course is required for course-based topics.")

    def __str__(self):
        return self.title


class DiscussionPost(models.Model):
    class Status(models.TextChoices):
        VISIBLE = "VISIBLE", "Visible"
        HIDDEN = "HIDDEN", "Hidden"
        REMOVED = "REMOVED", "Removed"

    topic = models.ForeignKey(DiscussionTopic, on_delete=models.CASCADE, related_name="posts")
    parent_post = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="replies")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="discussion_posts")
    content = models.TextField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.VISIBLE)
    is_answer = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    edited_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "forum_posts"
        ordering = ["created_at"]

    def clean(self):
        if self.parent_post_id and self.parent_post.topic_id != self.topic_id:
            raise ValidationError("Parent post must belong to same topic.")
        # depth limit: root (None) -> reply (depth 1) -> reply to reply (depth 2) max
        if self.parent_post_id:
            depth = 1
            cur = self.parent_post
            while cur.parent_post_id:
                depth += 1
                cur = cur.parent_post
                if depth >= 2:
                    # cur is depth 2 root? means this would be depth 3
                    break
            # compute resulting depth of self
            # if parent has no parent: depth 1; if parent has parent: depth 2; if parent has grandparent: disallow
            parent_depth = 1
            cur = self.parent_post
            while cur.parent_post_id:
                parent_depth += 1
                cur = cur.parent_post
            if parent_depth >= 2:
                raise ValidationError("Thread depth limit exceeded (max 2 reply levels).")

    def __str__(self):
        return f"Post {self.pk} topic {self.topic_id}"


class DiscussionAttachment(models.Model):
    post = models.ForeignKey(DiscussionPost, on_delete=models.CASCADE, related_name="attachments")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="discussion_attachments")
    file = models.FileField(upload_to="forum/attachments/%Y/%m/")
    original_filename = models.CharField(max_length=255)
    file_type = models.CharField(max_length=100)
    file_size = models.PositiveBigIntegerField()
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "forum_attachments"
        ordering = ["-uploaded_at"]


class DiscussionReaction(models.Model):
    class ReactionType(models.TextChoices):
        LIKE = "LIKE", "Like"
        HELPFUL = "HELPFUL", "Helpful"

    post = models.ForeignKey(DiscussionPost, on_delete=models.CASCADE, related_name="reactions")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="discussion_reactions")
    reaction_type = models.CharField(max_length=20, choices=ReactionType.choices, default=ReactionType.LIKE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "forum_reactions"
        constraints = [
            models.UniqueConstraint(fields=["post", "user", "reaction_type"], name="unique_post_user_reaction_type")
        ]


class DiscussionReport(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        REVIEWED = "REVIEWED", "Reviewed"
        DISMISSED = "DISMISSED", "Dismissed"
        ACTION_TAKEN = "ACTION_TAKEN", "Action Taken"

    post = models.ForeignKey(DiscussionPost, on_delete=models.CASCADE, related_name="reports")
    reported_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="discussion_reports_made")
    reason = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="discussion_reports_reviewed")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    resolution_notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "forum_reports"
        ordering = ["-created_at"]


class DiscussionModerationHistory(models.Model):
    post = models.ForeignKey(DiscussionPost, on_delete=models.CASCADE, null=True, blank=True, related_name="moderation_history")
    topic = models.ForeignKey(DiscussionTopic, on_delete=models.CASCADE, null=True, blank=True, related_name="moderation_history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="forum_moderation_actions")
    action = models.CharField(max_length=50)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "forum_moderation_history"
        ordering = ["-created_at"]
