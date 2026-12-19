from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment

User = get_user_model()

class AcademicsApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_role = Role.objects.create(code="ADMIN", name="Admin")
        self.student_role = Role.objects.create(code="STUDENT", name="Student")
        self.lecturer_role = Role.objects.create(code="LECTURER", name="Lecturer")

        self.campus = Campus.objects.create(name="Main", code="MAIN")
        self.faculty = Faculty.objects.create(campus=self.campus, name="FST", code="FST")
        self.dept = Department.objects.create(faculty=self.faculty, name="CS", code="CS")
        self.prog = Programme.objects.create(department=self.dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.group = ClassGroup.objects.create(programme=self.prog, academic_period=self.period, name="Year 1", year_of_study=1, group_code="BSC-CS-Y1-26")
        self.course = Course.objects.create(department=self.dept, name="Programming", code="CS101")

        self.admin = User.objects.create_user(username="admin1", password="StrongPass123!")
        UserRole.objects.create(user=self.admin, role=self.admin_role)
        self.student = User.objects.create_user(username="student1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=self.student_role)
        StudentProfile.objects.create(user=self.student, registration_number="STU-001", programme=self.prog, class_group=self.group)
        self.student2 = User.objects.create_user(username="student2", password="StrongPass123!")
        UserRole.objects.create(user=self.student2, role=self.student_role)
        StudentProfile.objects.create(user=self.student2, registration_number="STU-002", programme=self.prog, class_group=self.group)

        self.lect = User.objects.create_user(username="lect1", password="StrongPass123!")
        UserRole.objects.create(user=self.lect, role=self.lecturer_role)
        StaffProfile.objects.create(user=self.lect, staff_number="STAFF-001", department=self.dept)

    def test_student_cannot_create_structure_admin_can(self):
        self.client.force_authenticate(self.student)
        res = self.client.post("/api/v1/academics/campuses/", {"name":"X","code":"X"}, format="json")
        self.assertEqual(res.status_code, 403)
        self.client.force_authenticate(self.admin)
        res = self.client.post("/api/v1/academics/campuses/", {"name":"X","code":"X"}, format="json")
        self.assertEqual(res.status_code, 201)

    def test_enrolment_visibility_and_validation(self):
        self.client.force_authenticate(self.admin)
        r = self.client.post("/api/v1/academics/enrolments/", {
            "student": self.student.id, "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id, "is_active": True
        }, format="json")
        self.assertEqual(r.status_code, 201)

        # student sees only own
        self.client.force_authenticate(self.student2)
        r2 = self.client.get("/api/v1/academics/enrolments/")
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(len(r2.data["results"]), 0)

        # duplicate prevented
        self.client.force_authenticate(self.admin)
        r3 = self.client.post("/api/v1/academics/enrolments/", {
            "student": self.student.id, "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id, "is_active": True
        }, format="json")
        self.assertEqual(r3.status_code, 400)

    def test_lecturer_assignment_validation_and_visibility(self):
        self.client.force_authenticate(self.admin)
        r = self.client.post("/api/v1/academics/lecturer-assignments/", {
            "lecturer": self.lect.id, "course": self.course.id, "academic_period": self.period.id, "class_group": self.group.id, "is_active": True
        }, format="json")
        self.assertEqual(r.status_code, 201)

        # lecturer sees own
        self.client.force_authenticate(self.lect)
        r2 = self.client.get("/api/v1/academics/lecturer-assignments/")
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(len(r2.data["results"]), 1)

        # student cannot see
        self.client.force_authenticate(self.student)
        r3 = self.client.get("/api/v1/academics/lecturer-assignments/")
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(len(r3.data["results"]), 0)
