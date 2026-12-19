import os
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment, LecturerCourseAssignment
from notifications.services import safe_notify
from .models import (
    ForumCategory, DiscussionTopic, DiscussionPost, DiscussionAttachment,
    DiscussionReaction, DiscussionReport, DiscussionModerationHistory
)

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".doc", ".docx", ".ppt", ".pptx", ".png", ".jpg", ".jpeg"}
ALLOWED_MIME_TYPES = {
    "application/pdf","text/plain","application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "image/png","image/jpeg","application/octet-stream"
}
MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_THREAD_DEPTH = 2


def is_admin(user): return has_role(user, {"ADMIN"}) or getattr(user, "is_superuser", False)
def is_officer(user): return has_role(user, {"OFFICER"})
def is_lecturer(user): return has_role(user, {"LECTURER"})
def is_student(user): return has_role(user, {"STUDENT"})


def ensure_default_categories():
    defaults = [
        ("General Academic Discussion", "General academic discussions"),
        ("Course Questions", "Questions related to courses"),
        ("Assignments", "Assignment-related discussions"),
        ("Examination Preparation", "Exam preparation discussions"),
        ("Research Discussion", "Research-related discussions"),
        ("Other", "Other academic discussions"),
    ]
    for name, desc in defaults:
        ForumCategory.objects.get_or_create(name=name, defaults={"description": desc, "is_active": True})


def student_course_ids(user):
    return set(StudentCourseEnrolment.objects.filter(student=user, is_active=True).values_list("course_id", flat=True))


def lecturer_course_ids(user):
    return set(LecturerCourseAssignment.objects.filter(lecturer=user, is_active=True).values_list("course_id", flat=True))


def can_view_topic(user, topic: DiscussionTopic):
    if is_admin(user) or is_officer(user):
        return True
    if topic.status == DiscussionTopic.Status.DRAFT:
        return topic.created_by_id == user.id or is_admin(user)
    if topic.status == DiscussionTopic.Status.ARCHIVED:
        if is_admin(user) or is_officer(user):
            return True
        if is_lecturer(user) and topic.course_id and topic.course_id in lecturer_course_ids(user):
            return True
        return topic.created_by_id == user.id
    if topic.is_university_wide or topic.course_id is None:
        return user.is_authenticated
    if is_lecturer(user):
        return topic.course_id in lecturer_course_ids(user) or topic.created_by_id == user.id
    if is_student(user):
        return topic.course_id in student_course_ids(user)
    return False


def can_create_topic(user, *, course=None, is_university_wide=False, topic_type="DISCUSSION"):
    if is_admin(user) or is_officer(user):
        return True
    if is_university_wide:
        return False
    if topic_type == DiscussionTopic.TopicType.ANNOUNCEMENT:
        # lecturers can create course announcements for assigned courses; admins/officers already allowed
        if is_lecturer(user) and course and course.id in lecturer_course_ids(user):
            return True
        return False
    if is_lecturer(user):
        return course and course.id in lecturer_course_ids(user)
    if is_student(user):
        return course and course.id in student_course_ids(user)
    return False


def can_post_in_topic(user, topic: DiscussionTopic):
    if not can_view_topic(user, topic):
        return False
    if topic.status in {DiscussionTopic.Status.CLOSED, DiscussionTopic.Status.ARCHIVED}:
        return is_admin(user) or is_officer(user)
    if topic.is_locked:
        return is_admin(user) or is_officer(user) or (is_lecturer(user) and topic.course_id in lecturer_course_ids(user))
    return True


def can_moderate_topic(user, topic: DiscussionTopic):
    if is_admin(user) or is_officer(user):
        return True
    if is_lecturer(user) and topic.course_id and topic.course_id in lecturer_course_ids(user):
        return True
    return False


def can_moderate_post(user, post: DiscussionPost):
    return can_moderate_topic(user, post.topic)


def validate_attachment(uploaded_file):
    name = getattr(uploaded_file, "name", "")
    ext = os.path.splitext(name)[1].lower()
    size = getattr(uploaded_file, "size", 0)
    ctype = getattr(uploaded_file, "content_type", "") or "application/octet-stream"
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(f"Unsupported file extension '{ext}'.")
    if ext in {".exe", ".bat", ".sh", ".cmd", ".js"}:
        raise ValidationError("Executable files are not allowed.")
    if ctype not in ALLOWED_MIME_TYPES and ctype != "application/octet-stream":
        raise ValidationError(f"Unsupported file type '{ctype}'.")
    if size <= 0 or size > MAX_FILE_SIZE:
        raise ValidationError("Invalid file size.")
    return ext.lstrip('.'), ctype, size


def post_depth(parent):
    if not parent:
        return 0
    depth = 1
    cur = parent
    while cur.parent_post_id:
        depth += 1
        cur = cur.parent_post
    return depth


def create_post(*, topic, author, content, parent_post=None):
    if not can_post_in_topic(author, topic):
        raise PermissionDenied("Not allowed to post in this topic.")
    if parent_post and parent_post.topic_id != topic.id:
        raise ValidationError("Parent post must belong to same topic.")
    if parent_post and post_depth(parent_post) >= MAX_THREAD_DEPTH:
        raise ValidationError("Thread depth limit exceeded (max 2 reply levels).")
    post = DiscussionPost(topic=topic, parent_post=parent_post, author=author, content=content)
    post.full_clean()
    post.save()
    # notifications
    recipients = set()
    if topic.created_by_id != author.id:
        recipients.add(topic.created_by_id)
    if parent_post and parent_post.author_id != author.id:
        recipients.add(parent_post.author_id)
    # notify topic author for lecturer response to student question
    if recipients:
        title = f"New reply: {topic.title[:80]}"
        msg = f"There is a new reply in '{topic.title}'."
        def _do():
            safe_notify(
                recipient_ids=list(recipients), title=title, message=msg,
                category="ACADEMIC", notification_type="FORUM_REPLY",
                related_object_type="discussion_topic", related_object_id=topic.id,
                event_key_prefix=f"forum:post:{post.id}:reply",
                metadata={"topic_id": topic.id, "post_id": post.id}
            )
        transaction.on_commit(_do)
    return post


def moderate_post(*, post, actor, action, reason="", new_status=None):
    if not can_moderate_post(actor, post):
        raise PermissionDenied("Not allowed to moderate this post.")
    if new_status:
        post.status = new_status
        post.save(update_fields=["status", "updated_at", "edited_at"])
    DiscussionModerationHistory.objects.create(post=post, topic=post.topic, actor=actor, action=action, reason=reason or "")
    if post.author_id != actor.id:
        safe_notify(
            recipient_ids=[post.author_id],
            title="Forum moderation action",
            message=f"A moderation action was applied to your post in '{post.topic.title}'.",
            category="SYSTEM", notification_type="FORUM_MODERATION",
            related_object_type="discussion_post", related_object_id=post.id,
            event_key_prefix=f"forum:moderation:{post.id}:{action}:{timezone.now().isoformat()}",
        )
    return post


def moderate_topic(*, topic, actor, action, reason="", **updates):
    if not can_moderate_topic(actor, topic):
        raise PermissionDenied("Not allowed to moderate this topic.")
    for k, v in updates.items():
        setattr(topic, k, v)
    topic.save()
    DiscussionModerationHistory.objects.create(topic=topic, actor=actor, action=action, reason=reason or "")
    return topic
