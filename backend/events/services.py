from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from accounts.permissions import has_role
from notifications.services import safe_notify
from .models import EventCategory, UniversityEvent, EventRegistration, EventAttendance, EventHistory

DEFAULT_CATEGORIES = ["Academic","Social","Religious","Sports","Seminar","Workshop","Orientation","Career","Health","Other"]

def is_admin(u): return has_role(u,{"ADMIN"}) or getattr(u,"is_superuser",False)
def is_officer(u): return has_role(u,{"OFFICER"})
def is_staffish(u): return has_role(u,{"ADMIN","OFFICER","LECTURER"}) or getattr(u,"is_superuser",False)
def can_manage(u): return is_admin(u) or is_officer(u)

def ensure_default_event_categories():
    for n in DEFAULT_CATEGORIES: EventCategory.objects.get_or_create(name=n)

def visible_events_qs(user):
    qs = UniversityEvent.objects.select_related("category","organizer","campus","target_class_group","created_by").all()
    if can_manage(user) or is_admin(user): return qs
    # staff/lecturer see published staff/university/specific? keep simple
    now = timezone.now()
    base = qs.filter(publication_status__in=[UniversityEvent.Status.PUBLISHED, UniversityEvent.Status.COMPLETED, UniversityEvent.Status.CANCELLED])
    if has_role(user,{"STUDENT"}):
        profile = getattr(user, "student_profile", None)
        class_group_id = getattr(profile, "class_group_id", None)
        return base.filter(Q(visibility__in=[UniversityEvent.Visibility.UNIVERSITY_WIDE, UniversityEvent.Visibility.STUDENTS]) | Q(visibility=UniversityEvent.Visibility.SPECIFIC_AUDIENCE, target_class_group_id=class_group_id))
    # lecturers/officers/admin-like staff
    return base.filter(Q(visibility__in=[UniversityEvent.Visibility.UNIVERSITY_WIDE, UniversityEvent.Visibility.STAFF]) | Q(visibility=UniversityEvent.Visibility.SPECIFIC_AUDIENCE))

def record(event, actor, action, prev, new, reason=""):
    EventHistory.objects.create(event=event, actor=actor, action=action, previous_status=prev or "", new_status=new or "", reason=reason or "")

@transaction.atomic
def submit_event(event, actor):
    if not (can_manage(actor) or event.organizer_id==actor.id): raise PermissionDenied("Not allowed.")
    if event.publication_status != UniversityEvent.Status.DRAFT: raise ValidationError("Only draft events can be submitted.")
    prev=event.publication_status; event.publication_status=UniversityEvent.Status.PENDING_APPROVAL; event.save(); record(event,actor,"SUBMIT",prev,event.publication_status); return event

@transaction.atomic
def review_event(event, actor, approve, reason=""):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if event.publication_status != UniversityEvent.Status.PENDING_APPROVAL: raise ValidationError("Only pending events can be reviewed.")
    prev=event.publication_status
    if approve:
        event.publication_status=UniversityEvent.Status.PUBLISHED; event.approved_by=actor; event.approved_at=timezone.now(); event.save(); record(event,actor,"APPROVE",prev,event.publication_status,reason)
    else:
        if not reason: raise ValidationError("Rejection reason is required.")
        event.publication_status=UniversityEvent.Status.DRAFT; event.save(); record(event,actor,"REJECT",prev,event.publication_status,reason)
    return event

@transaction.atomic
def publish_event(event, actor):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if event.publication_status not in {UniversityEvent.Status.DRAFT, UniversityEvent.Status.PENDING_APPROVAL}:
        raise ValidationError("Cannot publish from current status.")
    prev=event.publication_status; event.publication_status=UniversityEvent.Status.PUBLISHED; event.approved_by=event.approved_by or actor; event.approved_at=event.approved_at or timezone.now(); event.save(); record(event,actor,"PUBLISH",prev,event.publication_status); return event

@transaction.atomic
def cancel_event(event, actor, reason=""):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if event.publication_status not in {UniversityEvent.Status.PUBLISHED, UniversityEvent.Status.PENDING_APPROVAL, UniversityEvent.Status.DRAFT}:
        raise ValidationError("Cannot cancel from current status.")
    if not reason: raise ValidationError("Reason is required.")
    prev=event.publication_status; event.publication_status=UniversityEvent.Status.CANCELLED; event.save(); record(event,actor,"CANCEL",prev,event.publication_status,reason); return event

@transaction.atomic
def complete_event(event, actor):
    if not can_manage(actor): raise PermissionDenied("Not allowed.")
    if event.publication_status != UniversityEvent.Status.PUBLISHED: raise ValidationError("Only published events can be completed.")
    prev=event.publication_status; event.publication_status=UniversityEvent.Status.COMPLETED; event.save(); record(event,actor,"COMPLETE",prev,event.publication_status); return event

@transaction.atomic
def register_for_event(event, user):
    if event.publication_status != UniversityEvent.Status.PUBLISHED: raise ValidationError("Event is not open for registration.")
    if not event.registration_required: raise ValidationError("Registration is not required for this event.")
    now=timezone.now()
    if event.registration_deadline and now > event.registration_deadline: raise ValidationError("Registration deadline has passed.")
    if event.end_datetime < now: raise ValidationError("Event has ended.")
    # visibility
    if not visible_events_qs(user).filter(pk=event.pk).exists(): raise PermissionDenied("Not allowed.")
    active_count = event.registrations.filter(registration_status=EventRegistration.Status.REGISTERED).count()
    if event.capacity and active_count >= event.capacity: raise ValidationError("Event is full.")
    reg, created = EventRegistration.objects.get_or_create(event=event, user=user, defaults={"registration_status":EventRegistration.Status.REGISTERED})
    if not created:
        if reg.registration_status == EventRegistration.Status.REGISTERED:
            raise ValidationError("Already registered.")
        reg.registration_status=EventRegistration.Status.REGISTERED; reg.cancelled_at=None; reg.save()
    return reg

@transaction.atomic
def cancel_registration(event, user):
    reg = EventRegistration.objects.filter(event=event, user=user).first()
    if not reg or reg.registration_status != EventRegistration.Status.REGISTERED: raise ValidationError("Active registration not found.")
    reg.registration_status=EventRegistration.Status.CANCELLED; reg.cancelled_at=timezone.now(); reg.save(); return reg
