from datetime import timedelta
from django.apps import apps
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.db.models import Count, Q, Avg, F, DurationField, ExpressionWrapper
from django.db.models.functions import TruncDate
from django.utils import timezone
from django.utils.dateparse import parse_date

from accounts.permissions import has_role
from attendance.services import student_course_stats, WARNING_THRESHOLD_PERCENT

User = get_user_model()


def is_admin(user):
    return has_role(user, {"ADMIN"}) or getattr(user, "is_superuser", False)

def is_officer(user):
    return has_role(user, {"OFFICER"})

def can_view_analytics(user):
    return is_admin(user) or is_officer(user)


def _get_model(app_label, model_name):
    try:
        return apps.get_model(app_label, model_name)
    except LookupError:
        return None


def _parse_date(value):
    if not value:
        return None
    if hasattr(value, "year"):
        return value
    return parse_date(str(value))


def date_range_filters(field, params):
    """Return (q, resolved_start, resolved_end)."""
    start = _parse_date(params.get("date_from"))
    end = _parse_date(params.get("date_to"))
    q = Q()
    if start:
        q &= Q(**{f"{field}__date__gte": start}) if field.endswith("at") or field.endswith("time") or field in ("created_at","requested_at","submitted_at") else Q(**{f"{field}__gte": start})
    if end:
        q &= Q(**{f"{field}__date__lte": end}) if field.endswith("at") or field.endswith("time") or field in ("created_at","requested_at","submitted_at") else Q(**{f"{field}__lte": end})
    return q, start, end


def dt_range_q(field, params):
    start = _parse_date(params.get("date_from"))
    end = _parse_date(params.get("date_to"))
    q = Q()
    if start:
        q &= Q(**{f"{field}__date__gte": start})
    if end:
        q &= Q(**{f"{field}__date__lte": end})
    return q


def user_analytics(params=None):
    params = params or {}
    qs = User.objects.all()
    q = dt_range_q("date_joined", params)
    users_in_range = qs.filter(q)
    role_counts = {}
    for code in ["ADMIN", "OFFICER", "LECTURER", "STUDENT"]:
        role_counts[code.lower() + "s"] = UserRoleCount(code)
    # direct counts
    from accounts.models import Role, UserRole, StudentProfile, StaffProfile
    by_role = {}
    for code in ["ADMIN", "OFFICER", "LECTURER", "STUDENT", "CR"]:
        by_role[code] = User.objects.filter(user_roles__role__code=code, user_roles__role__is_active=True).distinct().count()
    faculty_counts = list(StudentProfile.objects.filter(programme__department__faculty__isnull=False).values(
        "programme__department__faculty_id","programme__department__faculty__name").annotate(total=Count("id", distinct=True)).order_by("programme__department__faculty__name"))
    department_counts = list(StudentProfile.objects.filter(programme__department__isnull=False).values(
        "programme__department_id","programme__department__name").annotate(total=Count("id", distinct=True)).order_by("programme__department__name"))
    programme_counts = list(StudentProfile.objects.filter(programme__isnull=False).values(
        "programme_id","programme__name","programme__code").annotate(total=Count("id", distinct=True)).order_by("programme__code"))
    class_group_counts = list(StudentProfile.objects.filter(class_group__isnull=False).values(
        "class_group_id","class_group__name").annotate(total=Count("id", distinct=True)).order_by("class_group__name"))
    reg_trend = list(users_in_range.annotate(day=TruncDate("date_joined")).values("day").annotate(total=Count("id")).order_by("day"))
    return {
        "total_users": qs.count(),
        "active_users": qs.filter(is_active=True).count(),
        "inactive_users": qs.filter(is_active=False).count(),
        "by_role": by_role,
        "students_by_faculty": [{"faculty_id":r["programme__department__faculty_id"],"faculty":r["programme__department__faculty__name"],"total":r["total"]} for r in faculty_counts],
        "students_by_department": [{"department_id":r["programme__department_id"],"department":r["programme__department__name"],"total":r["total"]} for r in department_counts],
        "students_by_programme": [{"programme_id":r["programme_id"],"programme":r["programme__name"],"code":r["programme__code"],"total":r["total"]} for r in programme_counts],
        "students_by_class_group": [{"class_group_id":r["class_group_id"],"class_group":r["class_group__name"],"total":r["total"]} for r in class_group_counts],
        "new_registrations": {"total": users_in_range.count(), "trend": [{"date": str(r["day"]), "total": r["total"]} for r in reg_trend]},
    }


def UserRoleCount(code):
    return 0


def academic_analytics(params=None):
    params=params or {}
    from academics.models import Course, Programme, Department, Faculty, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment, AcademicPeriod
    q = Q()
    if params.get("academic_period"): q &= Q(academic_period_id=params.get("academic_period"))
    enrol_q = Q(is_active=True)
    if params.get("academic_period"): enrol_q &= Q(academic_period_id=params.get("academic_period"))
    if params.get("course"): enrol_q &= Q(course_id=params.get("course"))
    if params.get("class_group"): enrol_q &= Q(class_group_id=params.get("class_group"))
    if params.get("programme"): enrol_q &= Q(course__programme_id=params.get("programme"))
    return {
        "totals": {
            "courses": Course.objects.count(),
            "programmes": Programme.objects.count(),
            "departments": Department.objects.count(),
            "faculties": Faculty.objects.count(),
            "class_groups": ClassGroup.objects.count(),
            "academic_periods": AcademicPeriod.objects.count(),
            "active_student_enrolments": StudentCourseEnrolment.objects.filter(is_active=True).count(),
            "active_lecturer_assignments": LecturerCourseAssignment.objects.filter(is_active=True).count(),
        },
        "enrolments_by_course": list(StudentCourseEnrolment.objects.filter(enrol_q).values("course_id","course__code","course__name").annotate(total=Count("id", distinct=True)).order_by("-total","course__code")[:50]),
        "class_group_summaries": list(ClassGroup.objects.values("id","name","programme__name","academic_period__name").annotate(student_count=Count("student_profiles", distinct=True)).order_by("name")[:100]),
        "academic_period_summaries": list(AcademicPeriod.objects.values("id","name","academic_year","is_current").annotate(enrolments=Count("student_enrolments", distinct=True, filter=Q(student_enrolments__is_active=True))).order_by("-start_date")[:20]),
        "lecturer_assignments_by_course": list(LecturerCourseAssignment.objects.filter(is_active=True).values("course_id","course__code","course__name").annotate(total=Count("id", distinct=True)).order_by("-total")[:50]),
    }

def attendance_analytics(params=None):
    params=params or {}
    from attendance.models import AttendanceSession, AttendanceRecord
    from academics.models import StudentCourseEnrolment
    # base eligible records
    rec_q = Q(attendance_session__status__in=[AttendanceSession.Status.COMPLETED, AttendanceSession.Status.LOCKED])
    if params.get("course"): rec_q &= Q(attendance_session__course_id=params.get("course"))
    if params.get("class_group"): rec_q &= Q(attendance_session__class_group_id=params.get("class_group"))
    if params.get("academic_period"): rec_q &= Q(attendance_session__academic_period_id=params.get("academic_period"))
    rec_q &= dt_range_q("attendance_session__session_date", {"date_from": params.get("date_from"), "date_to": params.get("date_to")}) if False else Q()
    if params.get("date_from"): rec_q &= Q(attendance_session__session_date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): rec_q &= Q(attendance_session__session_date__lte=_parse_date(params.get("date_to")))
    recs = AttendanceRecord.objects.filter(rec_q)
    counts = {r["status"]: r["c"] for r in recs.values("status").annotate(c=Count("id"))}
    present=counts.get(AttendanceRecord.Status.PRESENT,0); absent=counts.get(AttendanceRecord.Status.ABSENT,0); late=counts.get(AttendanceRecord.Status.LATE,0); excused=counts.get(AttendanceRecord.Status.EXCUSED,0)
    eligible=present+absent+late+excused
    overall_pct = round(((present+late)/eligible)*100,2) if eligible else 0.0

    by_course = []
    course_rows = recs.values("attendance_session__course_id","attendance_session__course__code","attendance_session__course__name").annotate(
        present=Count("id", filter=Q(status=AttendanceRecord.Status.PRESENT)),
        absent=Count("id", filter=Q(status=AttendanceRecord.Status.ABSENT)),
        late=Count("id", filter=Q(status=AttendanceRecord.Status.LATE)),
        excused=Count("id", filter=Q(status=AttendanceRecord.Status.EXCUSED)),
    ).order_by("attendance_session__course__code")
    for r in course_rows:
        e=r["present"]+r["absent"]+r["late"]+r["excused"]
        by_course.append({"course_id":r["attendance_session__course_id"],"course_code":r["attendance_session__course__code"],"course_name":r["attendance_session__course__name"],
                          **{k:r[k] for k in ["present","absent","late","excused"]},"eligible":e,"attendance_percentage": round(((r['present']+r['late'])/e)*100,2) if e else 0.0})
    by_group = []
    group_rows = recs.values("attendance_session__class_group_id","attendance_session__class_group__name").annotate(
        present=Count("id", filter=Q(status=AttendanceRecord.Status.PRESENT)),
        absent=Count("id", filter=Q(status=AttendanceRecord.Status.ABSENT)),
        late=Count("id", filter=Q(status=AttendanceRecord.Status.LATE)),
        excused=Count("id", filter=Q(status=AttendanceRecord.Status.EXCUSED)),
    ).order_by("attendance_session__class_group__name")
    for r in group_rows:
        e=r["present"]+r["absent"]+r["late"]+r["excused"]
        by_group.append({"class_group_id":r["attendance_session__class_group_id"],"class_group":r["attendance_session__class_group__name"],"present":r["present"],"absent":r["absent"],"late":r["late"],"excused":r["excused"],"eligible":e,"attendance_percentage": round(((r['present']+r['late'])/e)*100,2) if e else 0.0})
    # low attendance: compute per student-course within filter scope (limited)
    low=[]
    # use distinct student/course pairs from records
    pairs = recs.values("student_id","student__username","student__student_profile__registration_number","attendance_session__course_id","attendance_session__course__code","attendance_session__academic_period_id").distinct()[:200]
    for p in pairs:
        pair_q = recs.filter(student_id=p["student_id"], attendance_session__course_id=p["attendance_session__course_id"])
        if p["attendance_session__academic_period_id"]:
            pair_q = pair_q.filter(attendance_session__academic_period_id=p["attendance_session__academic_period_id"])
        pc={r["status"]:r["c"] for r in pair_q.values("status").annotate(c=Count("id"))}
        pr,pa,pl,pe = pc.get("PRESENT",0),pc.get("ABSENT",0),pc.get("LATE",0),pc.get("EXCUSED",0)
        e=pr+pa+pl+pe
        pct=round(((pr+pl)/e)*100,2) if e else 0.0
        if e>0 and pct < WARNING_THRESHOLD_PERCENT:
            low.append({"student_id":p["student_id"],"username":p["student__username"],"registration_number":p["student__student_profile__registration_number"],"course_id":p["attendance_session__course_id"],"course_code":p["attendance_session__course__code"],"attendance_percentage":pct,"eligible":e})
    low=sorted(low,key=lambda x:x["attendance_percentage"])[:50]
    trend = list(recs.values("attendance_session__session_date").annotate(
        present=Count("id", filter=Q(status=AttendanceRecord.Status.PRESENT)),
        absent=Count("id", filter=Q(status=AttendanceRecord.Status.ABSENT)),
        late=Count("id", filter=Q(status=AttendanceRecord.Status.LATE)),
        excused=Count("id", filter=Q(status=AttendanceRecord.Status.EXCUSED)),
    ).order_by("attendance_session__session_date"))
    for t in trend:
        e=t["present"]+t["absent"]+t["late"]+t["excused"]
        t["eligible"]=e; t["attendance_percentage"]=round(((t["present"]+t["late"])/e)*100,2) if e else 0.0
        t["date"]=str(t.pop("attendance_session__session_date"))
    return {
        "overall":{"present":present,"absent":absent,"late":late,"excused":excused,"eligible":eligible,"attendance_percentage":overall_pct,"warning_threshold_percent":WARNING_THRESHOLD_PERCENT},
        "by_course":by_course,
        "by_class_group":by_group,
        "low_attendance_students":low,
        "trend":trend,
    }


def appointment_analytics(params=None):
    params=params or {}
    from appointments.models import Appointment, QueueEntry
    q=Q()
    if params.get("date_from"): q &= Q(requested_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): q &= Q(requested_at__date__lte=_parse_date(params.get("date_to")))
    if params.get("staff"): q &= Q(staff_id=params.get("staff"))
    qs=Appointment.objects.filter(q)
    status_counts={r["status"]:r["c"] for r in qs.values("status").annotate(c=Count("id"))}
    by_staff=list(qs.values("staff_id","staff__username").annotate(total=Count("id"), completed=Count("id", filter=Q(status=Appointment.Status.COMPLETED)), cancelled=Count("id", filter=Q(status=Appointment.Status.CANCELLED))).order_by("-total")[:50])
    queue_q=Q()
    if params.get("date_from"): queue_q &= Q(service_date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): queue_q &= Q(service_date__lte=_parse_date(params.get("date_to")))
    if params.get("staff"): queue_q &= Q(staff_id=params.get("staff"))
    qes=QueueEntry.objects.filter(queue_q)
    q_counts={r["status"]:r["c"] for r in qes.values("status").annotate(c=Count("id"))}
    # average waiting time where timestamps exist
    waits=qes.filter(called_at__isnull=False).exclude(checked_in_at__isnull=True)
    avg_wait=None
    if waits.exists():
        dur=ExpressionWrapper(F("called_at")-F("checked_in_at"), output_field=DurationField())
        avg=waits.annotate(wait=dur).aggregate(avg=Avg("wait"))['avg']
        avg_wait = round(avg.total_seconds()/60.0,2) if avg else None
    return {
        "totals":{"total":qs.count(),"requested":status_counts.get(Appointment.Status.REQUESTED,0),"confirmed":status_counts.get(Appointment.Status.CONFIRMED,0),"completed":status_counts.get(Appointment.Status.COMPLETED,0),"cancelled":status_counts.get(Appointment.Status.CANCELLED,0),"pending":status_counts.get(Appointment.Status.REQUESTED,0)+status_counts.get(Appointment.Status.CR_REVIEW,0)+status_counts.get(Appointment.Status.FORWARDED_TO_STAFF,0)},
        "by_status":status_counts,
        "by_staff":[{"staff_id":r["staff_id"],"staff":r["staff__username"],"total":r["total"],"completed":r["completed"],"cancelled":r["cancelled"]} for r in by_staff],
        "queue":{"total":qes.count(),"by_status":q_counts,"average_wait_minutes":avg_wait,"average_wait_note":None if avg_wait is not None else "Average wait unavailable where called/checked-in timestamps are missing."},
    }


def timetable_analytics(params=None):
    params=params or {}
    from timetable.models import TimetableEntry, TimetableImportBatch
    q=Q()
    if params.get("academic_period"): q &= Q(academic_period_id=params.get("academic_period"))
    if params.get("course"): q &= Q(course_id=params.get("course"))
    if params.get("class_group"): q &= Q(class_group_id=params.get("class_group"))
    if params.get("lecturer"): q &= Q(lecturer_id=params.get("lecturer"))
    qs=TimetableEntry.objects.filter(q)
    by_status={r["status"]:r["c"] for r in qs.values("status").annotate(c=Count("id"))}
    imports_q=Q()
    if params.get("date_from"): imports_q &= Q(created_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): imports_q &= Q(created_at__date__lte=_parse_date(params.get("date_to")))
    return {
        "totals":{"total":qs.count(),"published":by_status.get(TimetableEntry.Status.PUBLISHED,0),"cancelled":by_status.get(TimetableEntry.Status.CANCELLED,0),"draft":by_status.get(TimetableEntry.Status.DRAFT,0)},
        "by_status":by_status,
        "by_course":list(qs.values("course_id","course__code").annotate(total=Count("id")).order_by("-total")[:50]),
        "by_lecturer":list(qs.values("lecturer_id","lecturer__username").annotate(total=Count("id")).order_by("-total")[:50]),
        "by_class_group":list(qs.values("class_group_id","class_group__name").annotate(total=Count("id")).order_by("-total")[:50]),
        "import_batches": list(TimetableImportBatch.objects.filter(imports_q).values("status").annotate(total=Count("id")).order_by("status")),
        "conflicts_note":"Conflict detection/reporting depends on timetable conflict rules; no inferred conflict records are fabricated."
    }

def library_analytics(params=None):
    params=params or {}
    from library.models import LearningMaterial, MaterialCategory, MaterialAccessLog
    q=Q()
    if params.get("category"): q &= Q(category_id=params.get("category"))
    if params.get("course"): q &= Q(material_courses__course_id=params.get("course"))
    qs=LearningMaterial.objects.filter(q).distinct()
    by_status={r["status"]:r["c"] for r in qs.values("status").annotate(c=Count("id"))}
    by_category=list(qs.values("category_id","category__name").annotate(total=Count("id")).order_by("-total"))
    by_course=list(qs.filter(material_courses__course__isnull=False).values("material_courses__course_id","material_courses__course__code").annotate(total=Count("id", distinct=True)).order_by("-total")[:50])
    access_q=Q()
    if params.get("date_from"): access_q &= Q(created_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): access_q &= Q(created_at__date__lte=_parse_date(params.get("date_to")))
    if params.get("course"): access_q &= Q(course_id=params.get("course"))
    access=MaterialAccessLog.objects.filter(access_q)
    return {
        "totals":{"total":qs.count(),"published":by_status.get(LearningMaterial.Status.PUBLISHED,0),"pending_approval":by_status.get(LearningMaterial.Status.PENDING_APPROVAL,0),"archived":by_status.get(LearningMaterial.Status.ARCHIVED,0)},
        "by_status":by_status,
        "by_category":[{"category_id":r["category_id"],"category":r["category__name"],"total":r["total"]} for r in by_category],
        "by_course":[{"course_id":r["material_courses__course_id"],"course_code":r["material_courses__course__code"],"total":r["total"]} for r in by_course],
        "access":{"total_events":access.count(),"by_action":list(access.values("action").annotate(total=Count("id")).order_by("-total"))},
    }


def communications_analytics(params=None):
    params=params or {}
    from requests_management.models import Request
    from notifications.models import Notification, NotificationDeliveryLog
    rq=Q()
    if params.get("date_from"): rq &= Q(submitted_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): rq &= Q(submitted_at__date__lte=_parse_date(params.get("date_to")))
    reqs=Request.objects.filter(rq)
    req_by_status={r["status"]:r["c"] for r in reqs.values("status").annotate(c=Count("id"))}
    nq=Q()
    if params.get("date_from"): nq &= Q(created_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): nq &= Q(created_at__date__lte=_parse_date(params.get("date_to")))
    notifs=Notification.objects.filter(nq)
    notif_by_status={r["delivery_status"]:r["c"] for r in notifs.values("delivery_status").annotate(c=Count("id"))}
    failed_deliveries=NotificationDeliveryLog.objects.filter(status=Notification.DeliveryStatus.FAILED)
    if params.get("date_from"): failed_deliveries=failed_deliveries.filter(attempted_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): failed_deliveries=failed_deliveries.filter(attempted_at__date__lte=_parse_date(params.get("date_to")))
    result={
        "requests":{"total":reqs.count(),"by_status":req_by_status},
        "notifications":{"total":notifs.count(),"by_delivery_status":notif_by_status,"by_category":list(notifs.values("category").annotate(total=Count("id")).order_by("-total")),"failed_delivery_log_count":failed_deliveries.count()},
    }
    # optional batch 7/8 integrations
    ForumPost=_get_model('forum','DiscussionPost'); ForumTopic=_get_model('forum','DiscussionTopic')
    if ForumPost and ForumTopic:
        pq=Q(); tq=Q()
        if params.get("date_from"): pq &= Q(created_at__date__gte=_parse_date(params.get("date_from"))); tq &= Q(created_at__date__gte=_parse_date(params.get("date_from")))
        if params.get("date_to"): pq &= Q(created_at__date__lte=_parse_date(params.get("date_to"))); tq &= Q(created_at__date__lte=_parse_date(params.get("date_to")))
        result["forum"]={"topics":ForumTopic.objects.filter(tq).count(),"posts":ForumPost.objects.filter(pq).count(),"reported_pending":_get_model('forum','DiscussionReport').objects.filter(status='PENDING').count() if _get_model('forum','DiscussionReport') else 0}
    OfficeBooking=_get_model('office_hours','OfficeHourBooking')
    if OfficeBooking:
        oq=Q()
        if params.get("date_from"): oq &= Q(requested_at__date__gte=_parse_date(params.get("date_from")))
        if params.get("date_to"): oq &= Q(requested_at__date__lte=_parse_date(params.get("date_to")))
        ob=OfficeBooking.objects.filter(oq)
        result["office_hours"]={"total_bookings":ob.count(),"by_status":list(ob.values("status").annotate(total=Count("id")).order_by("-total"))}
    Announcement=_get_model('announcements','Announcement')
    if Announcement:
        aq=Q()
        if params.get("date_from"): aq &= Q(created_at__date__gte=_parse_date(params.get("date_from")))
        if params.get("date_to"): aq &= Q(created_at__date__lte=_parse_date(params.get("date_to")))
        an=Announcement.objects.filter(aq)
        result["announcements"]={"total":an.count(),"by_status":list(an.values("publication_status").annotate(total=Count("id")).order_by("-total"))}
    return result


def events_analytics(params=None):
    params=params or {}
    Event=_get_model('events','UniversityEvent'); Reg=_get_model('events','EventRegistration')
    if not Event:
        return {"available": False, "detail":"Events module not installed."}
    q=Q()
    if params.get("date_from"): q &= Q(start_datetime__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): q &= Q(start_datetime__date__lte=_parse_date(params.get("date_to")))
    qs=Event.objects.filter(q)
    by_status={r["publication_status"]:r["c"] for r in qs.values("publication_status").annotate(c=Count("id"))}
    reg_q=Q(event__in=qs)
    regs=Reg.objects.filter(reg_q) if Reg else None
    return {
        "available": True,
        "totals":{"total":qs.count(),"published":by_status.get("PUBLISHED",0),"cancelled":by_status.get("CANCELLED",0)},
        "by_status":by_status,
        "registrations":{"total": regs.count() if regs is not None else 0, "active": regs.filter(registration_status="REGISTERED").count() if regs is not None else 0} if regs is not None else {"total":0,"note":"No registration model"},
        "top_events": list(qs.annotate(active_regs=Count('registrations', filter=Q(registrations__registration_status='REGISTERED'))).values("id","title","publication_status","start_datetime","active_regs").order_by("-active_regs","-start_datetime")[:20]),
    }


def study_planner_analytics(params=None):
    params=params or {}
    StudyPlan=_get_model('study_planner','StudyPlan'); StudyTask=_get_model('study_planner','StudyTask')
    if not StudyPlan:
        return {"available": False, "detail":"Study planner module not installed."}
    # privacy: aggregate only, no personal details
    tq=Q()
    if params.get("date_from"): tq &= Q(created_at__date__gte=_parse_date(params.get("date_from")))
    if params.get("date_to"): tq &= Q(created_at__date__lte=_parse_date(params.get("date_to")))
    tasks=StudyTask.objects.filter(tq)
    by_status={r["status"]:r["c"] for r in tasks.values("status").annotate(c=Count("id"))}
    return {
        "available": True,
        "totals":{"study_plans":StudyPlan.objects.count(),"tasks":tasks.count(),"completed":by_status.get("COMPLETED",0),"overdue":by_status.get("MISSED",0)},
        "tasks_by_status":by_status,
        "completion_note":"Aggregated counts only; individual student plan details are not exposed.",
    }


def overview_analytics(params=None):
    params=params or {}
    return {
        "users": user_analytics(params),
        "academics": academic_analytics(params),
        "attendance": attendance_analytics(params),
        "appointments": appointment_analytics(params),
        "timetable": timetable_analytics(params),
        "library": library_analytics(params),
        "communications": communications_analytics(params),
        "events": events_analytics(params),
        "study_planner": study_planner_analytics(params),
        "generated_at": timezone.now().isoformat(),
    }
