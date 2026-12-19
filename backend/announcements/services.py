import os
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from accounts.permissions import has_role
from notifications.services import safe_notify
from notifications.models import Notification
from .models import AnnouncementCategory, Announcement, AnnouncementHistory, AnnouncementReadReceipt, AnnouncementAttachment

ALLOWED_EXTENSIONS={".pdf",".doc",".docx",".png",".jpg",".jpeg"}
MAX_FILE_SIZE=10*1024*1024
DEFAULT_CATEGORIES=["General","Academic","Examination","Finance","Accommodation","Health","IT Services","Library","Events","Emergency"]

def is_admin(u): return has_role(u,{"ADMIN"}) or getattr(u,"is_superuser",False)
def is_officer(u): return has_role(u,{"OFFICER"})
def can_manage(u): return is_admin(u) or is_officer(u)

def ensure_default_categories():
    for n in DEFAULT_CATEGORIES: AnnouncementCategory.objects.get_or_create(name=n)

def visible_announcements_qs(user):
    ensure_default_categories()
    now=timezone.now()
    qs=Announcement.objects.select_related("category","created_by","target_class_group").prefetch_related("attachments")
    if can_manage(user): return qs
    base=qs.filter(publication_status=Announcement.Status.PUBLISHED).filter(Q(publish_at__isnull=True)|Q(publish_at__lte=now)).filter(Q(expiry_at__isnull=True)|Q(expiry_at__gt=now))
    if has_role(user,{"STUDENT"}):
        profile=getattr(user,"student_profile",None); cg=getattr(profile,"class_group_id",None)
        return base.filter(Q(target_audience__in=[Announcement.Visibility.ALL,Announcement.Visibility.STUDENTS])|Q(target_audience=Announcement.Visibility.SPECIFIC,target_class_group_id=cg))
    if has_role(user,{"LECTURER"}):
        return base.filter(target_audience__in=[Announcement.Visibility.ALL,Announcement.Visibility.LECTURERS])
    if has_role(user,{"OFFICER"}):
        return base.filter(target_audience__in=[Announcement.Visibility.ALL,Announcement.Visibility.OFFICERS])
    return base.filter(target_audience=Announcement.Visibility.ALL)

def record(ann, actor, action, prev, new, reason=""):
    AnnouncementHistory.objects.create(announcement=ann, actor=actor, action=action, previous_status=prev or "", new_status=new or "", reason=reason or "")

def validate_attachment(f):
    ext=os.path.splitext(getattr(f,'name',''))[1].lower()
    if ext not in ALLOWED_EXTENSIONS: raise ValidationError("Unsupported attachment type.")
    if getattr(f,'size',0) <=0 or getattr(f,'size',0) > MAX_FILE_SIZE: raise ValidationError("Invalid attachment size.")
    return ext

@transaction.atomic
def submit_announcement(ann, actor):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if ann.publication_status != Announcement.Status.DRAFT: raise ValidationError("Only draft announcements can be submitted.")
    prev=ann.publication_status; ann.publication_status=Announcement.Status.PENDING_APPROVAL; ann.save(); record(ann,actor,"SUBMIT",prev,ann.publication_status); return ann

@transaction.atomic
def approve_announcement(ann, actor, approve, reason=""):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if ann.publication_status != Announcement.Status.PENDING_APPROVAL: raise ValidationError("Only pending announcements can be reviewed.")
    prev=ann.publication_status
    if approve:
        ann.publication_status=Announcement.Status.PUBLISHED; ann.approved_by=actor; ann.published_at=ann.published_at or timezone.now(); ann.publish_at=ann.publish_at or timezone.now(); ann.save(); record(ann,actor,"APPROVE_PUBLISH",prev,ann.publication_status,reason)
        _notify_published(ann, actor)
    else:
        if not reason: raise ValidationError("Rejection reason is required.")
        ann.publication_status=Announcement.Status.DRAFT; ann.save(); record(ann,actor,"REJECT",prev,ann.publication_status,reason)
    return ann

@transaction.atomic
def publish_announcement(ann, actor):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if ann.publication_status not in {Announcement.Status.DRAFT, Announcement.Status.PENDING_APPROVAL}: raise ValidationError("Cannot publish from current status.")
    prev=ann.publication_status; ann.publication_status=Announcement.Status.PUBLISHED; ann.approved_by=ann.approved_by or actor; ann.published_at=ann.published_at or timezone.now(); ann.publish_at=ann.publish_at or timezone.now(); ann.save(); record(ann,actor,"PUBLISH",prev,ann.publication_status)
    _notify_published(ann, actor)
    return ann

@transaction.atomic
def archive_announcement(ann, actor, reason=""):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    prev=ann.publication_status; ann.publication_status=Announcement.Status.ARCHIVED; ann.save(); record(ann,actor,"ARCHIVE",prev,ann.publication_status,reason); return ann


def _notify_published(ann, actor):
    # in-app only, best-effort; audience resolved simply.
    from accounts.models import User
    qs=User.objects.filter(is_active=True)
    if ann.target_audience==Announcement.Visibility.STUDENTS:
        qs=qs.filter(user_roles__role__code="STUDENT")
    elif ann.target_audience==Announcement.Visibility.LECTURERS:
        qs=qs.filter(user_roles__role__code="LECTURER")
    elif ann.target_audience==Announcement.Visibility.OFFICERS:
        qs=qs.filter(user_roles__role__code="OFFICER")
    elif ann.target_audience==Announcement.Visibility.SPECIFIC and ann.target_class_group_id:
        qs=qs.filter(student_profile__class_group_id=ann.target_class_group_id)
    # ALL => all active users
    ids=list(qs.values_list("id", flat=True).distinct())
    if not ids: return
    safe_notify(
        recipient_ids=ids,
        title=f"Announcement: {ann.title}"[:200],
        message=ann.content[:500],
        category=Notification.Category.ANNOUNCEMENT,
        notification_type="ANNOUNCEMENT_PUBLISHED",
        related_object_type="Announcement",
        related_object_id=ann.id,
        event_key_prefix=f"announcement:{ann.id}:published",
        delivery_channel=Notification.Channel.IN_APP,
        metadata={"announcement_id":ann.id, "priority":ann.priority},
    )

def mark_read(ann, user):
    obj, _ = AnnouncementReadReceipt.objects.get_or_create(announcement=ann, user=user)
    return obj
