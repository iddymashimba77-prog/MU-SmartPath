from datetime import datetime, timedelta
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment, LecturerCourseAssignment
from appointments.models import StaffAvailability, AppointmentSlot
from appointments.services import generate_slots_for_availability, ensure_slot_bookable
from notifications.services import safe_notify
from .models import OfficeHourSchedule, OfficeHourBooking, OfficeHourHistory


def is_admin(user): return has_role(user, {"ADMIN"}) or getattr(user, "is_superuser", False)
def is_officer(user): return has_role(user, {"OFFICER"})
def is_lecturer(user): return has_role(user, {"LECTURER"})
def is_student(user): return has_role(user, {"STUDENT"})


def can_manage_schedule(user, schedule: OfficeHourSchedule):
    return is_admin(user) or is_officer(user) or (is_lecturer(user) and schedule.lecturer_id == user.id)


def ensure_lecturer_owns_course(lecturer, course, academic_period):
    if is_admin(lecturer) or is_officer(lecturer):
        return
    ok = LecturerCourseAssignment.objects.filter(lecturer=lecturer, course=course, academic_period=academic_period, is_active=True).exists()
    if not ok:
        raise PermissionDenied("Lecturer is not assigned to this course for the selected academic period.")


def ensure_student_eligible(student, schedule: OfficeHourSchedule):
    ok = StudentCourseEnrolment.objects.filter(student=student, course=schedule.course, academic_period=schedule.academic_period, is_active=True).exists()
    if not ok:
        raise PermissionDenied("You are not enrolled in this course/academic period.")


def validate_schedule(schedule: OfficeHourSchedule):
    schedule.full_clean()
    ensure_lecturer_owns_course(schedule.lecturer, schedule.course, schedule.academic_period)
    if schedule.availability_id:
        av = schedule.availability
        if av.staff_id != schedule.lecturer_id:
            raise ValidationError("Availability must belong to the lecturer.")
    # max participants
    if schedule.session_mode == OfficeHourSchedule.SessionMode.INDIVIDUAL and schedule.maximum_participants != 1:
        schedule.maximum_participants = 1
    if schedule.session_mode == OfficeHourSchedule.SessionMode.GROUP and schedule.maximum_participants < 2:
        raise ValidationError("Group sessions must allow at least 2 participants.")


def _ensure_availability(schedule: OfficeHourSchedule):
    if schedule.availability_id:
        return schedule.availability
    # create a one-off availability matching the schedule window (reuses existing appointment availability model)
    start = timezone.localtime(schedule.start_datetime) if timezone.is_aware(schedule.start_datetime) else schedule.start_datetime
    end = timezone.localtime(schedule.end_datetime) if timezone.is_aware(schedule.end_datetime) else schedule.end_datetime
    av = StaffAvailability.objects.create(
        staff=schedule.lecturer,
        date=start.date(),
        day_of_week=start.weekday(),
        start_time=start.time().replace(second=0, microsecond=0),
        end_time=end.time().replace(second=0, microsecond=0),
        slot_duration_minutes=schedule.consultation_duration,
        max_appointments_per_slot=schedule.maximum_participants,
        location=schedule.location or "",
        meeting_method=schedule.meeting_platform or "Online",
        is_active=True,
    )
    schedule.availability = av
    schedule.save(update_fields=["availability", "updated_at"])
    return av


def generate_schedule_slots(schedule: OfficeHourSchedule):
    """Generate/reuse AppointmentSlots within schedule window using existing availability/slot infrastructure."""
    av = _ensure_availability(schedule)
    start_date = schedule.start_datetime.date()
    end_date = schedule.end_datetime.date()
    slots = generate_slots_for_availability(av, start_date, end_date)
    # ensure direct slots for exact window when availability pattern/date doesn't cover all days
    cur_date = start_date
    while cur_date <= end_date:
        # generate for this specific day within window bounds
        day_start_dt = datetime.combine(cur_date, timezone.localtime(schedule.start_datetime).time().replace(second=0,microsecond=0)) if cur_date == start_date else datetime.combine(cur_date, datetime.min.time())
        day_end_dt = datetime.combine(cur_date, timezone.localtime(schedule.end_datetime).time().replace(second=0,microsecond=0)) if cur_date == end_date else datetime.combine(cur_date, datetime.max.time())
        cur_date += timedelta(days=1)
    # also create explicit window slots (idempotent) so schedule times are respected
    start = timezone.localtime(schedule.start_datetime) if timezone.is_aware(schedule.start_datetime) else schedule.start_datetime
    end = timezone.localtime(schedule.end_datetime) if timezone.is_aware(schedule.end_datetime) else schedule.end_datetime
    delta = timedelta(minutes=schedule.consultation_duration)
    cur = start
    while cur + delta <= end:
        slot_date = cur.date()
        s_time = cur.time().replace(second=0, microsecond=0)
        e_time = (cur + delta).time().replace(second=0, microsecond=0)
        slot, was_created = AppointmentSlot.objects.get_or_create(
            staff=schedule.lecturer, date=slot_date, start_time=s_time, end_time=e_time,
            defaults={"availability": av, "capacity": schedule.maximum_participants, "status": AppointmentSlot.Status.AVAILABLE}
        )
        if was_created:
            slots.append(slot)
        else:
            # align capacity for group schedules if safe
            if schedule.session_mode == OfficeHourSchedule.SessionMode.GROUP and slot.capacity != schedule.maximum_participants and slot.booked_count <= schedule.maximum_participants:
                slot.capacity = schedule.maximum_participants
                if slot.status == AppointmentSlot.Status.BOOKED and slot.booked_count < slot.capacity:
                    slot.status = AppointmentSlot.Status.AVAILABLE
                slot.save(update_fields=["capacity", "status", "updated_at"])
            if schedule.session_mode == OfficeHourSchedule.SessionMode.INDIVIDUAL and slot.capacity < 1:
                slot.capacity = 1
                slot.save(update_fields=["capacity", "updated_at"])
        cur += delta
    return slots


def get_available_slots(schedule: OfficeHourSchedule):
    qs = AppointmentSlot.objects.filter(
        staff=schedule.lecturer,
        date__gte=schedule.start_datetime.date(),
        date__lte=schedule.end_datetime.date(),
        status=AppointmentSlot.Status.AVAILABLE,
    ).order_by("date","start_time")
    # filter to within time window and capacity
    result = []
    for slot in qs:
        slot_start = datetime.combine(slot.date, slot.start_time)
        slot_end = datetime.combine(slot.date, slot.end_time)
        if timezone.is_aware(schedule.start_datetime):
            slot_start = timezone.make_aware(slot_start, timezone.get_current_timezone())
            slot_end = timezone.make_aware(slot_end, timezone.get_current_timezone())
        if slot_start < schedule.start_datetime or slot_end > schedule.end_datetime:
            continue
        remaining = slot.capacity - slot.booked_count
        # for group schedule, capacity may be on slot; ensure not exceeded
        if remaining <= 0:
            continue
        # exclude past
        if slot_start <= timezone.now():
            continue
        result.append(slot)
    return result


@transaction.atomic
def book_office_hour(*, schedule: OfficeHourSchedule, student, slot_id, student_question=""):
    schedule = OfficeHourSchedule.objects.select_for_update().get(pk=schedule.pk)
    if schedule.status != OfficeHourSchedule.Status.PUBLISHED:
        raise ValidationError("Office hour schedule is not published.")
    if schedule.end_datetime <= timezone.now():
        raise ValidationError("This office hour schedule has expired.")
    ensure_student_eligible(student, schedule)
    slot = AppointmentSlot.objects.select_for_update().get(pk=slot_id)
    if slot.staff_id != schedule.lecturer_id:
        raise ValidationError("Slot does not belong to this lecturer.")
    # slot must be within schedule
    slot_start = timezone.make_aware(datetime.combine(slot.date, slot.start_time), timezone.get_current_timezone())
    slot_end = timezone.make_aware(datetime.combine(slot.date, slot.end_time), timezone.get_current_timezone())
    if slot_start < schedule.start_datetime or slot_end > schedule.end_datetime:
        raise ValidationError("Selected slot is outside this office hour schedule.")
    ensure_slot_bookable(slot)

    # capacity for group/individual
    max_cap = schedule.maximum_participants
    active_count = OfficeHourBooking.objects.filter(
        office_hour_schedule=schedule, slot=slot,
        status__in=[OfficeHourBooking.Status.REQUESTED, OfficeHourBooking.Status.CONFIRMED]
    ).count()
    if active_count >= max_cap:
        raise ValidationError("This consultation slot is fully booked.")
    # prevent duplicate by same student for same schedule+slot
    existing = OfficeHourBooking.objects.filter(office_hour_schedule=schedule, student=student, slot=slot).exclude(status__in=[OfficeHourBooking.Status.CANCELLED, OfficeHourBooking.Status.REJECTED]).exists()
    if existing:
        raise ValidationError("You already have a booking for this slot.")

    # reserve slot count
    slot.booked_count += 1
    if slot.booked_count >= slot.capacity:
        slot.status = AppointmentSlot.Status.BOOKED
    slot.save()

    booking = OfficeHourBooking.objects.create(
        office_hour_schedule=schedule, student=student, slot=slot,
        status=OfficeHourBooking.Status.REQUESTED, student_question=student_question or ""
    )
    OfficeHourHistory.objects.create(booking=booking, schedule=schedule, actor=student, action="REQUESTED", previous_status="", new_status=booking.status)
    def _notify():
        safe_notify(
            recipient_ids=[schedule.lecturer_id],
            title="New office hour booking request",
            message=f"A student requested an office hour consultation for {schedule.course.code}.",
            category="ACADEMIC", notification_type="OFFICE_HOUR_BOOKING",
            related_object_type="office_hour_booking", related_object_id=booking.id,
            event_key_prefix=f"office-hour:requested:{booking.id}:{booking.created_at.isoformat()}",
        )
        safe_notify(
            recipient_ids=[student.id],
            title="Office hour booking submitted",
            message=f"Your office hour booking request for {schedule.course.code} was submitted.",
            category="ACADEMIC", notification_type="OFFICE_HOUR_BOOKING",
            related_object_type="office_hour_booking", related_object_id=booking.id,
            event_key_prefix=f"office-hour:submitted:{booking.id}:{booking.created_at.isoformat()}",
        )
    transaction.on_commit(_notify)
    return booking


@transaction.atomic
def transition_booking(*, booking: OfficeHourBooking, actor, action, reason=""):
    booking = OfficeHourBooking.objects.select_for_update().get(pk=booking.pk)
    schedule = booking.office_hour_schedule
    old = booking.status
    allowed = {
        "CONFIRM": {OfficeHourBooking.Status.REQUESTED},
        "REJECT": {OfficeHourBooking.Status.REQUESTED},
        "CANCEL": {OfficeHourBooking.Status.REQUESTED, OfficeHourBooking.Status.CONFIRMED},
        "COMPLETE": {OfficeHourBooking.Status.CONFIRMED},
        "NO_SHOW": {OfficeHourBooking.Status.CONFIRMED},
    }
    if booking.status not in allowed.get(action, set()):
        raise ValidationError(f"Cannot {action.lower()} booking from status {booking.status}.")
    if action in {"CONFIRM","REJECT","COMPLETE","NO_SHOW"} and not (is_admin(actor) or is_officer(actor) or (is_lecturer(actor) and schedule.lecturer_id == actor.id)):
        raise PermissionDenied("Not allowed.")
    if action == "CANCEL":
        if not (is_admin(actor) or is_officer(actor) or actor.id == booking.student_id or (is_lecturer(actor) and schedule.lecturer_id == actor.id)):
            raise PermissionDenied("Not allowed.")
        if not reason:
            raise ValidationError("Cancellation reason is required.")
    if action == "REJECT" and not reason:
        raise ValidationError("Rejection reason is required.")

    new_status = {
        "CONFIRM": OfficeHourBooking.Status.CONFIRMED,
        "REJECT": OfficeHourBooking.Status.REJECTED,
        "CANCEL": OfficeHourBooking.Status.CANCELLED,
        "COMPLETE": OfficeHourBooking.Status.COMPLETED,
        "NO_SHOW": OfficeHourBooking.Status.NO_SHOW,
    }[action]
    booking.status = new_status
    if action == "CANCEL":
        booking.cancel_reason = reason
        booking.cancelled_by = actor
    if action == "REJECT":
        booking.cancel_reason = reason
    booking.save()
    OfficeHourHistory.objects.create(booking=booking, schedule=schedule, actor=actor, action=action, previous_status=old, new_status=new_status, reason=reason)

    # release slot on cancel/reject
    if action in {"CANCEL","REJECT"}:
        slot = AppointmentSlot.objects.select_for_update().get(pk=booking.slot_id)
        if slot.booked_count > 0:
            slot.booked_count -= 1
        if slot.status == AppointmentSlot.Status.BOOKED and slot.booked_count < slot.capacity:
            slot.status = AppointmentSlot.Status.AVAILABLE
        slot.save()

    def _notify():
        recipient = booking.student_id
        title = f"Office hour booking {new_status.lower()}"
        msg = f"Your office hour booking for {schedule.course.code} was {new_status.lower()}."
        if reason:
            msg += f" Reason: {reason}"
        safe_notify(
            recipient_ids=[recipient], title=title, message=msg,
            category="ACADEMIC", notification_type="OFFICE_HOUR_BOOKING",
            related_object_type="office_hour_booking", related_object_id=booking.id,
            event_key_prefix=f"office-hour:{action.lower()}:{booking.id}:{booking.updated_at.isoformat()}",
        )
    transaction.on_commit(_notify)
    return booking
