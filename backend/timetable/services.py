import csv
import io
from django.db import transaction
from django.db.models import Q
from django.core.exceptions import ValidationError
from accounts.permissions import has_role
from academics.models import Course, AcademicPeriod, ClassGroup
from accounts.models import User
from .models import TimetableEntry, TimetableHistory, TimetableImportBatch


def is_admin_or_officer(user):
    return has_role(user, {"ADMIN", "OFFICER"}) or user.is_superuser


def can_manage_timetable(user):
    return has_role(user, {"ADMIN", "OFFICER", "LECTURER"}) or user.is_superuser


def snapshot_entry(entry):
    return {
        "course_id": entry.course_id,
        "academic_period_id": entry.academic_period_id,
        "class_group_id": entry.class_group_id,
        "lecturer_id": entry.lecturer_id,
        "day_of_week": entry.day_of_week,
        "start_time": str(entry.start_time),
        "end_time": str(entry.end_time),
        "venue": entry.venue,
        "session_type": entry.session_type,
        "status": entry.status,
        "is_published": entry.is_published,
        "source": entry.source,
    }


def record_history(entry, actor, action, previous_status="", new_status="", note=""):
    TimetableHistory.objects.create(
        entry=entry, actor=actor if actor and actor.is_authenticated else None,
        action=action, previous_status=previous_status, new_status=new_status or entry.status,
        snapshot=snapshot_entry(entry), note=note
    )


def find_conflicts(*, class_group, lecturer, day_of_week, start_time, end_time, academic_period, venue=None, instance_id=None):
    qs = TimetableEntry.objects.filter(
        academic_period=academic_period, day_of_week=day_of_week
    ).exclude(status=TimetableEntry.Status.CANCELLED)
    if instance_id:
        qs = qs.exclude(pk=instance_id)
    overlapping = qs.filter(start_time__lt=end_time, end_time__gt=start_time)
    conflicts = []
    cg = overlapping.filter(class_group=class_group)
    if cg.exists():
        conflicts.append({"type": "CLASS_GROUP", "ids": list(cg.values_list("id", flat=True))})
    lec = overlapping.filter(lecturer=lecturer)
    if lec.exists():
        conflicts.append({"type": "LECTURER", "ids": list(lec.values_list("id", flat=True))})
    if venue:
        room = overlapping.filter(venue__iexact=venue.strip()).exclude(venue="")
        if room.exists():
            conflicts.append({"type": "VENUE", "ids": list(room.values_list("id", flat=True))})
    return conflicts


def validate_entry(entry, instance_id=None):
    if entry.end_time <= entry.start_time:
        raise ValidationError("end_time must be after start_time.")
    if entry.class_group.academic_period_id != entry.academic_period_id:
        raise ValidationError("class_group does not belong to academic_period.")
    # course should belong to same department as class group's programme (safe consistency check)
    if entry.course.department_id != entry.class_group.programme.department_id:
        raise ValidationError("course department does not match class group programme department.")
    # lecturer role check
    if not (has_role(entry.lecturer, {"LECTURER","ADMIN","OFFICER"}) or entry.lecturer.is_superuser):
        raise ValidationError("Selected lecturer is not a lecturer/staff user.")
    conflicts = find_conflicts(
        class_group=entry.class_group, lecturer=entry.lecturer, day_of_week=entry.day_of_week,
        start_time=entry.start_time, end_time=entry.end_time, academic_period=entry.academic_period,
        venue=entry.venue, instance_id=instance_id
    )
    if conflicts:
        raise ValidationError({"conflicts": conflicts})


def affected_student_user_ids(entry):
    from academics.models import StudentCourseEnrolment
    # students enrolled in the course for the class group/period; fallback to class group profile
    qs = StudentCourseEnrolment.objects.filter(
        course=entry.course, class_group=entry.class_group, academic_period=entry.academic_period, is_active=True
    ).values_list("student_id", flat=True)
    ids = set(qs)
    # also include students with profile in class group if no enrolments
    from accounts.models import StudentProfile
    prof_ids = StudentProfile.objects.filter(class_group=entry.class_group, status="ACTIVE").values_list("user_id", flat=True)
    ids.update(prof_ids)
    return list(ids)


REQUIRED_CSV_HEADERS = {"course_code","academic_period_id","class_group_code","lecturer_username","day_of_week","start_time","end_time","venue","session_type"}


def parse_timetable_csv(file_obj):
    content = file_obj.read()
    if isinstance(content, bytes):
        content = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))
    headers = set([h.strip() for h in (reader.fieldnames or [])])
    missing = REQUIRED_CSV_HEADERS - headers
    if missing:
        raise ValidationError(f"Missing CSV headers: {', '.join(sorted(missing))}")
    rows = []
    for i, row in enumerate(reader, start=2):
        rows.append((i, {k.strip(): (v.strip() if isinstance(v,str) else v) for k,v in row.items()}))
    return rows


def validate_csv_rows(rows):
    results = []
    for line, row in rows:
        errors = []
        entry = None
        try:
            course = Course.objects.get(code=row["course_code"])
            period = AcademicPeriod.objects.get(pk=row["academic_period_id"])
            class_group = ClassGroup.objects.get(group_code=row["class_group_code"])
            lecturer = User.objects.get(username=row["lecturer_username"])
            day = int(row["day_of_week"])
            from datetime import time
            st = time.fromisoformat(row["start_time"])
            et = time.fromisoformat(row["end_time"])
            entry = TimetableEntry(
                course=course, academic_period=period, class_group=class_group, lecturer=lecturer,
                day_of_week=day, start_time=st, end_time=et, venue=row.get("venue",""),
                session_type=row.get("session_type","LECTURE") or "LECTURE", status=TimetableEntry.Status.DRAFT,
                source="CSV_IMPORT"
            )
            validate_entry(entry)
            # duplicate check
            dup = TimetableEntry.objects.filter(
                course=course, academic_period=period, class_group=class_group, lecturer=lecturer,
                day_of_week=day, start_time=st, end_time=et, venue=row.get("venue","")
            ).exists()
            results.append({"line": line, "valid": True, "errors": [], "duplicate": dup, "data": row})
        except Exception as e:
            if isinstance(e, ValidationError):
                msg = e.message_dict if hasattr(e,'message_dict') else e.messages
            else:
                msg = str(e)
            results.append({"line": line, "valid": False, "errors": msg, "duplicate": False, "data": row})
    return results
