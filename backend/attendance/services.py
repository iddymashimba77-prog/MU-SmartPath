import math
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Count
from django.utils import timezone
from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment, LecturerCourseAssignment
from notifications.services import safe_notify
from .models import AttendanceSession, AttendanceRecord, AttendanceHistory, AttendanceCheckInAttempt, Classroom

WARNING_THRESHOLD_PERCENT = 75  # configurable internal warning, not official MU policy
DEFAULT_MAX_GPS_ACCURACY_M = 50


def is_admin(user):
    return has_role(user, {"ADMIN"}) or getattr(user, "is_superuser", False)


def is_officer(user):
    return has_role(user, {"OFFICER"})


def is_lecturer(user):
    return has_role(user, {"LECTURER"})


def is_student(user):
    return has_role(user, {"STUDENT"})


def can_manage_session(user, session: AttendanceSession):
    if is_admin(user) or is_officer(user):
        return True
    return is_lecturer(user) and session.lecturer_id == user.id


def ensure_lecturer_assignment(lecturer, course, academic_period, class_group):
    if is_admin(lecturer) or is_officer(lecturer):
        return
    ok = LecturerCourseAssignment.objects.filter(
        lecturer=lecturer, course=course, academic_period=academic_period, class_group=class_group, is_active=True
    ).exists()
    if not ok:
        raise PermissionDenied("Lecturer is not assigned to this course/class group/period.")


def validate_session(session: AttendanceSession):
    session.full_clean()
    ensure_lecturer_assignment(session.lecturer, session.course, session.academic_period, session.class_group)
    if session.timetable_entry_id:
        te = session.timetable_entry
        if te.lecturer_id != session.lecturer_id and not (is_admin(session.lecturer) or is_officer(session.lecturer)):
            raise PermissionDenied("Lecturer is not authorized for this timetable entry.")


def get_enrolled_students(session: AttendanceSession):
    return StudentCourseEnrolment.objects.filter(
        course=session.course, academic_period=session.academic_period, class_group=session.class_group, is_active=True
    ).select_related("student").order_by("student__username")


def ensure_session_not_locked_for_marking(session: AttendanceSession):
    if session.status in {AttendanceSession.Status.LOCKED, AttendanceSession.Status.CANCELLED}:
        raise ValidationError(f"Cannot modify attendance for a {session.status.lower()} session.")
    if session.status not in {AttendanceSession.Status.OPEN, AttendanceSession.Status.COMPLETED}:
        raise ValidationError("Attendance can only be marked when session is OPEN or COMPLETED (before lock).")


@transaction.atomic
def mark_attendance(*, session: AttendanceSession, actor, items, correction_reason=""):
    if not can_manage_session(actor, session):
        raise PermissionDenied("Not allowed to mark attendance for this session.")
    ensure_session_not_locked_for_marking(session)

    enrolments = {e.student_id: e for e in get_enrolled_students(session)}
    if not enrolments:
        raise ValidationError("No enrolled students found for this session.")

    results = []
    for item in items:
        student_id = int(item.get("student_id"))
        status = item.get("status")
        remarks = item.get("remarks", "")
        check_in_time = item.get("check_in_time")
        if student_id not in enrolments:
            raise ValidationError(f"Student {student_id} is not enrolled in this session's course/class/period.")
        if status not in AttendanceRecord.Status.values:
            raise ValidationError(f"Invalid attendance status '{status}'.")

        record = AttendanceRecord.objects.select_for_update().filter(attendance_session=session, student_id=student_id).first()
        if record:
            old = record.status
            if old == status and (record.remarks or "") == (remarks or ""):
                results.append(record)
                continue
            if session.status == AttendanceSession.Status.COMPLETED and not correction_reason and not item.get("reason"):
                raise ValidationError("Reason is required for attendance corrections after session completion.")
            reason = item.get("reason") or correction_reason
            record.status = status
            record.remarks = remarks or ""
            record.check_in_time = check_in_time
            record.marked_by = actor
            record.source = AttendanceRecord.Source.ADMIN_CORRECTION if session.status == AttendanceSession.Status.COMPLETED else record.source
            record.save()
            AttendanceHistory.objects.create(
                attendance_record=record, previous_status=old, new_status=status,
                changed_by=actor, reason=reason or "", action="CORRECTED" if session.status == AttendanceSession.Status.COMPLETED else "UPDATED",
                metadata={"source": "manual_bulk"}
            )
        else:
            record = AttendanceRecord.objects.create(
                attendance_session=session, student_id=student_id, status=status,
                remarks=remarks or "", check_in_time=check_in_time, marked_by=actor, source=AttendanceRecord.Source.MANUAL
            )
            AttendanceHistory.objects.create(
                attendance_record=record, previous_status="", new_status=status,
                changed_by=actor, reason=item.get("reason") or correction_reason or "", action="MARKED",
                metadata={"source": "manual_bulk"}
            )
        results.append(record)

    return results


@transaction.atomic
def transition_session(session: AttendanceSession, actor, action, reason=""):
    if not can_manage_session(actor, session):
        raise PermissionDenied("Not allowed to manage this session.")
    allowed = {
        "OPEN": {AttendanceSession.Status.DRAFT, AttendanceSession.Status.COMPLETED},
        "COMPLETE": {AttendanceSession.Status.OPEN},
        "CLOSE": {AttendanceSession.Status.OPEN},
        "LOCK": {AttendanceSession.Status.COMPLETED},
        "CANCEL": {AttendanceSession.Status.DRAFT, AttendanceSession.Status.OPEN, AttendanceSession.Status.COMPLETED},
    }
    if session.status not in allowed.get(action, set()):
        raise ValidationError(f"Cannot {action.lower()} session from status {session.status}.")
    if action == "CANCEL" and not reason:
        raise ValidationError("Cancellation reason is required.")
    if action == "OPEN":
        if not get_enrolled_students(session).exists():
            raise ValidationError("Cannot open session: no enrolled students found.")
        if session.geofence_required and (not session.classroom_id):
            raise ValidationError("Cannot open GPS self-check-in session: classroom/geofence is not configured.")
        if session.geofence_required and session.classroom_id:
            classroom = session.classroom
            if not classroom.has_coordinates:
                raise ValidationError("Cannot open GPS self-check-in session: classroom coordinates are not configured.")
            if not classroom.geofence_enabled or not classroom.is_active:
                raise ValidationError("Cannot open GPS self-check-in session: classroom geofence is disabled/inactive.")
        session.status = AttendanceSession.Status.OPEN
        if not session.check_in_opens_at:
            session.check_in_opens_at = timezone.now()
        if not session.check_in_closes_at:
            try:
                from datetime import datetime
                dt = datetime.combine(session.session_date, session.end_time)
                session.check_in_closes_at = timezone.make_aware(dt) if timezone.is_naive(dt) else dt
            except Exception:
                pass
    elif action in {"COMPLETE", "CLOSE"}:
        session.status = AttendanceSession.Status.COMPLETED
        session.completed_at = timezone.now()
        if not session.check_in_closes_at:
            session.check_in_closes_at = session.completed_at
    elif action == "LOCK":
        session.status = AttendanceSession.Status.LOCKED
        session.locked_at = timezone.now()
    elif action == "CANCEL":
        session.status = AttendanceSession.Status.CANCELLED
        session.cancelled_at = timezone.now()
        session.cancelled_reason = reason
    session.save()

    if action == "OPEN":
        recipient_ids = list(get_enrolled_students(session).values_list("student_id", flat=True))
        def _notify_open():
            safe_notify(
                recipient_ids=recipient_ids,
                title="Attendance session opened",
                message=f"Attendance check-in is open for {session.course.code} ({session.session_date}). Submit your own check-in only when physically present in the authorized classroom.",
                category="ACADEMIC",
                notification_type="ATTENDANCE",
                related_object_type="attendance_session",
                related_object_id=session.id,
                event_key_prefix=f"attendance:opened:{session.id}:{session.updated_at.isoformat()}",
            )
        transaction.on_commit(_notify_open)

    if action in {"COMPLETE", "CLOSE"}:
        recipient_ids = list(get_enrolled_students(session).values_list("student_id", flat=True))
        def _do():
            safe_notify(
                recipient_ids=recipient_ids,
                title="Attendance session closed",
                message=f"Attendance for {session.course.code} on {session.session_date} has been closed.",
                category="ACADEMIC",
                notification_type="ATTENDANCE",
                related_object_type="attendance_session",
                related_object_id=session.id,
                event_key_prefix=f"attendance:closed:{session.id}:{session.updated_at.isoformat()}",
            )
        transaction.on_commit(_do)
    return session


def attendance_percentage(present, late, eligible):
    if eligible <= 0:
        return 0.0
    return round(((present + late) / eligible) * 100, 2)


def session_is_eligible_for_stats(session: AttendanceSession):
    return session.status in {AttendanceSession.Status.COMPLETED, AttendanceSession.Status.LOCKED}


def student_course_stats(*, student, course, academic_period=None, date_from=None, date_to=None):
    qs = AttendanceRecord.objects.filter(
        student=student,
        attendance_session__course=course,
    ).exclude(attendance_session__status=AttendanceSession.Status.CANCELLED).select_related("attendance_session")
    qs = qs.filter(attendance_session__status__in=[AttendanceSession.Status.COMPLETED, AttendanceSession.Status.LOCKED])
    if academic_period:
        qs = qs.filter(attendance_session__academic_period=academic_period)
    if date_from:
        qs = qs.filter(attendance_session__session_date__gte=date_from)
    if date_to:
        qs = qs.filter(attendance_session__session_date__lte=date_to)
    counts = {row["status"]: row["c"] for row in qs.values("status").annotate(c=Count("id"))}
    present = counts.get(AttendanceRecord.Status.PRESENT, 0)
    absent = counts.get(AttendanceRecord.Status.ABSENT, 0)
    late = counts.get(AttendanceRecord.Status.LATE, 0)
    excused = counts.get(AttendanceRecord.Status.EXCUSED, 0)
    eligible = present + absent + late + excused
    return {
        "present": present, "absent": absent, "late": late, "excused": excused,
        "total_eligible_sessions": eligible,
        "attendance_percentage": attendance_percentage(present, late, eligible),
        "warning": eligible > 0 and attendance_percentage(present, late, eligible) < WARNING_THRESHOLD_PERCENT,
        "warning_threshold_percent": WARNING_THRESHOLD_PERCENT,
    }


def _meters_per_degree_lon(lat_deg):
    lat_rad = math.radians(lat_deg)
    m = 111320.0 * math.cos(lat_rad)
    return max(m, 0.000001)


def evaluate_geofence(*, classroom: Classroom, latitude: float, longitude: float):
    """Rectangular geofence centered on classroom coordinates.
    Width = east-west meters, Length = north-south meters.
    """
    if not classroom.has_coordinates:
        return {"ok": False, "reason": "CLASSROOM_COORDINATES_NOT_CONFIGURED", "distance_from_center_m": None}
    center_lat = float(classroom.latitude)
    center_lon = float(classroom.longitude)
    lat_delta_limit = (float(classroom.geofence_length_m) / 2.0) / 111320.0
    lon_delta_limit = (float(classroom.geofence_width_m) / 2.0) / _meters_per_degree_lon(center_lat)
    d_lat_m = abs(latitude - center_lat) * 111320.0
    d_lon_m = abs(longitude - center_lon) * _meters_per_degree_lon(center_lat)
    inside = (abs(latitude - center_lat) <= lat_delta_limit) and (abs(longitude - center_lon) <= lon_delta_limit)
    distance = math.sqrt(d_lat_m ** 2 + d_lon_m ** 2)
    return {
        "ok": inside,
        "reason": None if inside else "OUTSIDE_GEOFENCE",
        "distance_from_center_m": round(distance, 2),
        "delta_lat_m": round(d_lat_m, 2),
        "delta_lon_m": round(d_lon_m, 2),
        "limit_lat_m": round(float(classroom.geofence_length_m) / 2.0, 2),
        "limit_lon_m": round(float(classroom.geofence_width_m) / 2.0, 2),
    }


class CheckInRejected(ValidationError):
    def __init__(self, reason, detail, within=None, distance=None):
        self.reason = reason
        self.detail = detail
        self.within = within
        self.distance = distance
        super().__init__({"code": reason, "detail": detail})


def self_check_in(*, session: AttendanceSession, student, latitude, longitude, accuracy_m, client_metadata=None):
    now = timezone.now()
    client_metadata = client_metadata or {}
    rejection = {}

    def reject(reason, detail, within=None, distance=None):
        rejection.update({"reason": reason, "detail": detail, "within": within, "distance": distance})
        raise CheckInRejected(reason, detail, within=within, distance=distance)

    try:
        with transaction.atomic():
            session = AttendanceSession.objects.select_for_update().select_related("classroom", "course", "class_group", "academic_period").get(pk=session.pk)

            if not is_student(student):
                raise PermissionDenied("Only students can perform self check-in.")
            if not getattr(student, "is_active", False):
                reject("INACTIVE_ACCOUNT", "Your account is not active.")

            enrolled = StudentCourseEnrolment.objects.filter(
                student=student, course=session.course, academic_period=session.academic_period, class_group=session.class_group, is_active=True
            ).exists()
            if not enrolled:
                reject("NOT_ELIGIBLE", "You are not enrolled in this session's course/class/period.")

            if session.status == AttendanceSession.Status.CANCELLED:
                reject("SESSION_CANCELLED", "This attendance session has been cancelled.")
            if session.status != AttendanceSession.Status.OPEN:
                reject("SESSION_NOT_OPEN", "Attendance check-in is not open for this session.")
            if session.check_in_opens_at and now < session.check_in_opens_at:
                reject("SESSION_NOT_OPEN_YET", "Attendance check-in has not opened yet.")
            if session.check_in_closes_at and now > session.check_in_closes_at:
                reject("SESSION_CLOSED", "Attendance check-in has closed for this session.")

            existing = AttendanceRecord.objects.select_for_update().filter(attendance_session=session, student=student).first()
            if existing:
                reject("ALREADY_CHECKED_IN", "You have already checked in for this session.")

            try:
                lat = float(latitude)
                lon = float(longitude)
                acc = float(accuracy_m)
            except Exception:
                reject("INVALID_COORDINATES", "Invalid GPS coordinates or accuracy.")
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
                reject("INVALID_COORDINATES", "GPS coordinates are out of valid range.")
            if math.isnan(lat) or math.isnan(lon) or math.isnan(acc) or math.isinf(lat) or math.isinf(lon) or math.isinf(acc):
                reject("INVALID_COORDINATES", "GPS coordinates are invalid.")
            if acc < 0:
                reject("INVALID_ACCURACY", "GPS accuracy is invalid.")
            if acc > 50000:
                reject("INVALID_ACCURACY", "GPS accuracy value is not realistic.")

            if session.geofence_required:
                classroom = session.classroom
                if not classroom:
                    reject("GEOFENCE_NOT_CONFIGURED", "This session has no classroom geofence configured.")
                if not classroom.is_active or not classroom.geofence_enabled:
                    reject("GEOFENCE_NOT_ACTIVE", "Classroom geofence is not active.")
                if not classroom.has_coordinates:
                    reject("CLASSROOM_COORDINATES_NOT_CONFIGURED", "Classroom coordinates are not configured.")
                max_acc = float(classroom.max_gps_accuracy_m or DEFAULT_MAX_GPS_ACCURACY_M)
                if acc > max_acc:
                    reject("POOR_GPS_ACCURACY", f"GPS accuracy is too low ({acc:.1f}m). Required <= {max_acc:.0f}m. Move to an open area and retry.")
                geo = evaluate_geofence(classroom=classroom, latitude=lat, longitude=lon)
                if not geo["ok"]:
                    reject("OUTSIDE_GEOFENCE", "You are outside the authorized classroom geofence.", within=False, distance=geo.get("distance_from_center_m"))
                distance = geo.get("distance_from_center_m")
                within = True
            else:
                distance = None
                within = None

            record = AttendanceRecord.objects.create(
                attendance_session=session,
                student=student,
                status=AttendanceRecord.Status.PRESENT,
                check_in_time=now,
                remarks="Self check-in via GPS geofence",
                marked_by=student,
                source=AttendanceRecord.Source.GPS_SELF_CHECK_IN,
                check_in_latitude=lat,
                check_in_longitude=lon,
                gps_accuracy_m=acc,
                distance_from_center_m=distance,
                is_within_geofence=within,
            )
            AttendanceHistory.objects.create(
                attendance_record=record, previous_status="", new_status=record.status,
                changed_by=student, reason="Student GPS self check-in accepted", action="SELF_CHECKED_IN",
                metadata={"accuracy_m": acc, "distance_from_center_m": distance, "within_geofence": within}
            )
            AttendanceCheckInAttempt.objects.create(
                attendance_session=session, student=student, latitude=lat, longitude=lon,
                gps_accuracy_m=acc, distance_from_center_m=distance, is_within_geofence=within,
                result=AttendanceCheckInAttempt.Result.ACCEPTED, failure_reason="", failure_detail="",
                client_metadata=client_metadata,
            )
            return record
    except CheckInRejected:
        try:
            lat_v = float(latitude)
            lon_v = float(longitude)
            acc_v = float(accuracy_m)
        except Exception:
            lat_v = lon_v = acc_v = None
        AttendanceCheckInAttempt.objects.create(
            attendance_session_id=session.pk, student=student, latitude=lat_v, longitude=lon_v,
            gps_accuracy_m=acc_v, distance_from_center_m=rejection.get("distance"), is_within_geofence=rejection.get("within"),
            result=AttendanceCheckInAttempt.Result.REJECTED, failure_reason=str(rejection.get("reason", ""))[:100],
            failure_detail=str(rejection.get("detail", ""))[:1000], client_metadata=client_metadata or {},
        )
        raise
