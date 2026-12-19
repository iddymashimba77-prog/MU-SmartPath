from django.test import TestCase
from django.utils import timezone
from datetime import timedelta
from rest_framework.test import APIClient

from accounts.models import User, Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
from appointments.models import AppointmentSlot
from office_hours.models import OfficeHourSchedule, OfficeHourBooking


class OfficeHoursApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.role_admin = Role.objects.create(code="ADMIN", name="Admin")
        self.role_student = Role.objects.create(code="STUDENT", name="Student")
        self.role_lecturer = Role.objects.create(code="LECTURER", name="Lecturer")
        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FOS", code="FOS")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSCCS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2025/2026", start_date="2025-10-01", end_date="2026-02-01")
        self.course = Course.objects.create(department=dept, name="Programming", code="CS101")
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="BSCCS-Y1")

        self.lecturer = User.objects.create_user(username="lec1", password="pass12345")
        UserRole.objects.create(user=self.lecturer, role=self.role_lecturer)
        StaffProfile.objects.create(user=self.lecturer, staff_number="STF1", department=dept)
        self.student = User.objects.create_user(username="stud1", password="pass12345")
        UserRole.objects.create(user=self.student, role=self.role_student)
        StudentProfile.objects.create(user=self.student, registration_number="REG1", programme=prog, class_group=self.group)
        self.student2 = User.objects.create_user(username="stud2", password="pass12345")
        UserRole.objects.create(user=self.student2, role=self.role_student)
        StudentProfile.objects.create(user=self.student2, registration_number="REG2", programme=prog, class_group=self.group)

        LecturerCourseAssignment.objects.create(lecturer=self.lecturer, course=self.course, academic_period=self.period, class_group=self.group)
        StudentCourseEnrolment.objects.create(student=self.student, course=self.course, academic_period=self.period, class_group=self.group)
        # student2 not enrolled

    def auth(self, user):
        self.client.force_authenticate(user=user)

    def test_schedule_publish_book_confirm_cancel_flow(self):
        self.auth(self.lecturer)
        start = (timezone.now() + timedelta(days=1)).replace(hour=9, minute=0, second=0, microsecond=0)
        end = start + timedelta(hours=1)
        res = self.client.post("/api/v1/office-hours/schedules/", {
            "lecturer": self.lecturer.id, "course": self.course.id, "academic_period": self.period.id,
            "start_datetime": start.isoformat(), "end_datetime": end.isoformat(),
            "consultation_duration": 30, "session_mode":"INDIVIDUAL", "maximum_participants":1,
            "location":"Office 1", "meeting_platform":"Zoom", "meeting_link":"https://example.test/meet"
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        sid = res.data["id"]
        res = self.client.post(f"/api/v1/office-hours/schedules/{sid}/publish/", {}, format="json")
        self.assertEqual(res.status_code, 200, res.content)

        # student sees schedule and slots
        self.auth(self.student)
        res = self.client.get("/api/v1/office-hours/schedules/")
        self.assertEqual(res.status_code, 200)
        data = res.data["results"] if isinstance(res.data, dict) and "results" in res.data else res.data
        self.assertTrue(any(s["id"] == sid for s in data))
        # meeting link hidden in schedule list for student
        sched = [s for s in data if s["id"] == sid][0]
        self.assertIsNone(sched["meeting_link"])

        slots = self.client.get(f"/api/v1/office-hours/schedules/{sid}/available-slots/").data
        self.assertGreaterEqual(len(slots), 1)
        slot_id = slots[0]["id"]

        # book
        res = self.client.post("/api/v1/office-hours/bookings/", {"office_hour_schedule": sid, "slot": slot_id, "student_question":"Help"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        bid = res.data["id"]
        self.assertIsNone(res.data["meeting_link"]) # not confirmed yet

        # non-enrolled student cannot book
        self.auth(self.student2)
        res = self.client.post("/api/v1/office-hours/bookings/", {"office_hour_schedule": sid, "slot": slots[1]["id"] if len(slots)>1 else slot_id}, format="json")
        self.assertEqual(res.status_code, 403)

        # lecturer confirms
        self.auth(self.lecturer)
        res = self.client.post(f"/api/v1/office-hours/bookings/{bid}/confirm/", {}, format="json")
        self.assertEqual(res.status_code, 200, res.content)

        # student sees meeting link after confirmation
        self.auth(self.student)
        res = self.client.get(f"/api/v1/office-hours/bookings/{bid}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["meeting_link"], "https://example.test/meet")

        # cancel requires reason
        res = self.client.post(f"/api/v1/office-hours/bookings/{bid}/cancel/", {}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/api/v1/office-hours/bookings/{bid}/cancel/", {"reason":"Can't make it"}, format="json")
        self.assertEqual(res.status_code, 200)

    def test_double_booking_prevented(self):
        self.auth(self.lecturer)
        start = (timezone.now() + timedelta(days=2)).replace(hour=10, minute=0, second=0, microsecond=0)
        end = start + timedelta(minutes=30)
        sched = self.client.post("/api/v1/office-hours/schedules/", {
            "lecturer": self.lecturer.id, "course": self.course.id, "academic_period": self.period.id,
            "start_datetime": start.isoformat(), "end_datetime": end.isoformat(),
            "consultation_duration": 30, "session_mode":"INDIVIDUAL", "maximum_participants":1
        }, format="json").data
        self.client.post(f"/api/v1/office-hours/schedules/{sched['id']}/publish/", {}, format="json")
        self.auth(self.student)
        slots = self.client.get(f"/api/v1/office-hours/schedules/{sched['id']}/available-slots/").data
        slot_id = slots[0]["id"]
        r1 = self.client.post("/api/v1/office-hours/bookings/", {"office_hour_schedule": sched["id"], "slot": slot_id}, format="json")
        self.assertEqual(r1.status_code, 201)
        # another student cannot book same individual slot
        self.auth(self.student2)
        # make student2 eligible
        StudentCourseEnrolment.objects.create(student=self.student2, course=self.course, academic_period=self.period, class_group=ClassGroup.objects.first())
        r2 = self.client.post("/api/v1/office-hours/bookings/", {"office_hour_schedule": sched["id"], "slot": slot_id}, format="json")
        self.assertEqual(r2.status_code, 400)

    def test_office_hour_booking_respects_existing_appointment_slot_booking(self):
        """Cross-module safety: a normal appointment consuming a shared slot blocks office-hour booking."""
        from appointments.models import Appointment, StaffAvailability
        self.auth(self.lecturer)
        start = (timezone.now() + timedelta(days=3)).replace(hour=11, minute=0, second=0, microsecond=0)
        end = start + timedelta(minutes=30)
        sched = self.client.post("/api/v1/office-hours/schedules/", {
            "lecturer": self.lecturer.id, "course": self.course.id, "academic_period": self.period.id,
            "start_datetime": start.isoformat(), "end_datetime": end.isoformat(),
            "consultation_duration": 30, "session_mode":"INDIVIDUAL", "maximum_participants":1
        }, format="json").data
        self.client.post(f"/api/v1/office-hours/schedules/{sched['id']}/publish/", {}, format="json")
        slot = AppointmentSlot.objects.get(staff=self.lecturer, date=start.date(), start_time=start.time())
        # Simulate an already-booked normal appointment occupying this shared slot.
        Appointment.objects.create(
            student=self.student2, staff=self.lecturer, booking_mode="STAFF_ASSIGN",
            appointment_date=slot.date, start_time=slot.start_time, end_time=slot.end_time,
            purpose="Advising", status="CONFIRMED", slot=slot,
        )
        slot.booked_count = 1
        slot.status = AppointmentSlot.Status.BOOKED
        slot.save(update_fields=["booked_count", "status"])

        self.auth(self.student)
        r = self.client.post("/api/v1/office-hours/bookings/", {"office_hour_schedule": sched["id"], "slot": slot.id}, format="json")
        self.assertEqual(r.status_code, 400)

