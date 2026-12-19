from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, ClassGroup

User = get_user_model()


class AccountsAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin_role = Role.objects.create(code="ADMIN", name="Admin")
        self.student_role = Role.objects.create(code="STUDENT", name="Student")
        self.cr_role = Role.objects.create(code="CR", name="CR")
        self.lecturer_role = Role.objects.create(code="LECTURER", name="Lecturer")
        self.officer_role = Role.objects.create(code="OFFICER", name="Officer")

        self.campus = Campus.objects.create(name="Main", code="MAIN")
        self.faculty = Faculty.objects.create(campus=self.campus, name="FST", code="FST")
        self.dept = Department.objects.create(faculty=self.faculty, name="CS", code="CS")
        self.prog = Programme.objects.create(department=self.dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.class_group = ClassGroup.objects.create(programme=self.prog, academic_period=self.period, name="Year 1", year_of_study=1, group_code="BSC-CS-Y1-26")

        self.admin = User.objects.create_user(username="admin1", password="StrongPass123!")
        UserRole.objects.create(user=self.admin, role=self.admin_role)
        self.student = User.objects.create_user(username="student1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=self.student_role)
        StudentProfile.objects.create(user=self.student, registration_number="STU-001", programme=self.prog, class_group=self.class_group)

    def test_login_and_me_and_refresh_logout(self):
        res = self.client.post("/api/v1/auth/login/", {"username":"student1","password":"StrongPass123!"}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertIn("access", res.data)
        self.assertIn("refresh_token", res.cookies)
        access = res.data["access"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        me = self.client.get("/api/v1/auth/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.data["username"], "student1")
        self.assertIn("STUDENT", me.data["roles"])

        # refresh using cookie
        self.client.credentials()  # clear auth
        self.client.cookies["refresh_token"] = res.cookies["refresh_token"].value
        ref = self.client.post("/api/v1/auth/refresh/", {}, format="json")
        self.assertEqual(ref.status_code, 200)
        self.assertIn("access", ref.data)

        # logout (needs auth)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        self.client.cookies["refresh_token"] = res.cookies["refresh_token"].value
        lo = self.client.post("/api/v1/auth/logout/", {}, format="json")
        self.assertEqual(lo.status_code, 200)

    def test_unauthorized_rejected(self):
        res = self.client.get("/api/v1/auth/me/")
        self.assertEqual(res.status_code, 401)

    def test_admin_can_create_user_with_profiles_and_role_restriction(self):
        # non-admin cannot list users
        self.client.force_authenticate(user=self.student)
        res = self.client.get("/api/v1/users/")
        self.assertEqual(res.status_code, 403)

        # admin can create staff user
        self.client.force_authenticate(user=self.admin)
        payload = {
            "username":"lect1","email":"l@example.com","password":"StrongPass123!",
            "roles":["LECTURER"],
            "staff_profile":{"staff_number":"STAFF-001","department": self.dept.id, "status":"ACTIVE"}
        }
        res = self.client.post("/api/v1/users/", payload, format="json")
        self.assertEqual(res.status_code, 201)
        u = User.objects.get(username="lect1")
        self.assertTrue(StaffProfile.objects.filter(user=u, staff_number="STAFF-001").exists())
        self.assertTrue(UserRole.objects.filter(user=u, role__code="LECTURER").exists())

    def test_unique_profile_constraints(self):
        u2 = User.objects.create_user(username="student2", password="StrongPass123!")
        from django.db import IntegrityError
        with self.assertRaises(IntegrityError):
            StudentProfile.objects.create(user=u2, registration_number="STU-001", programme=self.prog)

    def test_cannot_remove_last_admin_role_via_user_role_endpoint(self):
        self.client.force_authenticate(user=self.admin)
        # there is only one admin user/role assignment
        res = self.client.delete(f"/api/v1/users/{self.admin.id}/roles/{self.admin_role.id}/")
        self.assertEqual(res.status_code, 400)
        self.assertTrue(UserRole.objects.filter(user=self.admin, role__code="ADMIN").exists())
