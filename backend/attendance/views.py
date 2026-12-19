from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment, Course, ClassGroup, AcademicPeriod
from leadership.models import ClassRepresentativeAssignment
from .models import AttendanceSession, AttendanceRecord, Classroom, AttendanceCheckInAttempt
from .serializers import (
    AttendanceSessionSerializer, AttendanceRecordSerializer, BulkAttendanceSerializer,
    ClassroomSerializer, SelfCheckInSerializer, AttendanceCheckInAttemptSerializer
)
from .services import (
    is_admin, is_officer, is_lecturer, is_student, can_manage_session, get_enrolled_students,
    mark_attendance, transition_session, student_course_stats, attendance_percentage, self_check_in
)


class ClassroomViewSet(viewsets.ModelViewSet):
    serializer_class = ClassroomSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Classroom.objects.all().order_by("name")
        p = self.request.query_params
        if p.get("is_active") in {"true", "false"}:
            qs = qs.filter(is_active=p.get("is_active") == "true")
        if p.get("geofence_enabled") in {"true", "false"}:
            qs = qs.filter(geofence_enabled=p.get("geofence_enabled") == "true")
        if p.get("search"):
            s = p["search"]
            qs = qs.filter(Q(name__icontains=s) | Q(code__icontains=s))
        # Classroom geofence config is privileged. Lecturers may read for session setup; students/CR should not.
        user = self.request.user
        if is_admin(user) or is_officer(user) or is_lecturer(user):
            return qs
        return qs.none()

    def create(self, request, *args, **kwargs):
        if not (is_admin(request.user) or is_officer(request.user)):
            return Response({"detail": "Not allowed."}, status=403)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user, updated_by=self.request.user)

    def update(self, request, *args, **kwargs):
        if not (is_admin(request.user) or is_officer(request.user)):
            return Response({"detail": "Not allowed."}, status=403)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not (is_admin(request.user) or is_officer(request.user)):
            return Response({"detail": "Not allowed."}, status=403)
        return super().partial_update(request, *args, **kwargs)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        if not (is_admin(request.user) or is_officer(request.user)):
            return Response({"detail": "Not allowed."}, status=403)
        return super().destroy(request, *args, **kwargs)


class AttendanceSessionViewSet(viewsets.ModelViewSet):
    serializer_class = AttendanceSessionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = AttendanceSession.objects.select_related("course","academic_period","class_group","lecturer","timetable_entry","created_by","classroom").prefetch_related("records").all()
        user = self.request.user
        p = self.request.query_params
        for f in ["course","academic_period","class_group","lecturer","timetable_entry","status","session_type","classroom"]:
            v = p.get(f)
            if v:
                qs = qs.filter(**{f + "_id" if f not in ["status","session_type"] else f: v})
        if p.get("date_from"):
            qs = qs.filter(session_date__gte=p.get("date_from"))
        if p.get("date_to"):
            qs = qs.filter(session_date__lte=p.get("date_to"))

        if is_admin(user) or is_officer(user):
            return qs
        if is_lecturer(user):
            return qs.filter(lecturer=user)
        if has_role(user, {"CR"}) and not is_student(user):
            # CR-only staff-like read for assigned class groups
            cr_q = ClassRepresentativeAssignment.objects.filter(user=user, is_active=True)
            q = Q()
            for a in cr_q:
                q |= Q(class_group_id=a.class_group_id, academic_period_id=a.academic_period_id)
            return qs.filter(q).distinct() if q else qs.none()
        if is_student(user):
            enrolled = StudentCourseEnrolment.objects.filter(student=user, is_active=True)
            q = Q()
            for e in enrolled:
                q |= Q(course_id=e.course_id, academic_period_id=e.academic_period_id, class_group_id=e.class_group_id)
            if not q:
                return qs.none()
            # students can see open sessions for check-in plus finalized for history context
            allowed_statuses = [AttendanceSession.Status.OPEN, AttendanceSession.Status.COMPLETED, AttendanceSession.Status.LOCKED]
            qs2 = qs.filter(q, status__in=allowed_statuses).distinct()
            # CR also gets their class-group sessions where active CR assignment exists
            if has_role(user, {"CR"}):
                cr_q = ClassRepresentativeAssignment.objects.filter(user=user, is_active=True)
                q2 = Q()
                for a in cr_q:
                    q2 |= Q(class_group_id=a.class_group_id, academic_period_id=a.academic_period_id)
                if q2:
                    qs2 = (qs2 | qs.filter(q2).distinct()).distinct()
            return qs2
        return qs.none()

    def create(self, request, *args, **kwargs):
        if not (is_admin(request.user) or is_officer(request.user) or is_lecturer(request.user)):
            return Response({"detail":"Not allowed."}, status=403)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        obj = self.get_object()
        if not can_manage_session(request.user, obj):
            return Response({"detail":"Not allowed."}, status=403)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        obj = self.get_object()
        if not can_manage_session(request.user, obj):
            return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if not can_manage_session(request.user, obj):
            return Response({"detail":"Not allowed."}, status=403)
        if obj.status not in {AttendanceSession.Status.DRAFT, AttendanceSession.Status.CANCELLED}:
            return Response({"detail":"Only draft/cancelled sessions can be deleted; cancel or lock instead."}, status=400)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["get"], url_path="eligible-students")
    def eligible_students(self, request, pk=None):
        session = self.get_object()
        if not (can_manage_session(request.user, session) or is_admin(request.user) or is_officer(request.user) or self._is_cr_for_session(request.user, session)):
            return Response({"detail":"Not allowed."}, status=403)
        enrolments = get_enrolled_students(session)
        data = []
        existing = {r.student_id: r for r in session.records.all()}
        for e in enrolments:
            rec = existing.get(e.student_id)
            profile = getattr(e.student, "student_profile", None)
            data.append({
                "student_id": e.student_id,
                "username": e.student.username,
                "registration_number": profile.registration_number if profile else None,
                "full_name": f"{e.student.first_name} {e.student.last_name}".strip(),
                "attendance_status": rec.status if rec else None,
                "record_id": rec.id if rec else None,
                "remarks": rec.remarks if rec else "",
                "checked_in_at": rec.check_in_time if rec else None,
                "source": rec.source if rec else None,
            })
        return Response(data)

    def _is_cr_for_session(self, user, session):
        if not has_role(user, {"CR"}):
            return False
        return ClassRepresentativeAssignment.objects.filter(user=user, is_active=True, class_group_id=session.class_group_id, academic_period_id=session.academic_period_id).exists()

    @action(detail=True, methods=["post"], url_path="open")
    def open_session(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        try:
            transition_session(session, request.user, "OPEN")
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(session).data)

    @action(detail=True, methods=["post"], url_path="close")
    def close_session(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        try:
            transition_session(session, request.user, "CLOSE")
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(session).data)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        try:
            transition_session(session, request.user, "COMPLETE")
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(session).data)

    @action(detail=True, methods=["post"], url_path="lock")
    def lock(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        try:
            transition_session(session, request.user, "LOCK")
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(session).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        try:
            transition_session(session, request.user, "CANCEL", reason=request.data.get("reason",""))
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(session).data)

    @action(detail=True, methods=["post"], url_path="mark")
    def mark(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        ser = BulkAttendanceSerializer(data={**request.data, "attendance_session": session.id})
        ser.is_valid(raise_exception=True)
        try:
            records = mark_attendance(
                session=session, actor=request.user,
                items=ser.validated_data["records"], correction_reason=ser.validated_data.get("correction_reason","")
            )
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(AttendanceRecordSerializer(records, many=True, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="check-in")
    def check_in(self, request, pk=None):
        session = get_object_or_404(AttendanceSession, pk=pk)
        if not is_student(request.user):
            return Response({"detail": "Only students can perform self check-in.", "code": "NOT_STUDENT"}, status=403)
        ser = SelfCheckInSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            record = self_check_in(
                session=session,
                student=request.user,
                latitude=ser.validated_data["latitude"],
                longitude=ser.validated_data["longitude"],
                accuracy_m=ser.validated_data["accuracy_m"],
                client_metadata=ser.validated_data.get("client_metadata") or {},
            )
        except Exception as e:
            if e.__class__.__name__ == "PermissionDenied":
                return Response({"detail": str(e), "code": "PERMISSION_DENIED"}, status=403)
            if hasattr(e, "message_dict"):
                return Response(e.message_dict, status=400)
            if hasattr(e, "messages"):
                # ValidationError from Django
                msg = e.messages[0] if e.messages else str(e)
                if isinstance(msg, dict):
                    return Response(msg, status=400)
                return Response({"detail": str(msg)}, status=400)
            # our service raises DRF/Django ValidationError with dict
            try:
                if isinstance(e.args[0], dict):
                    return Response(e.args[0], status=400)
            except Exception:
                pass
            return Response({"detail": str(e)}, status=400)
        return Response({
            "detail": "Attendance check-in accepted.",
            "record": AttendanceRecordSerializer(record, context={"request": request}).data,
        }, status=201)

    @action(detail=True, methods=["get"], url_path="check-in-attempts")
    def check_in_attempts(self, request, pk=None):
        session = self.get_object()
        if not (can_manage_session(request.user, session) or is_admin(request.user) or is_officer(request.user)):
            return Response({"detail":"Not allowed."}, status=403)
        qs = AttendanceCheckInAttempt.objects.filter(attendance_session=session).select_related("student").order_by("-attempted_at")
        return Response(AttendanceCheckInAttemptSerializer(qs[:200], many=True).data)

    @action(detail=True, methods=["get"], url_path="progress")
    def progress(self, request, pk=None):
        session = self.get_object()
        if not (can_manage_session(request.user, session) or is_admin(request.user) or is_officer(request.user) or self._is_cr_for_session(request.user, session)):
            return Response({"detail":"Not allowed."}, status=403)
        total = get_enrolled_students(session).count()
        checked = session.records.filter(status__in=[AttendanceRecord.Status.PRESENT, AttendanceRecord.Status.LATE, AttendanceRecord.Status.EXCUSED]).count()
        present = session.records.filter(status=AttendanceRecord.Status.PRESENT).count()
        absent = session.records.filter(status=AttendanceRecord.Status.ABSENT).count()
        late = session.records.filter(status=AttendanceRecord.Status.LATE).count()
        excused = session.records.filter(status=AttendanceRecord.Status.EXCUSED).count()
        return Response({
            "session_id": session.id,
            "total_eligible_students": total,
            "checked_in_count": checked,
            "not_checked_in_count": max(total - session.records.count(), 0),
            "present": present, "absent": absent, "late": late, "excused": excused,
            "status": session.status,
        })


class AttendanceRecordViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AttendanceRecordSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = AttendanceRecord.objects.select_related("attendance_session","attendance_session__course","attendance_session__class_group","student","marked_by").prefetch_related("history").all()
        user = self.request.user
        p = self.request.query_params
        if p.get("attendance_session"):
            qs = qs.filter(attendance_session_id=p.get("attendance_session"))
        if p.get("student"):
            qs = qs.filter(student_id=p.get("student"))
        if p.get("course"):
            qs = qs.filter(attendance_session__course_id=p.get("course"))
        if p.get("status"):
            qs = qs.filter(status=p.get("status"))
        if is_admin(user) or is_officer(user):
            return qs
        if is_lecturer(user):
            return qs.filter(attendance_session__lecturer=user)
        if is_student(user):
            # CR can read assigned class-group records; student can always read own.
            own = Q(student=user)
            if has_role(user, {"CR"}):
                cr_q = ClassRepresentativeAssignment.objects.filter(user=user, is_active=True)
                class_ids = list(cr_q.values_list("class_group_id", flat=True))
                own = own | Q(attendance_session__class_group_id__in=class_ids)
            return qs.filter(own).distinct()
        return qs.none()


class MyAttendanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_student(request.user):
            return Response({"detail":"Student role required."}, status=403)
        qs = AttendanceRecord.objects.select_related("attendance_session","attendance_session__course","attendance_session__academic_period","marked_by").filter(
            student=request.user
        ).exclude(attendance_session__status=AttendanceSession.Status.CANCELLED)
        p = request.query_params
        if p.get("course"):
            qs = qs.filter(attendance_session__course_id=p.get("course"))
        if p.get("academic_period"):
            qs = qs.filter(attendance_session__academic_period_id=p.get("academic_period"))
        if p.get("date_from"):
            qs = qs.filter(attendance_session__session_date__gte=p.get("date_from"))
        if p.get("date_to"):
            qs = qs.filter(attendance_session__session_date__lte=p.get("date_to"))
        qs = qs.filter(attendance_session__status__in=[AttendanceSession.Status.COMPLETED, AttendanceSession.Status.LOCKED])
        data = AttendanceRecordSerializer(qs.order_by("-attendance_session__session_date","-attendance_session__start_time"), many=True, context={"request":request}).data
        return Response(data)


class MyAttendanceSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_student(request.user):
            return Response({"detail":"Student role required."}, status=403)
        p = request.query_params
        course_id = p.get("course")
        if not course_id:
            return Response({"detail":"course query parameter is required."}, status=400)
        course = get_object_or_404(Course, pk=course_id)
        period = AcademicPeriod.objects.filter(pk=p.get("academic_period")).first() if p.get("academic_period") else None
        stats = student_course_stats(student=request.user, course=course, academic_period=period, date_from=p.get("date_from"), date_to=p.get("date_to"))
        stats.update({"course": course.id, "course_code": course.code, "course_name": course.name, "academic_period": period.id if period else None})
        return Response(stats)


class MyActiveAttendanceSessionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_student(request.user):
            return Response({"detail":"Student role required."}, status=403)
        now = timezone.now()
        enrolled = StudentCourseEnrolment.objects.filter(student=request.user, is_active=True)
        q = Q()
        for e in enrolled:
            q |= Q(course_id=e.course_id, academic_period_id=e.academic_period_id, class_group_id=e.class_group_id)
        if not q:
            return Response([])
        qs = AttendanceSession.objects.filter(q, status=AttendanceSession.Status.OPEN).select_related("course","class_group","lecturer","classroom","academic_period").order_by("-session_date","-start_time")
        # only those within window when window configured
        out = []
        for s in qs:
            if s.check_in_opens_at and now < s.check_in_opens_at:
                continue
            if s.check_in_closes_at and now > s.check_in_closes_at:
                continue
            existing = AttendanceRecord.objects.filter(attendance_session=s, student=request.user).first()
            out.append({
                **AttendanceSessionSerializer(s, context={"request": request}).data,
                "already_checked_in": bool(existing),
                "my_record_status": existing.status if existing else None,
                "my_check_in_time": existing.check_in_time if existing else None,
            })
        return Response(out)


class AttendanceReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        report_type = request.query_params.get("type", "course")
        if report_type == "student":
            return self.student_report(request)
        if report_type == "course":
            return self.course_report(request)
        if report_type == "class-group":
            return self.class_group_report(request)
        return Response({"detail":"Invalid type. Use student, course, or class-group."}, status=400)

    def student_report(self, request):
        user = request.user
        student_id = request.query_params.get("student_id")
        if is_student(user) and not (is_admin(user) or is_officer(user) or is_lecturer(user) or has_role(user, {"CR"})):
            student_id = user.id
        elif is_student(user) and has_role(user, {"CR"}) and not student_id:
            student_id = user.id
        elif not (is_admin(user) or is_officer(user) or is_lecturer(user) or has_role(user, {"CR"})):
            return Response({"detail":"Not allowed."}, status=403)
        if not student_id:
            return Response({"detail":"student_id is required."}, status=400)
        from accounts.models import User
        student = get_object_or_404(User, pk=student_id)
        if is_lecturer(user) and not (is_admin(user) or is_officer(user)):
            allowed = AttendanceRecord.objects.filter(student=student, attendance_session__lecturer=user).exists()
            if not allowed:
                return Response({"detail":"Not allowed."}, status=403)
        if has_role(user, {"CR"}) and not (is_admin(user) or is_officer(user) or is_lecturer(user)) and str(student.id) != str(user.id):
            # CR may only view students in assigned class groups
            allowed = AttendanceRecord.objects.filter(student=student, attendance_session__class_group__representative_assignments__user=user, attendance_session__class_group__representative_assignments__is_active=True).exists()
            if not allowed:
                return Response({"detail":"Not allowed."}, status=403)
        course_id = request.query_params.get("course")
        if not course_id:
            return Response({"detail":"course is required."}, status=400)
        course = get_object_or_404(Course, pk=course_id)
        period = AcademicPeriod.objects.filter(pk=request.query_params.get("academic_period")).first() if request.query_params.get("academic_period") else None
        stats = student_course_stats(student=student, course=course, academic_period=period, date_from=request.query_params.get("date_from"), date_to=request.query_params.get("date_to"))
        profile = getattr(student, "student_profile", None)
        stats.update({
            "student": {"id": student.id, "username": student.username, "full_name": f"{student.first_name} {student.last_name}".strip(), "registration_number": profile.registration_number if profile else None},
            "course": {"id": course.id, "code": course.code, "name": course.name},
            "academic_period": period.id if period else None,
        })
        return Response(stats)

    def course_report(self, request):
        user = request.user
        if not (is_admin(user) or is_officer(user) or is_lecturer(user) or has_role(user, {"CR"})):
            return Response({"detail":"Not allowed."}, status=403)
        course_id = request.query_params.get("course")
        class_group_id = request.query_params.get("class_group")
        period_id = request.query_params.get("academic_period")
        if not (course_id and class_group_id and period_id):
            return Response({"detail":"course, class_group, and academic_period are required."}, status=400)
        course = get_object_or_404(Course, pk=course_id)
        class_group = get_object_or_404(ClassGroup, pk=class_group_id)
        period = get_object_or_404(AcademicPeriod, pk=period_id)
        if is_lecturer(user) and not (is_admin(user) or is_officer(user)):
            owns = AttendanceSession.objects.filter(course=course, class_group=class_group, academic_period=period, lecturer=user).exists()
            if not owns:
                return Response({"detail":"Not allowed."}, status=403)
        if has_role(user, {"CR"}) and not (is_admin(user) or is_officer(user) or is_lecturer(user)):
            if not ClassRepresentativeAssignment.objects.filter(user=user, is_active=True, class_group=class_group, academic_period=period).exists():
                return Response({"detail":"Not allowed."}, status=403)
        enrolments = StudentCourseEnrolment.objects.filter(course=course, class_group=class_group, academic_period=period, is_active=True).select_related("student","student__student_profile")
        rows = []
        for e in enrolments:
            stats = student_course_stats(student=e.student, course=course, academic_period=period, date_from=request.query_params.get("date_from"), date_to=request.query_params.get("date_to"))
            prof = getattr(e.student, "student_profile", None)
            rows.append({
                "student_id": e.student_id,
                "username": e.student.username,
                "registration_number": prof.registration_number if prof else None,
                **stats
            })
        return Response({"course": course.code, "class_group": class_group.group_code, "academic_period": period.id, "results": rows})

    def class_group_report(self, request):
        user = request.user
        if not (is_admin(user) or is_officer(user) or is_lecturer(user) or has_role(user, {"CR"})):
            return Response({"detail":"Not allowed."}, status=403)
        class_group_id = request.query_params.get("class_group")
        period_id = request.query_params.get("academic_period")
        if not (class_group_id and period_id):
            return Response({"detail":"class_group and academic_period are required."}, status=400)
        class_group = get_object_or_404(ClassGroup, pk=class_group_id)
        period = get_object_or_404(AcademicPeriod, pk=period_id)
        if has_role(user, {"CR"}) and not (is_admin(user) or is_officer(user) or is_lecturer(user)):
            if not ClassRepresentativeAssignment.objects.filter(user=user, is_active=True, class_group=class_group, academic_period=period).exists():
                return Response({"detail":"Not allowed."}, status=403)
        enrolments = StudentCourseEnrolment.objects.filter(class_group=class_group, academic_period=period, is_active=True).select_related("student","student__student_profile","course")
        students = {}
        for e in enrolments:
            if is_lecturer(user) and not (is_admin(user) or is_officer(user)):
                if not AttendanceSession.objects.filter(course=e.course, class_group=class_group, academic_period=period, lecturer=user).exists():
                    continue
            stats = student_course_stats(student=e.student, course=e.course, academic_period=period)
            key = e.student_id
            if key not in students:
                prof = getattr(e.student, "student_profile", None)
                students[key] = {"student_id": e.student_id, "username": e.student.username, "registration_number": prof.registration_number if prof else None, "courses": [], "total_eligible_sessions":0, "present":0,"absent":0,"late":0,"excused":0}
            students[key]["courses"].append({"course": e.course.code, **stats})
            for k in ["total_eligible_sessions","present","absent","late","excused"]:
                students[key][k] += stats[k]
        results = []
        for s in students.values():
            s["attendance_percentage"] = attendance_percentage(s["present"], s["late"], s["total_eligible_sessions"])
            results.append(s)
        low = [r for r in results if r["total_eligible_sessions"] > 0 and r["attendance_percentage"] < 75]
        return Response({"class_group": class_group.group_code, "academic_period": period.id, "results": results, "low_attendance": low, "warning_threshold_percent": 75, "warning_note": "Threshold is configurable/internal and not an official Mzumbe University policy."})
