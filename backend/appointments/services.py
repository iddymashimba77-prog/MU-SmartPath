from datetime import datetime, timedelta
from django.db import transaction
from django.db.models import Max
from django.utils import timezone
from django.core.exceptions import ValidationError
from accounts.permissions import has_role
from leadership.models import ClassRepresentativeAssignment
from academics.models import StudentCourseEnrolment
from .models import (
    StaffAvailability, AvailabilityException, AppointmentSlot,
    Appointment, AppointmentHistory, QueueEntry
)

APPT_TRANSITIONS = {
    Appointment.Status.REQUESTED: {Appointment.Status.CR_REVIEW, Appointment.Status.REJECTED, Appointment.Status.CANCELLED},
    Appointment.Status.CR_REVIEW: {Appointment.Status.FORWARDED_TO_STAFF, Appointment.Status.REJECTED, Appointment.Status.CANCELLED},
    Appointment.Status.FORWARDED_TO_STAFF: {Appointment.Status.APPROVED, Appointment.Status.ASSIGNED, Appointment.Status.REJECTED, Appointment.Status.CANCELLED},
    Appointment.Status.APPROVED: {Appointment.Status.CONFIRMED, Appointment.Status.ASSIGNED, Appointment.Status.CANCELLED, Appointment.Status.REJECTED},
    Appointment.Status.ASSIGNED: {Appointment.Status.CONFIRMED, Appointment.Status.CANCELLED, Appointment.Status.NO_SHOW, Appointment.Status.COMPLETED},
    Appointment.Status.CONFIRMED: {Appointment.Status.COMPLETED, Appointment.Status.CANCELLED, Appointment.Status.NO_SHOW},
}

QUEUE_TRANSITIONS = {
    QueueEntry.Status.WAITING: {QueueEntry.Status.CALLED, QueueEntry.Status.CANCELLED, QueueEntry.Status.NO_SHOW, QueueEntry.Status.SKIPPED},
    QueueEntry.Status.CALLED: {QueueEntry.Status.SERVING, QueueEntry.Status.NO_SHOW, QueueEntry.Status.SKIPPED, QueueEntry.Status.WAITING},
    QueueEntry.Status.SERVING: {QueueEntry.Status.COMPLETED, QueueEntry.Status.NO_SHOW},
    QueueEntry.Status.SKIPPED: {QueueEntry.Status.CALLED, QueueEntry.Status.CANCELLED, QueueEntry.Status.NO_SHOW},
}


def is_admin(user):
    return has_role(user, {"ADMIN"}) or user.is_superuser


def is_staff_user(user):
    return has_role(user, {"LECTURER", "OFFICER", "ADMIN"}) or user.is_superuser


def get_active_cr_for_student(student, class_group=None, academic_period=None):
    profile = getattr(student, "student_profile", None)
    cg = class_group or (profile.class_group if profile else None)
    if not cg:
        # try enrolment
        enrol = StudentCourseEnrolment.objects.filter(student=student, is_active=True).order_by("-enrolled_at").first()
        if not enrol:
            return None, None, None
        cg = enrol.class_group
        academic_period = academic_period or enrol.academic_period
    if not academic_period:
        # use class group period
        academic_period = cg.academic_period
    cr = ClassRepresentativeAssignment.objects.filter(class_group=cg, academic_period=academic_period, is_active=True).select_related("user").first()
    return cr, cg, academic_period


def record_appointment_history(appt, actor, action, previous_status="", new_status="", note=""):
    AppointmentHistory.objects.create(
        appointment=appt, actor=actor, action=action,
        previous_status=previous_status, new_status=new_status or appt.status, note=note
    )


def transition_appointment(appt, actor, new_status, action, note=""):
    old = appt.status
    allowed = APPT_TRANSITIONS.get(old, set())
    if new_status not in allowed:
        raise ValidationError(f"Invalid appointment transition: {old} -> {new_status}")
    appt.status = new_status
    now = timezone.now()
    if new_status == Appointment.Status.CONFIRMED:
        appt.confirmed_at = now
    if new_status == Appointment.Status.CANCELLED:
        appt.cancelled_at = now
        appt.cancelled_by = actor
    if new_status == Appointment.Status.COMPLETED:
        appt.completed_at = now
    appt.save()
    record_appointment_history(appt, actor, action, old, new_status, note)
    _notify_appointment_transition(appt, actor, old, new_status, note)
    return appt


def _notify_appointment_transition(appt, actor, old_status, new_status, note=""):
    try:
        from notifications.services import safe_notify
        from notifications.models import Notification
    except Exception:
        return
    recipients = set()
    # student sees own appointment updates
    if appt.student_id:
        recipients.add(appt.student_id)
    # CR sees routing/decision updates
    if appt.routed_through_cr_id and new_status in {
        appt.Status.REQUESTED, appt.Status.CR_REVIEW, appt.Status.FORWARDED_TO_STAFF,
        appt.Status.APPROVED, appt.Status.REJECTED, appt.Status.CONFIRMED, appt.Status.CANCELLED
    }:
        recipients.add(appt.routed_through_cr_id)
    # staff sees only after forwarded/assigned/confirmed/cancelled/no_show/completed
    if appt.staff_id and new_status in {
        appt.Status.FORWARDED_TO_STAFF, appt.Status.APPROVED, appt.Status.ASSIGNED,
        appt.Status.CONFIRMED, appt.Status.CANCELLED, appt.Status.NO_SHOW, appt.Status.COMPLETED
    }:
        recipients.add(appt.staff_id)

    title = f"Appointment update: {appt.get_status_display()}"
    msg = f"Appointment #{appt.id} status changed from {old_status} to {new_status}."
    if note:
        msg += f" Note: {note}"

    def send():
        safe_notify(
            recipient_ids=list(recipients),
            title=title,
            message=msg,
            category=Notification.Category.APPOINTMENT,
            notification_type="APPOINTMENT_STATUS",
            related_object_type="appointment",
            related_object_id=appt.id,
            event_key_prefix=f"appointment:{appt.id}:{old_status}:{new_status}",
        )
    try:
        transaction.on_commit(send)
    except Exception:
        send()


def generate_slots_for_availability(availability, start_date, end_date):
    """Generate slots for a date range (inclusive). Idempotent via unique constraint."""
    created = []
    if start_date > end_date:
        return created
    cur = start_date
    while cur <= end_date:
        matches = False
        if availability.date:
            matches = cur == availability.date
        elif availability.day_of_week is not None:
            matches = cur.weekday() == int(availability.day_of_week)
        if matches and availability.is_active:
            # skip full-day exceptions
            if AvailabilityException.objects.filter(staff=availability.staff, date=cur, is_full_day=True).exists():
                cur += timedelta(days=1)
                continue
            start_dt = datetime.combine(cur, availability.start_time)
            end_dt = datetime.combine(cur, availability.end_time)
            delta = timedelta(minutes=availability.slot_duration_minutes)
            t = start_dt
            while t + delta <= end_dt:
                s_time = t.time()
                e_time = (t + delta).time()
                # skip partial exceptions
                blocked = AvailabilityException.objects.filter(
                    staff=availability.staff, date=cur, is_full_day=False,
                    start_time__lt=e_time, end_time__gt=s_time
                ).exists()
                if not blocked:
                    slot, was_created = AppointmentSlot.objects.get_or_create(
                        staff=availability.staff, date=cur, start_time=s_time, end_time=e_time,
                        defaults={
                            "availability": availability,
                            "capacity": availability.max_appointments_per_slot,
                            "status": AppointmentSlot.Status.AVAILABLE,
                        }
                    )
                    if was_created:
                        created.append(slot)
                t += delta
        cur += timedelta(days=1)
    return created


def ensure_slot_bookable(slot, when=None):
    when = when or timezone.now()
    slot_dt = timezone.make_aware(datetime.combine(slot.date, slot.start_time)) if timezone.is_naive(datetime.combine(slot.date, slot.start_time)) else datetime.combine(slot.date, slot.start_time)
    # compare safely
    slot_start = timezone.make_aware(datetime.combine(slot.date, slot.start_time), timezone.get_current_timezone()) if timezone.is_naive(datetime.combine(slot.date, slot.start_time)) else datetime.combine(slot.date, slot.start_time)
    if slot_start <= when:
        raise ValidationError("Cannot book a past slot.")
    if slot.status != AppointmentSlot.Status.AVAILABLE:
        raise ValidationError("Slot is not available.")
    if slot.booked_count >= slot.capacity:
        raise ValidationError("Slot is fully booked.")
    # check exceptions
    if AvailabilityException.objects.filter(staff=slot.staff, date=slot.date, is_full_day=True).exists():
        raise ValidationError("Staff is unavailable on this date.")
    if AvailabilityException.objects.filter(staff=slot.staff, date=slot.date, is_full_day=False, start_time__lt=slot.end_time, end_time__gt=slot.start_time).exists():
        raise ValidationError("Slot falls within an unavailable period.")


def book_slot_for_appointment(appt, slot, actor):
    with transaction.atomic():
        locked_slot = AppointmentSlot.objects.select_for_update().get(pk=slot.pk)
        locked_appt = Appointment.objects.select_for_update().get(pk=appt.pk)
        ensure_slot_bookable(locked_slot)
        # prevent student double-booking same slot
        if Appointment.objects.filter(student=locked_appt.student, slot=locked_slot, status__in=[
            Appointment.Status.APPROVED, Appointment.Status.ASSIGNED, Appointment.Status.CONFIRMED
        ]).exclude(pk=locked_appt.pk).exists():
            raise ValidationError("Student already has an appointment for this slot.")
        locked_appt.slot = locked_slot
        locked_appt.appointment_date = locked_slot.date
        locked_appt.start_time = locked_slot.start_time
        locked_appt.end_time = locked_slot.end_time
        locked_appt.location = locked_appt.location or locked_slot.availability.location
        locked_appt.meeting_method = locked_appt.meeting_method or locked_slot.availability.meeting_method
        locked_slot.booked_count += 1
        if locked_slot.booked_count >= locked_slot.capacity:
            locked_slot.status = AppointmentSlot.Status.BOOKED
        locked_slot.save()
        locked_appt.save()
        record_appointment_history(locked_appt, actor, "SLOT_BOOKED", locked_appt.status, locked_appt.status, f"Slot {locked_slot.id} booked.")
        return locked_appt


def release_slot(appt, actor, note="Slot released"):
    if not appt.slot_id:
        return
    with transaction.atomic():
        slot = AppointmentSlot.objects.select_for_update().get(pk=appt.slot_id)
        if slot.booked_count > 0:
            slot.booked_count -= 1
        if slot.status in [AppointmentSlot.Status.BOOKED, AppointmentSlot.Status.RESERVED] and slot.booked_count < slot.capacity:
            slot.status = AppointmentSlot.Status.AVAILABLE
        slot.save()
        record_appointment_history(appt, actor, "SLOT_RELEASED", appt.status, appt.status, note)


def next_queue_number(staff, service_date):
    # must be called inside transaction with locking strategy
    last = QueueEntry.objects.filter(staff=staff, service_date=service_date).aggregate(m=Max("queue_number"))["m"]
    return (last or 0) + 1


def transition_queue(entry, actor, new_status, note=""):
    old = entry.status
    allowed = QUEUE_TRANSITIONS.get(old, set())
    if new_status not in allowed:
        raise ValidationError(f"Invalid queue transition: {old} -> {new_status}")
    now = timezone.now()
    entry.status = new_status
    if new_status == QueueEntry.Status.CALLED:
        entry.called_at = now
    if new_status == QueueEntry.Status.SERVING:
        entry.service_started_at = now
    if new_status == QueueEntry.Status.COMPLETED:
        entry.completed_at = now
    if new_status in (QueueEntry.Status.NO_SHOW, QueueEntry.Status.SKIPPED):
        if new_status == QueueEntry.Status.NO_SHOW:
            entry.no_show_at = now
    if note:
        entry.note = (entry.note + "\n" if entry.note else "") + note
    entry.save()
    _notify_queue_transition(entry, old, new_status)
    return entry


def _notify_queue_transition(entry, old_status, new_status):
    try:
        from notifications.services import safe_notify
        from notifications.models import Notification
    except Exception:
        return
    recipients = []
    if entry.appointment and entry.appointment.student_id:
        recipients.append(entry.appointment.student_id)
    if entry.staff_id:
        recipients.append(entry.staff_id)
    title = f"Queue update: {new_status}"
    msg = f"Queue #{entry.queue_number} ({entry.service_date}) status changed from {old_status} to {new_status}."
    def send():
        safe_notify(
            recipient_ids=recipients,
            title=title,
            message=msg,
            category=Notification.Category.QUEUE,
            notification_type="QUEUE_STATUS",
            related_object_type="queue_entry",
            related_object_id=entry.id,
            event_key_prefix=f"queue:{entry.id}:{old_status}:{new_status}",
        )
    try:
        transaction.on_commit(send)
    except Exception:
        send()
