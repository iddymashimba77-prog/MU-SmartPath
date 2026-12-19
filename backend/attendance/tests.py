from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User, Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
from timetable.models import TimetableEntry
from attendance.models import AttendanceSession, AttendanceRecord, AttendanceHistory
from attendance.services import attendance_percentage


class AttendanceApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.role_admin = Role.objects.create(code="ADMIN", name="Admin")
        self.role_student = Role.objects.create(code="STUDENT", name="Student")
        self.role_lecturer = Role.objects.create(code="LECTURER", name="Lecturer")
        self.role_officer = Role.objects.create(code="OFFICER", name="Officer")

        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FOS", code="FOS")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSCCS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2025/2026", start_date="2025-10-01", end_date="2026-02-01")
        self.course = Course.objects.create(department=dept, name="Programming", code="CS101")
        self.course2 = Course.objects.create(department=dept, name="Databases", code="CS102")
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="BSCCS-Y1")

        self.admin = User.objects.create_user(username="admin1", password="pass12345")
        UserRole.objects.create(user=self.admin, role=self.role_admin)
        self.lecturer = User.objects.create_user(username="lec1", password="pass12345")
        UserRole.objects.create(user=self.lecturer, role=self.role_lecturer)
        StaffProfile.objects.create(user=self.lecturer, staff_number="STF1", department=dept)
        self.lecturer2 = User.objects.create_user(username="lec2", password="pass12345")
        UserRole.objects.create(user=self.lecturer2, role=self.role_lecturer)
        StaffProfile.objects.create(user=self.lecturer2, staff_number="STF2", department=dept)

        self.student = User.objects.create_user(username="stud1", password="pass12345", first_name="A", last_name="B")
        UserRole.objects.create(user=self.student, role=self.role_student)
        StudentProfile.objects.create(user=self.student, registration_number="REG1", programme=prog, class_group=self.group)
        self.student2 = User.objects.create_user(username="stud2", password="pass12345")
        UserRole.objects.create(user=self.student2, role=self.role_student)
        StudentProfile.objects.create(user=self.student2, registration_number="REG2", programme=prog, class_group=self.group)

        LecturerCourseAssignment.objects.create(lecturer=self.lecturer, course=self.course, academic_period=self.period, class_group=self.group)
        StudentCourseEnrolment.objects.create(student=self.student, course=self.course, academic_period=self.period, class_group=self.group)
        StudentCourseEnrolment.objects.create(student=self.student2, course=self.course, academic_period=self.period, class_group=self.group)

        self.timetable = TimetableEntry.objects.create(
            course=self.course, academic_period=self.period, class_group=self.group, lecturer=self.lecturer,
            day_of_week=0, start_time="08:00:00", end_time="10:00:00", venue="Room 1", status=TimetableEntry.Status.PUBLISHED
        )

    def auth(self, user):
        self.client.force_authenticate(user=user)

    def create_session(self):
        self.auth(self.lecturer)
        res = self.client.post("/api/v1/attendance/sessions/", {
            "course": self.course.id,
            "academic_period": self.period.id,
            "class_group": self.group.id,
            "lecturer": self.lecturer.id,
            "timetable_entry": self.timetable.id,
            "session_date": "2025-10-06",  # Monday
            "start_time": "08:00:00",
            "end_time": "10:00:00",
            "session_type": "LECTURE",
            "topic_or_description": "Intro"
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        return res.data

    def test_create_session_and_permissions(self):
        data = self.create_session()
        self.assertEqual(data["status"], "DRAFT")
        # unauthorized lecturer cannot create for unassigned course
        self.auth(self.lecturer2)
        res = self.client.post("/api/v1/attendance/sessions/", {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lecturer2.id, "session_date": "2025-10-06", "start_time": "08:00:00", "end_time": "10:00:00"
        }, format="json")
        self.assertEqual(res.status_code, 400)

        # student cannot create
        self.auth(self.student)
        res = self.client.post("/api/v1/attendance/sessions/", {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lecturer.id, "session_date": "2025-10-06", "start_time": "08:00:00", "end_time": "10:00:00"
        }, format="json")
        self.assertEqual(res.status_code, 403)

    def test_bulk_mark_complete_lock_and_correction_history(self):
        session = self.create_session()
        sid = session["id"]
        # open
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/open/", {}, format="json")
        self.assertEqual(res.status_code, 200)
        # eligible students
        res = self.client.get(f"/api/v1/attendance/sessions/{sid}/eligible-students/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 2)

        # bulk mark
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {
            "records": [
                {"student_id": self.student.id, "status": "PRESENT"},
                {"student_id": self.student2.id, "status": "ABSENT"},
            ]
        }, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(AttendanceRecord.objects.filter(attendance_session_id=sid).count(), 2)

        # duplicate bulk doesn't create duplicates
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {
            "records": [
                {"student_id": self.student.id, "status": "PRESENT"},
                {"student_id": self.student2.id, "status": "ABSENT"},
            ]
        }, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(AttendanceRecord.objects.filter(attendance_session_id=sid).count(), 2)

        # complete
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/complete/", {}, format="json")
        self.assertEqual(res.status_code, 200)
        # correction after completion requires reason
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {
            "records": [{"student_id": self.student2.id, "status": "LATE"}]
        }, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {
            "correction_reason": "Lecturer correction",
            "records": [{"student_id": self.student2.id, "status": "LATE"}]
        }, format="json")
        self.assertEqual(res.status_code, 200)
        rec = AttendanceRecord.objects.get(attendance_session_id=sid, student=self.student2)
        self.assertEqual(rec.status, "LATE")
        self.assertTrue(AttendanceHistory.objects.filter(attendance_record=rec, action="CORRECTED").exists())

        # lock
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/lock/", {}, format="json")
        self.assertEqual(res.status_code, 200)
        # cannot mark locked
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {
            "correction_reason": "x",
            "records": [{"student_id": self.student2.id, "status": "PRESENT"}]
        }, format="json")
        self.assertEqual(res.status_code, 400)

    def test_student_only_sees_own_attendance_and_cannot_mark(self):
        session = self.create_session()
        sid = session["id"]
        self.client.post(f"/api/v1/attendance/sessions/{sid}/open/", {}, format="json")
        self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {"records": [
            {"student_id": self.student.id, "status": "PRESENT"},
            {"student_id": self.student2.id, "status": "ABSENT"},
        ]}, format="json")
        self.client.post(f"/api/v1/attendance/sessions/{sid}/complete/", {}, format="json")

        self.auth(self.student)
        res = self.client.get("/api/v1/attendance/my-attendance/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["student"], self.student.id)

        # cannot access other's record by records endpoint
        other_rec = AttendanceRecord.objects.get(attendance_session_id=sid, student=self.student2)
        res = self.client.get(f"/api/v1/attendance/records/{other_rec.id}/")
        self.assertEqual(res.status_code, 404)

        # cannot mark
        res = self.client.post(f"/api/v1/attendance/sessions/{sid}/mark/", {"records": []}, format="json")
        self.assertIn(res.status_code, (400,403))

    def test_reports_and_percentage_logic(self):
        # two sessions
        s1 = self.create_session()
        self.client.post(f"/api/v1/attendance/sessions/{s1['id']}/open/", {}, format="json")
        self.client.post(f"/api/v1/attendance/sessions/{s1['id']}/mark/", {"records": [
            {"student_id": self.student.id, "status": "PRESENT"},
            {"student_id": self.student2.id, "status": "ABSENT"},
        ]}, format="json")
        self.client.post(f"/api/v1/attendance/sessions/{s1['id']}/complete/", {}, format="json")

        self.auth(self.lecturer)
        res2 = self.client.post("/api/v1/attendance/sessions/", {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lecturer.id, "session_date": "2025-10-13", "start_time": "08:00:00", "end_time": "10:00:00", "session_type":"LECTURE"
        }, format="json")
        sid2 = res2.data["id"]
        self.client.post(f"/api/v1/attendance/sessions/{sid2}/open/", {}, format="json")
        self.client.post(f"/api/v1/attendance/sessions/{sid2}/mark/", {"records": [
            {"student_id": self.student.id, "status": "LATE"},
            {"student_id": self.student2.id, "status": "EXCUSED"},
        ]}, format="json")
        self.client.post(f"/api/v1/attendance/sessions/{sid2}/complete/", {}, format="json")

        # cancelled session excluded
        res3 = self.client.post("/api/v1/attendance/sessions/", {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lecturer.id, "session_date": "2025-10-20", "start_time": "08:00:00", "end_time": "10:00:00", "session_type":"LECTURE"
        }, format="json")
        sid3 = res3.data["id"]
        self.client.post(f"/api/v1/attendance/sessions/{sid3}/cancel/", {"reason":"Holiday"}, format="json")

        # percentage logic
        self.assertEqual(attendance_percentage(1,1,2), 100.0)
        self.assertEqual(attendance_percentage(0,0,0), 0.0)

        # student summary
        self.auth(self.student)
        res = self.client.get(f"/api/v1/attendance/my-attendance/summary/?course={self.course.id}&academic_period={self.period.id}")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["present"], 1)
        self.assertEqual(res.data["late"], 1)
        self.assertEqual(res.data["excused"], 0)
        self.assertEqual(res.data["total_eligible_sessions"], 2)
        self.assertEqual(res.data["attendance_percentage"], 100.0)

        self.auth(self.lecturer)
        res = self.client.get(f"/api/v1/attendance/reports/?type=course&course={self.course.id}&class_group={self.group.id}&academic_period={self.period.id}")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data["results"]), 2)

    def test_cancelled_excluded_and_no_division_by_zero(self):
        session = self.create_session()
        sid = session["id"]
        self.client.post(f"/api/v1/attendance/sessions/{sid}/cancel/", {"reason":"No class"}, format="json")
        self.auth(self.student)
        res = self.client.get(f"/api/v1/attendance/my-attendance/summary/?course={self.course.id}&academic_period={self.period.id}")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["total_eligible_sessions"], 0)
        self.assertEqual(res.data["attendance_percentage"], 0.0)

from django.core.exceptions import ValidationError as DjangoValidationError
from attendance.models import Classroom, AttendanceCheckInAttempt
from attendance.services import evaluate_geofence, self_check_in


class AttendanceGeofenceTests(TestCase):
    def setUp(self):
        self.role_admin = Role.objects.create(code="ADMIN", name="Admin")
        self.role_student = Role.objects.create(code="STUDENT", name="Student")
        self.role_lecturer = Role.objects.create(code="LECTURER", name="Lecturer")
        self.role_cr = Role.objects.create(code="CR", name="CR")
        campus = Campus.objects.create(name="Main2", code="MAIN2")
        faculty = Faculty.objects.create(campus=campus, name="FOS2", code="FOS2")
        dept = Department.objects.create(faculty=faculty, name="CS2", code="CS2")
        prog = Programme.objects.create(department=dept, name="BSc IT", code="BSCIT", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01")
        self.course = Course.objects.create(department=dept, name="Networks", code="IT101")
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="BSCIT-Y1")
        self.admin = User.objects.create_user(username="admin2", password="pass12345")
        UserRole.objects.create(user=self.admin, role=self.role_admin)
        self.lecturer = User.objects.create_user(username="lec3", password="pass12345")
        UserRole.objects.create(user=self.lecturer, role=self.role_lecturer)
        StaffProfile.objects.create(user=self.lecturer, staff_number="STF3", department=dept)
        self.student = User.objects.create_user(username="stud3", password="pass12345")
        UserRole.objects.create(user=self.student, role=self.role_student)
        StudentProfile.objects.create(user=self.student, registration_number="REG3", programme=prog, class_group=self.group)
        self.other_student = User.objects.create_user(username="stud4", password="pass12345")
        UserRole.objects.create(user=self.other_student, role=self.role_student)
        StudentProfile.objects.create(user=self.other_student, registration_number="REG4", programme=prog, class_group=self.group)
        LecturerCourseAssignment.objects.create(lecturer=self.lecturer, course=self.course, academic_period=self.period, class_group=self.group)
        StudentCourseEnrolment.objects.create(student=self.student, course=self.course, academic_period=self.period, class_group=self.group)
        self.classroom = Classroom.objects.create(name="Room A", code="A-101", latitude="-6.800000", longitude="39.283300", geofence_width_m=50, geofence_length_m=50, max_gps_accuracy_m=50, created_by=self.admin)
        self.session = AttendanceSession.objects.create(
            course=self.course, academic_period=self.period, class_group=self.group, lecturer=self.lecturer,
            classroom=self.classroom, session_date="2026-10-05", start_time="08:00:00", end_time="10:00:00",
            status=AttendanceSession.Status.OPEN, geofence_required=True, created_by=self.lecturer,
            check_in_opens_at=timezone.now() - timezone.timedelta(minutes=10),
            check_in_closes_at=timezone.now() + timezone.timedelta(minutes=30),
        )
        self.client = APIClient()

    def test_geofence_center_inside_outside(self):
        # center
        r = evaluate_geofence(classroom=self.classroom, latitude=-6.8, longitude=39.2833)
        self.assertTrue(r["ok"])
        # inside ~10m north (approx)
        r = evaluate_geofence(classroom=self.classroom, latitude=-6.79991, longitude=39.2833)
        self.assertTrue(r["ok"])
        # outside north >25m
        r = evaluate_geofence(classroom=self.classroom, latitude=-6.7995, longitude=39.2833)
        self.assertFalse(r["ok"])
        # outside east
        r = evaluate_geofence(classroom=self.classroom, latitude=-6.8, longitude=39.2838)
        self.assertFalse(r["ok"])
        # invalid/no coords
        c = Classroom(name="NoCoords", code="NC", geofence_width_m=50, geofence_length_m=50)
        r = evaluate_geofence(classroom=c, latitude=-6.8, longitude=39.2833)
        self.assertFalse(r["ok"])

    def test_self_check_in_success(self):
        rec = self_check_in(session=self.session, student=self.student, latitude=-6.80001, longitude=39.28331, accuracy_m=10, client_metadata={"ua":"test"})
        self.assertEqual(rec.status, "PRESENT")
        self.assertEqual(rec.source, AttendanceRecord.Source.GPS_SELF_CHECK_IN)
        self.assertTrue(AttendanceCheckInAttempt.objects.filter(attendance_session=self.session, student=self.student, result="ACCEPTED").exists())

    def test_self_check_in_rejects_outside(self):
        with self.assertRaises(Exception):
            self_check_in(session=self.session, student=self.student, latitude=-6.7990, longitude=39.2833, accuracy_m=10)
        self.assertFalse(AttendanceRecord.objects.filter(attendance_session=self.session, student=self.student).exists())
        attempt = AttendanceCheckInAttempt.objects.get(attendance_session=self.session, student=self.student)
        self.assertEqual(attempt.result, "REJECTED")
        self.assertEqual(attempt.failure_reason, "OUTSIDE_GEOFENCE")

    def test_self_check_in_rejects_poor_accuracy_duplicate_and_not_enrolled(self):
        with self.assertRaises(Exception):
            self_check_in(session=self.session, student=self.student, latitude=-6.8, longitude=39.2833, accuracy_m=120)
        self.assertEqual(AttendanceCheckInAttempt.objects.latest("id").failure_reason, "POOR_GPS_ACCURACY")
        # success then duplicate
        self_check_in(session=self.session, student=self.student, latitude=-6.8, longitude=39.2833, accuracy_m=10)
        with self.assertRaises(Exception):
            self_check_in(session=self.session, student=self.student, latitude=-6.8, longitude=39.2833, accuracy_m=10)
        self.assertEqual(AttendanceCheckInAttempt.objects.latest("id").failure_reason, "ALREADY_CHECKED_IN")
        # not enrolled
        with self.assertRaises(Exception):
            self_check_in(session=self.session, student=self.other_student, latitude=-6.8, longitude=39.2833, accuracy_m=10)
        self.assertEqual(AttendanceCheckInAttempt.objects.latest("id").failure_reason, "NOT_ELIGIBLE")

    def test_self_check_in_rejects_closed_session(self):
        self.session.status = AttendanceSession.Status.COMPLETED
        self.session.save()
        with self.assertRaises(Exception):
            self_check_in(session=self.session, student=self.student, latitude=-6.8, longitude=39.2833, accuracy_m=10)
        self.assertEqual(AttendanceCheckInAttempt.objects.latest("id").failure_reason, "SESSION_NOT_OPEN")

    def test_check_in_endpoint_requires_student_and_session_open(self):
        self.client.force_authenticate(user=self.student)
        res = self.client.post(f"/api/v1/attendance/sessions/{self.session.id}/check-in/", {"latitude":"-6.8000","longitude":"39.2833","accuracy_m":"10"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        # duplicate
        res = self.client.post(f"/api/v1/attendance/sessions/{self.session.id}/check-in/", {"latitude":"-6.8000","longitude":"39.2833","accuracy_m":"10"}, format="json")
        self.assertEqual(res.status_code, 400)
        # lecturer cannot self check-in
        self.client.force_authenticate(user=self.lecturer)
        res = self.client.post(f"/api/v1/attendance/sessions/{self.session.id}/check-in/", {"latitude":"-6.8000","longitude":"39.2833","accuracy_m":"10"}, format="json")
        self.assertEqual(res.status_code, 403)

    def test_session_open_requires_geofence_when_required(self):
        s2 = AttendanceSession.objects.create(
            course=self.course, academic_period=self.period, class_group=self.group, lecturer=self.lecturer,
            classroom=None, session_date="2026-10-06", start_time="08:00:00", end_time="10:00:00",
            status=AttendanceSession.Status.DRAFT, geofence_required=True, created_by=self.lecturer,
        )
        self.client.force_authenticate(user=self.lecturer)
        res = self.client.post(f"/api/v1/attendance/sessions/{s2.id}/open/", {}, format="json")
        self.assertEqual(res.status_code, 400)
