import os
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment, LecturerCourseAssignment
from notifications.services import safe_notify
from .models import (
    LearningMaterial, MaterialCategory, MaterialCourse, MaterialAttachment,
    MaterialApprovalHistory, MaterialAccessLog
)

ALLOWED_EXTENSIONS = {".pdf", ".ppt", ".pptx", ".doc", ".docx", ".txt"}
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
}
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB

REQUIRED_CATEGORIES = [
    "Past Papers",
    "Textbooks",
    "Researches",
    "PowerPoint presentations",
    "PDF Documents",
]


def is_admin(user):
    return has_role(user, {"ADMIN"}) or getattr(user, "is_superuser", False)


def is_officer(user):
    return has_role(user, {"OFFICER"})


def is_lecturer(user):
    return has_role(user, {"LECTURER"})


def is_student(user):
    return has_role(user, {"STUDENT"})


def can_manage_library(user):
    return is_admin(user) or is_officer(user) or is_lecturer(user)


def can_review_library(user):
    # approval/publish authority; admin/officer (and can extend later). keep controlled.
    return is_admin(user) or is_officer(user)


def ensure_default_categories():
    for name in REQUIRED_CATEGORIES:
        MaterialCategory.objects.get_or_create(name=name, defaults={"is_active": True})


def validate_attachment_file(uploaded_file):
    name = getattr(uploaded_file, "name", "")
    ext = os.path.splitext(name)[1].lower()
    size = getattr(uploaded_file, "size", 0)
    content_type = getattr(uploaded_file, "content_type", "") or ""
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}")
    if content_type and content_type not in ALLOWED_MIME_TYPES:
        # some browsers send octet-stream for ppt etc; allow if extension is allowed
        if content_type != "application/octet-stream":
            raise ValidationError(f"Unsupported MIME type '{content_type}'.")
    if size <= 0:
        raise ValidationError("Uploaded file is empty.")
    if size > MAX_FILE_SIZE:
        raise ValidationError(f"File exceeds max size of {MAX_FILE_SIZE // (1024*1024)}MB.")
    # basic content sniff
    pos = uploaded_file.tell()
    head = uploaded_file.read(8)
    uploaded_file.seek(pos)
    if ext == ".pdf" and not head.startswith(b"%PDF"):
        raise ValidationError("PDF file content is invalid.")
    if ext in {".pptx", ".docx"} and not head.startswith(b"PK"):
        raise ValidationError("Office document content is invalid.")
    return ext.lstrip("."), content_type or "application/octet-stream", size


def lecturer_course_ids(user):
    return set(LecturerCourseAssignment.objects.filter(lecturer=user, is_active=True).values_list("course_id", flat=True))


def student_entitled_course_ids(user):
    return set(StudentCourseEnrolment.objects.filter(student=user, is_active=True).values_list("course_id", flat=True))


def user_can_access_material_course(user, material, course_id):
    if course_id is None:
        return False
    course_id = int(course_id)
    if not material.material_courses.filter(course_id=course_id).exists():
        return False
    if is_admin(user) or is_officer(user):
        return True
    if is_lecturer(user):
        return material.uploaded_by_id == user.id or course_id in lecturer_course_ids(user)
    if is_student(user):
        if material.status != LearningMaterial.Status.PUBLISHED:
            return False
        return course_id in student_entitled_course_ids(user)
    return False


def user_can_view_material(user, material):
    if is_admin(user) or is_officer(user):
        return True
    if is_lecturer(user):
        if material.uploaded_by_id == user.id:
            return True
        assigned = lecturer_course_ids(user)
        return material.material_courses.filter(course_id__in=assigned).exists()
    if is_student(user):
        if material.status != LearningMaterial.Status.PUBLISHED:
            return False
        entitled = student_entitled_course_ids(user)
        return material.material_courses.filter(course_id__in=entitled).exists()
    return False


def record_history(material, actor, action, from_status, to_status, reason=""):
    MaterialApprovalHistory.objects.create(
        material=material, actor=actor, action=action,
        from_status=from_status or "", to_status=to_status or "", reason=reason or ""
    )


def _notify(material, recipient_ids, title, message, event_key_prefix, notification_type="LIBRARY"):
    if not recipient_ids:
        return
    safe_notify(
        recipient_ids=recipient_ids,
        title=title,
        message=message,
        category="ACADEMIC",
        notification_type=notification_type,
        related_object_type="learning_material",
        related_object_id=material.id,
        event_key_prefix=event_key_prefix,
        metadata={"material_id": material.id, "status": material.status},
    )


def _transition(material, actor, action, to_status, reason="", **updates):
    allowed = {
        "SUBMIT": {LearningMaterial.Status.DRAFT, LearningMaterial.Status.REJECTED, LearningMaterial.Status.UNPUBLISHED},
        "APPROVE": {LearningMaterial.Status.PENDING_APPROVAL},
        "REJECT": {LearningMaterial.Status.PENDING_APPROVAL},
        "PUBLISH": {LearningMaterial.Status.APPROVED, LearningMaterial.Status.UNPUBLISHED},
        "UNPUBLISH": {LearningMaterial.Status.PUBLISHED},
        "ARCHIVE": {LearningMaterial.Status.DRAFT, LearningMaterial.Status.REJECTED, LearningMaterial.Status.APPROVED, LearningMaterial.Status.PUBLISHED, LearningMaterial.Status.UNPUBLISHED},
    }
    if material.status not in allowed.get(action, set()):
        raise ValidationError(f"Cannot {action.lower()} material from status {material.status}.")
    from_status = material.status
    material.status = to_status
    for k, v in updates.items():
        setattr(material, k, v)
    material.save()
    record_history(material, actor, action, from_status, to_status, reason)
    return material


@transaction.atomic
def submit_material(material, actor, reason=""):
    if not (is_admin(actor) or is_officer(actor) or (is_lecturer(actor) and material.uploaded_by_id == actor.id)):
        raise PermissionDenied("Not allowed to submit this material.")
    if not material.attachments.filter(is_active=True).exists():
        raise ValidationError("At least one active attachment is required before submission.")
    if not material.material_courses.exists():
        raise ValidationError("At least one course mapping is required before submission.")
    _transition(material, actor, "SUBMIT", LearningMaterial.Status.PENDING_APPROVAL, reason, submitted_at=timezone.now(), rejection_reason="")
    # notify reviewers (admins/officers)
    from accounts.models import User
    reviewer_ids = list(User.objects.filter(user_roles__role__code__in=["ADMIN","OFFICER"], user_roles__role__is_active=True, is_active=True).distinct().values_list("id", flat=True))
    reviewer_ids = [i for i in reviewer_ids if i != actor.id]
    def _do():
        _notify(material, reviewer_ids, "Learning material pending approval", f"'{material.title}' was submitted for approval.", f"library:submitted:{material.id}:{material.updated_at.isoformat()}")
    transaction.on_commit(_do)
    return material


@transaction.atomic
def review_material(material, actor, approve, reason=""):
    if not can_review_library(actor):
        raise PermissionDenied("Not allowed to review materials.")
    if approve:
        _transition(material, actor, "APPROVE", LearningMaterial.Status.APPROVED, reason, approved_by=actor, approved_at=timezone.now(), rejection_reason="")
        msg = f"'{material.title}' was approved."
        key = f"library:approved:{material.id}:{material.updated_at.isoformat()}"
    else:
        if not reason:
            raise ValidationError("Rejection reason is required.")
        _transition(material, actor, "REJECT", LearningMaterial.Status.REJECTED, reason, rejected_at=timezone.now(), rejection_reason=reason)
        msg = f"'{material.title}' was rejected. Reason: {reason}"
        key = f"library:rejected:{material.id}:{material.updated_at.isoformat()}"
    transaction.on_commit(lambda: _notify(material, [material.uploaded_by_id], "Learning material review update", msg, key))
    return material


@transaction.atomic
def publish_material(material, actor, reason=""):
    if not can_review_library(actor):
        raise PermissionDenied("Not allowed to publish materials.")
    _transition(material, actor, "PUBLISH", LearningMaterial.Status.PUBLISHED, reason, published_at=timezone.now())
    # notify entitled students
    entitled = list(StudentCourseEnrolment.objects.filter(course__in=material.material_courses.values_list("course_id", flat=True), is_active=True).values_list("student_id", flat=True).distinct())
    def _do():
        _notify(material, entitled, "New learning material published", f"'{material.title}' is now available for your course.", f"library:published:{material.id}:{material.updated_at.isoformat()}")
        _notify(material, [material.uploaded_by_id], "Learning material published", f"'{material.title}' was published.", f"library:published-owner:{material.id}:{material.updated_at.isoformat()}")
    transaction.on_commit(_do)
    return material


@transaction.atomic
def unpublish_material(material, actor, reason=""):
    if not can_review_library(actor):
        raise PermissionDenied("Not allowed to unpublish materials.")
    _transition(material, actor, "UNPUBLISH", LearningMaterial.Status.UNPUBLISHED, reason)
    return material


@transaction.atomic
def archive_material(material, actor, reason=""):
    if not (is_admin(actor) or is_officer(actor) or (is_lecturer(actor) and material.uploaded_by_id == actor.id)):
        raise PermissionDenied("Not allowed to archive this material.")
    _transition(material, actor, "ARCHIVE", LearningMaterial.Status.ARCHIVED, reason)
    return material


def log_access(material, attachment, user, course=None, action="VIEW"):
    try:
        MaterialAccessLog.objects.create(material=material, attachment=attachment, user=user, course_id=course.id if course else None, action=action)
    except Exception:
        pass
