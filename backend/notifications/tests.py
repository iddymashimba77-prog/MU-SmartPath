from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment
from notifications.models import Notification

User = get_user_model()

class NotificationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        for code,name in [("ADMIN","Admin"),("STUDENT","Student"),("LECTURER","Lecturer"),("CR","CR")]:
            Role.objects.get_or_create(code=code, defaults={"name":name})
        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FST", code="FST")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="G1")
        self.course = Course.objects.create(department=dept, name="Prog", code="CS101")

        self.admin = User.objects.create_user(username="admin1", password="StrongPass123!")
        UserRole.objects.create(user=self.admin, role=Role.objects.get(code="ADMIN"))
        self.lect = User.objects.create_user(username="lect1", password="StrongPass123!")
        UserRole.objects.create(user=self.lect, role=Role.objects.get(code="LECTURER"))
        StaffProfile.objects.create(user=self.lect, staff_number="S1", department=dept)
        self.student = User.objects.create_user(username="stud1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=Role.objects.get(code="STUDENT"))
        StudentProfile.objects.create(user=self.student, registration_number="STU1", programme=prog, class_group=self.group)
        StudentCourseEnrolment.objects.create(student=self.student, course=self.course, academic_period=self.period, class_group=self.group)
        self.student2 = User.objects.create_user(username="stud2", password="StrongPass123!")
        UserRole.objects.create(user=self.student2, role=Role.objects.get(code="STUDENT"))

    def auth(self,u): self.client.force_authenticate(u)

    def test_user_sees_only_own_notifications_and_mark_read(self):
        Notification.objects.create(recipient=self.student, title="A", message="m1")
        Notification.objects.create(recipient=self.student2, title="B", message="m2")
        self.auth(self.student)
        r = self.client.get("/api/v1/notifications/")
        items = r.data["results"] if isinstance(r.data, dict) and "results" in r.data else r.data
        self.assertEqual(len(items), 1)
        nid = items[0]["id"]
        mr = self.client.post(f"/api/v1/notifications/{nid}/mark-read/", {}, format="json")
        self.assertEqual(mr.status_code, 200)
        self.assertTrue(mr.data["is_read"])
        unread = self.client.get("/api/v1/notifications/unread/")
        uitems = unread.data["results"] if isinstance(unread.data, dict) and "results" in unread.data else unread.data
        self.assertEqual(len(uitems), 0)

    def test_timetable_publish_creates_notifications_for_enrolled_students(self):
        self.auth(self.admin)
        r = self.client.post("/api/v1/timetable/", {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lect.id, "day_of_week":2, "start_time":"08:00:00","end_time":"10:00:00",
            "venue":"Room A","session_type":"LECTURE","status":"DRAFT"
        }, format="json")
        tid = r.data["id"]
        with self.captureOnCommitCallbacks(execute=True):
            resp = self.client.post(f"/api/v1/timetable/{tid}/publish/", {}, format="json")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(Notification.objects.filter(recipient=self.student, category="TIMETABLE").exists())
        self.assertFalse(Notification.objects.filter(recipient=self.student2, category="TIMETABLE").exists())
