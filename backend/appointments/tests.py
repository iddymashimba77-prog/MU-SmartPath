from datetime import date, time, timedelta
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, ClassGroup
from leadership.models import ClassRepresentativeAssignment
from appointments.models import StaffAvailability, AppointmentSlot, Appointment, QueueEntry, AvailabilityException

User = get_user_model()

class AppointmentQueueTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        for code,name in [("ADMIN","Admin"),("STUDENT","Student"),("CR","CR"),("LECTURER","Lecturer"),("OFFICER","Officer")]:
            Role.objects.get_or_create(code=code, defaults={"name":name})
        self.student_role = Role.objects.get(code="STUDENT")
        self.cr_role = Role.objects.get(code="CR")
        self.lec_role = Role.objects.get(code="LECTURER")
        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FST", code="FST")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Year 1", year_of_study=1, group_code="BSC-CS-Y1-26")
        self.staff = User.objects.create_user(username="lect1", password="StrongPass123!")
        UserRole.objects.create(user=self.staff, role=self.lec_role)
        StaffProfile.objects.create(user=self.staff, staff_number="STAFF-001", department=dept)

        self.student = User.objects.create_user(username="student1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=self.student_role)
        StudentProfile.objects.create(user=self.student, registration_number="STU-001", programme=prog, class_group=self.group)

        self.cr = User.objects.create_user(username="cr1", password="StrongPass123!")
        UserRole.objects.create(user=self.cr, role=self.student_role)
        UserRole.objects.create(user=self.cr, role=self.cr_role)
        StudentProfile.objects.create(user=self.cr, registration_number="STU-CR-001", programme=prog, class_group=self.group)
        ClassRepresentativeAssignment.objects.create(user=self.cr, class_group=self.group, academic_period=self.period, start_date="2026-10-01", is_active=True)

        self.other_staff = User.objects.create_user(username="lect2", password="StrongPass123!")
        UserRole.objects.create(user=self.other_staff, role=self.lec_role)
        StaffProfile.objects.create(user=self.other_staff, staff_number="STAFF-002", department=dept)

        self.future_date = (timezone.localdate() + timedelta(days=7)).isoformat()

    def auth(self, user):
        self.client.force_authenticate(user=user)

    def create_availability_and_slots(self):
        self.auth(self.staff)
        r = self.client.post("/api/v1/availability/", {
            "staff": self.staff.id, "date": self.future_date, "start_time":"09:00:00","end_time":"10:00:00",
            "slot_duration_minutes":30, "max_appointments_per_slot":1, "location":"Office 1","meeting_method":"In-person","is_active":True
        }, format="json")
        self.assertEqual(r.status_code, 201)
        avail_id = r.data["id"]
        g = self.client.post(f"/api/v1/availability/{avail_id}/generate-slots/", {"start_date":self.future_date, "end_date":self.future_date}, format="json")
        self.assertEqual(g.status_code, 200)
        slots = list(AppointmentSlot.objects.filter(staff=self.staff, date=self.future_date).order_by("start_time"))
        self.assertEqual(len(slots), 2)
        return slots

    def test_availability_permissions_and_validation(self):
        # staff creates own
        slots = self.create_availability_and_slots()
        # staff cannot manage other staff availability
        self.auth(self.staff)
        r = self.client.post("/api/v1/availability/", {
            "staff": self.other_staff.id, "date": self.future_date, "start_time":"11:00:00","end_time":"12:00:00",
            "slot_duration_minutes":30, "max_appointments_per_slot":1, "is_active":True
        }, format="json")
        # endpoint forces staff to self for non-admin
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["staff"], self.staff.id)

        # invalid range
        r2 = self.client.post("/api/v1/availability/", {
            "staff": self.staff.id, "date": self.future_date, "start_time":"12:00:00","end_time":"11:00:00",
            "slot_duration_minutes":30, "max_appointments_per_slot":1
        }, format="json")
        self.assertEqual(r2.status_code, 400)

    def test_booking_staff_assign_and_queue_flow(self):
        slots = self.create_availability_and_slots()
        # student submits request (CR-mediated)
        self.auth(self.student)
        r = self.client.post("/api/v1/appointments/", {
            "staff": self.staff.id, "booking_mode":"STAFF_ASSIGN", "purpose":"Consultation"
        }, format="json")
        self.assertEqual(r.status_code, 201)
        appt_id = r.data["id"]
        appt = Appointment.objects.get(pk=appt_id)
        self.assertEqual(appt.status, Appointment.Status.REQUESTED)
        self.assertEqual(appt.routed_through_cr_id, self.cr.id)

        # CR forwards
        self.auth(self.cr)
        f = self.client.post(f"/api/v1/appointments/{appt_id}/forward/", {"note":"forward"}, format="json")
        self.assertEqual(f.status_code, 200)

        # staff assigns slot (staff_assign)
        self.auth(self.staff)
        a = self.client.post(f"/api/v1/appointments/{appt_id}/assign-slot/", {"slot_id": slots[0].id, "note":"assigned"}, format="json")
        self.assertEqual(a.status_code, 200)
        appt.refresh_from_db()
        self.assertEqual(appt.status, Appointment.Status.CONFIRMED)
        self.assertEqual(appt.slot_id, slots[0].id)

        # double booking prevented
        self.auth(self.student)
        r2 = self.client.post("/api/v1/appointments/", {"staff": self.staff.id, "booking_mode":"STUDENT_SELECT", "purpose":"Another"}, format="json")
        appt2 = r2.data["id"]
        self.auth(self.cr)
        self.client.post(f"/api/v1/appointments/{appt2}/forward/", {}, format="json")
        self.auth(self.staff)
        self.client.post(f"/api/v1/appointments/{appt2}/approve/", {"booking_mode":"STUDENT_SELECT"}, format="json")
        self.auth(self.student)
        sel = self.client.post(f"/api/v1/appointments/{appt2}/select-slot/", {"slot_id": slots[0].id}, format="json")
        self.assertEqual(sel.status_code, 400)

        # queue check-in and flow
        self.auth(self.student)
        ci = self.client.post("/api/v1/queues/check-in/", {"appointment_id": appt_id}, format="json")
        self.assertEqual(ci.status_code, 201)
        self.assertEqual(ci.data["queue_number"], 1)

        self.auth(self.staff)
        cn = self.client.post("/api/v1/queues/call-next/", {"staff_id": self.staff.id, "service_date": self.future_date}, format="json")
        self.assertEqual(cn.status_code, 200)
        qid = cn.data["id"]
        st = self.client.post(f"/api/v1/queues/{qid}/start-serving/", {}, format="json")
        self.assertEqual(st.status_code, 200)
        done = self.client.post(f"/api/v1/queues/{qid}/complete/", {}, format="json")
        self.assertEqual(done.status_code, 200)
        entry = QueueEntry.objects.get(pk=qid)
        self.assertEqual(entry.status, QueueEntry.Status.COMPLETED)

    def test_student_select_mode_and_permissions(self):
        slots = self.create_availability_and_slots()
        self.auth(self.student)
        r = self.client.post("/api/v1/appointments/", {"staff": self.staff.id, "booking_mode":"STUDENT_SELECT", "purpose":"Advice"}, format="json")
        appt_id = r.data["id"]
        # cannot select before approval
        sel = self.client.post(f"/api/v1/appointments/{appt_id}/select-slot/", {"slot_id": slots[1].id}, format="json")
        self.assertEqual(sel.status_code, 400)

        self.auth(self.cr)
        self.client.post(f"/api/v1/appointments/{appt_id}/forward/", {}, format="json")
        self.auth(self.staff)
        self.client.post(f"/api/v1/appointments/{appt_id}/approve/", {"booking_mode":"STUDENT_SELECT"}, format="json")
        self.auth(self.student)
        sel2 = self.client.post(f"/api/v1/appointments/{appt_id}/select-slot/", {"slot_id": slots[1].id}, format="json")
        self.assertEqual(sel2.status_code, 200)
        appt = Appointment.objects.get(pk=appt_id)
        self.assertEqual(appt.status, Appointment.Status.CONFIRMED)

        # other student cannot access
        other = User.objects.create_user(username="student2", password="StrongPass123!")
        UserRole.objects.create(user=other, role=self.student_role)
        self.auth(other)
        d = self.client.get(f"/api/v1/appointments/{appt_id}/")
        self.assertEqual(d.status_code, 404)

    def test_invalid_queue_transition(self):
        slots = self.create_availability_and_slots()
        self.auth(self.student)
        r = self.client.post("/api/v1/appointments/", {"staff": self.staff.id, "booking_mode":"STAFF_ASSIGN", "purpose":"X"}, format="json")
        appt_id = r.data["id"]
        self.auth(self.cr)
        self.client.post(f"/api/v1/appointments/{appt_id}/forward/", {}, format="json")
        self.auth(self.staff)
        self.client.post(f"/api/v1/appointments/{appt_id}/assign-slot/", {"slot_id": slots[0].id}, format="json")
        self.auth(self.student)
        ci = self.client.post("/api/v1/queues/check-in/", {"appointment_id": appt_id}, format="json")
        qid = ci.data["id"]
        # cannot complete from WAITING
        self.auth(self.staff)
        bad = self.client.post(f"/api/v1/queues/{qid}/complete/", {}, format="json")
        self.assertEqual(bad.status_code, 400)
