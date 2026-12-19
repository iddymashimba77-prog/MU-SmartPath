from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment
from timetable.models import TimetableEntry

User = get_user_model()

class TimetableTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        for code,name in [("ADMIN","Admin"),("STUDENT","Student"),("LECTURER","Lecturer"),("OFFICER","Officer")]:
            Role.objects.get_or_create(code=code, defaults={"name":name})
        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FST", code="FST")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="G1")
        self.group2 = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y2", year_of_study=2, group_code="G2")
        self.course = Course.objects.create(department=dept, name="Prog", code="CS101")
        self.course2 = Course.objects.create(department=dept, name="DB", code="CS102")

        self.admin = User.objects.create_user(username="admin1", password="StrongPass123!")
        UserRole.objects.create(user=self.admin, role=Role.objects.get(code="ADMIN"))
        self.lect = User.objects.create_user(username="lect1", password="StrongPass123!")
        UserRole.objects.create(user=self.lect, role=Role.objects.get(code="LECTURER"))
        StaffProfile.objects.create(user=self.lect, staff_number="S1", department=dept)
        self.lect2 = User.objects.create_user(username="lect2", password="StrongPass123!")
        UserRole.objects.create(user=self.lect2, role=Role.objects.get(code="LECTURER"))
        StaffProfile.objects.create(user=self.lect2, staff_number="S2", department=dept)

        self.student = User.objects.create_user(username="stud1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=Role.objects.get(code="STUDENT"))
        StudentProfile.objects.create(user=self.student, registration_number="STU1", programme=prog, class_group=self.group)
        StudentCourseEnrolment.objects.create(student=self.student, course=self.course, academic_period=self.period, class_group=self.group)

        self.other_student = User.objects.create_user(username="stud2", password="StrongPass123!")
        UserRole.objects.create(user=self.other_student, role=Role.objects.get(code="STUDENT"))
        StudentProfile.objects.create(user=self.other_student, registration_number="STU2", programme=prog, class_group=self.group2)
        StudentCourseEnrolment.objects.create(student=self.other_student, course=self.course2, academic_period=self.period, class_group=self.group2)

    def auth(self,u): self.client.force_authenticate(u)

    def test_create_publish_and_student_visibility(self):
        self.auth(self.admin)
        r = self.client.post("/api/v1/timetable/", {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lect.id, "day_of_week":0, "start_time":"08:00:00","end_time":"10:00:00",
            "venue":"Room A","session_type":"LECTURE","status":"DRAFT"
        }, format="json")
        self.assertEqual(r.status_code, 201)
        tid = r.data["id"]

        # student should not see draft
        self.auth(self.student)
        r2 = self.client.get("/api/v1/timetable/my/")
        self.assertEqual(len(r2.data["results"]) if isinstance(r2.data, dict) and "results" in r2.data else len(r2.data), 0)

        # publish
        self.auth(self.admin)
        p = self.client.post(f"/api/v1/timetable/{tid}/publish/", {}, format="json")
        self.assertEqual(p.status_code, 200)

        self.auth(self.student)
        r3 = self.client.get("/api/v1/timetable/my/")
        items = r3.data["results"] if isinstance(r3.data, dict) and "results" in r3.data else r3.data
        self.assertEqual(len(items), 1)

        # other student does not see
        self.auth(self.other_student)
        r4 = self.client.get("/api/v1/timetable/my/")
        items2 = r4.data["results"] if isinstance(r4.data, dict) and "results" in r4.data else r4.data
        self.assertEqual(len(items2), 0)

    def test_conflicts_and_unauthorized(self):
        self.auth(self.admin)
        payload = {
            "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id,
            "lecturer": self.lect.id, "day_of_week":1, "start_time":"09:00:00","end_time":"11:00:00",
            "venue":"Room B","session_type":"LECTURE","status":"DRAFT"
        }
        r = self.client.post("/api/v1/timetable/", payload, format="json")
        self.assertEqual(r.status_code, 201)
        # class group overlap
        r2 = self.client.post("/api/v1/timetable/", {**payload, "course": self.course2.id, "start_time":"10:00:00","end_time":"12:00:00"}, format="json")
        self.assertEqual(r2.status_code, 400)
        # lecturer conflict
        r3 = self.client.post("/api/v1/timetable/", {**payload, "class_group": self.group2.id, "start_time":"10:00:00","end_time":"12:00:00"}, format="json")
        self.assertEqual(r3.status_code, 400)
        # room conflict
        r4 = self.client.post("/api/v1/timetable/", {**payload, "class_group": self.group2.id, "lecturer": self.lect2.id, "start_time":"10:00:00","end_time":"12:00:00", "venue":"Room B"}, format="json")
        self.assertEqual(r4.status_code, 400)
        # invalid time
        r5 = self.client.post("/api/v1/timetable/", {**payload, "day_of_week":2, "start_time":"11:00:00","end_time":"10:00:00", "venue":"Room C"}, format="json")
        self.assertEqual(r5.status_code, 400)
        # unauthorized student create
        self.auth(self.student)
        r6 = self.client.post("/api/v1/timetable/", {**payload, "day_of_week":3, "venue":"Room D"}, format="json")
        self.assertEqual(r6.status_code, 403)
