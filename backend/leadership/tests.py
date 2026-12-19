from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, ClassGroup
from leadership.models import LeadershipPosition, LeadershipAssignment, ClassRepresentativeAssignment

User = get_user_model()

class LeadershipApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_role = Role.objects.create(code="ADMIN", name="Admin")
        self.student_role = Role.objects.create(code="STUDENT", name="Student")
        self.cr_role = Role.objects.create(code="CR", name="CR")

        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FST", code="FST")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        self.prog = Programme.objects.create(department=dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.group = ClassGroup.objects.create(programme=self.prog, academic_period=self.period, name="Year 1", year_of_study=1, group_code="BSC-CS-Y1-26")
        self.group2 = ClassGroup.objects.create(programme=self.prog, academic_period=self.period, name="Year 2", year_of_study=2, group_code="BSC-CS-Y2-26")

        self.admin = User.objects.create_user(username="admin1", password="StrongPass123!")
        UserRole.objects.create(user=self.admin, role=self.admin_role)
        self.student = User.objects.create_user(username="student1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=self.student_role)
        StudentProfile.objects.create(user=self.student, registration_number="STU-001", programme=self.prog, class_group=self.group)
        self.student2 = User.objects.create_user(username="student2", password="StrongPass123!")
        UserRole.objects.create(user=self.student2, role=self.student_role)
        StudentProfile.objects.create(user=self.student2, registration_number="STU-002", programme=self.prog, class_group=self.group)

        self.position = LeadershipPosition.objects.create(code="HOD", name="Head of Department")

    def test_only_admin_can_assign_leadership(self):
        self.client.force_authenticate(self.student)
        r = self.client.post("/api/v1/leadership/positions/", {"code":"DEAN","name":"Dean"}, format="json")
        self.assertEqual(r.status_code, 403)
        self.client.force_authenticate(self.admin)
        r = self.client.post("/api/v1/leadership/positions/", {"code":"DEAN","name":"Dean"}, format="json")
        self.assertEqual(r.status_code, 201)

    def test_cr_assignment_unique_active_and_validation(self):
        self.client.force_authenticate(self.admin)
        payload = {
            "user": self.student.id, "class_group": self.group.id, "academic_period": self.period.id,
            "start_date": "2026-10-01", "is_active": True
        }
        r = self.client.post("/api/v1/leadership/class-representatives/", payload, format="json")
        self.assertEqual(r.status_code, 201)

        # second active CR for same group/period rejected
        payload2 = {**payload, "user": self.student2.id}
        r2 = self.client.post("/api/v1/leadership/class-representatives/", payload2, format="json")
        self.assertEqual(r2.status_code, 400)

        # wrong class group for student rejected
        payload3 = {
            "user": self.student.id, "class_group": self.group2.id, "academic_period": self.period.id,
            "start_date": "2026-10-01", "is_active": True
        }
        r3 = self.client.post("/api/v1/leadership/class-representatives/", payload3, format="json")
        self.assertEqual(r3.status_code, 400)
