import shutil
import tempfile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User, Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
from library.models import MaterialCategory, LearningMaterial, MaterialAttachment


def make_pdf(name="test.pdf"):
    return SimpleUploadedFile(name, b"%PDF-1.4 test content", content_type="application/pdf")


class LibraryApiTests(TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._media = tempfile.mkdtemp()
        cls._override = override_settings(MEDIA_ROOT=cls._media)
        cls._override.enable()

    @classmethod
    def tearDownClass(cls):
        cls._override.disable()
        shutil.rmtree(cls._media, ignore_errors=True)
        super().tearDownClass()

    def setUp(self):
        self.client = APIClient()
        # roles
        self.role_admin = Role.objects.create(code="ADMIN", name="Admin")
        self.role_student = Role.objects.create(code="STUDENT", name="Student")
        self.role_lecturer = Role.objects.create(code="LECTURER", name="Lecturer")
        self.role_officer = Role.objects.create(code="OFFICER", name="Officer")
        self.role_cr = Role.objects.create(code="CR", name="CR")

        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FOS", code="FOS")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSCCS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2025/2026", start_date="2025-10-01", end_date="2026-02-01")
        self.course1 = Course.objects.create(department=dept, name="Programming", code="CS101")
        self.course2 = Course.objects.create(department=dept, name="Databases", code="CS102")
        self.class_group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="BSCCS-Y1")

        self.admin = User.objects.create_user(username="admin1", password="pass12345")
        UserRole.objects.create(user=self.admin, role=self.role_admin)
        self.lecturer = User.objects.create_user(username="lec1", password="pass12345")
        UserRole.objects.create(user=self.lecturer, role=self.role_lecturer)
        StaffProfile.objects.create(user=self.lecturer, staff_number="STF1", department=dept)
        self.student = User.objects.create_user(username="stud1", password="pass12345")
        UserRole.objects.create(user=self.student, role=self.role_student)
        StudentProfile.objects.create(user=self.student, registration_number="REG1", programme=prog, class_group=self.class_group)
        self.student2 = User.objects.create_user(username="stud2", password="pass12345")
        UserRole.objects.create(user=self.student2, role=self.role_student)
        StudentProfile.objects.create(user=self.student2, registration_number="REG2", programme=prog, class_group=self.class_group)

        LecturerCourseAssignment.objects.create(lecturer=self.lecturer, course=self.course1, academic_period=self.period, class_group=self.class_group)
        StudentCourseEnrolment.objects.create(student=self.student, course=self.course1, academic_period=self.period, class_group=self.class_group)
        # student2 enrolled in different course only
        StudentCourseEnrolment.objects.create(student=self.student2, course=self.course2, academic_period=self.period, class_group=self.class_group)

        self.cat = MaterialCategory.objects.create(name="PDF Documents", is_active=True)

    def auth(self, user):
        self.client.force_authenticate(user=user)

    def create_material(self, lecturer=None, course=None):
        lecturer = lecturer or self.lecturer
        course = course or self.course1
        self.auth(lecturer)
        res = self.client.post("/api/v1/library/materials/", {
            "title": "Intro Notes",
            "description": "desc",
            "category": self.cat.id,
            "academic_period": self.period.id,
            "course_ids": [course.id],
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        return res.data

    def upload(self, material_id):
        res = self.client.post(f"/api/v1/library/materials/{material_id}/upload-attachment/", {"file": make_pdf()}, format="multipart")
        return res

    def test_categories_endpoint_returns_seeded_defaults(self):
        self.auth(self.student)
        res = self.client.get("/api/v1/library/categories/")
        self.assertEqual(res.status_code, 200)
        data = res.data["results"] if isinstance(res.data, dict) and "results" in res.data else res.data
        names = {c["name"] for c in data}
        for n in ["Past Papers", "Textbooks", "Researches", "PowerPoint presentations", "PDF Documents"]:
            self.assertIn(n, names)

    def test_lecturer_create_upload_submit_and_student_cannot_publish(self):
        mat = self.create_material()
        up = self.upload(mat["id"])
        self.assertEqual(up.status_code, 201, up.content)
        sub = self.client.post(f"/api/v1/library/materials/{mat['id']}/submit/", {}, format="json")
        self.assertEqual(sub.status_code, 200, sub.content)
        self.assertEqual(sub.data["status"], "PENDING_APPROVAL")

        # student cannot publish
        self.auth(self.student)
        pub = self.client.post(f"/api/v1/library/materials/{mat['id']}/publish/", {}, format="json")
        self.assertEqual(pub.status_code, 403)

    def test_admin_approve_publish_and_student_scoping(self):
        mat = self.create_material()
        self.upload(mat["id"])
        self.client.post(f"/api/v1/library/materials/{mat['id']}/submit/", {}, format="json")

        self.auth(self.admin)
        rej_bad = self.client.post(f"/api/v1/library/materials/{mat['id']}/review/", {"approve": False}, format="json")
        self.assertEqual(rej_bad.status_code, 400)
        app = self.client.post(f"/api/v1/library/materials/{mat['id']}/review/", {"approve": True}, format="json")
        self.assertEqual(app.status_code, 200)
        self.assertEqual(app.data["status"], "APPROVED")
        pub = self.client.post(f"/api/v1/library/materials/{mat['id']}/publish/", {}, format="json")
        self.assertEqual(pub.status_code, 200)
        self.assertEqual(pub.data["status"], "PUBLISHED")

        # entitled student sees it
        self.auth(self.student)
        lst = self.client.get("/api/v1/library/materials/my-library/")
        self.assertEqual(lst.status_code, 200)
        self.assertEqual(len(lst.data), 1)
        self.assertEqual(lst.data[0]["id"], mat["id"])

        # non-entitled student cannot see it
        self.auth(self.student2)
        lst2 = self.client.get("/api/v1/library/materials/my-library/")
        self.assertEqual(lst2.status_code, 200)
        self.assertEqual(len(lst2.data), 0)

    def test_student_cannot_access_unpublished_or_unentitled_attachment(self):
        mat = self.create_material()
        up = self.upload(mat["id"])
        att_id = up.data["id"]
        # still draft
        self.auth(self.student)
        dl = self.client.get(f"/api/v1/library/attachments/{att_id}/download/?course={self.course1.id}")
        self.assertEqual(dl.status_code, 403)

        # publish
        self.auth(self.lecturer)
        self.client.post(f"/api/v1/library/materials/{mat['id']}/submit/", {}, format="json")
        self.auth(self.admin)
        self.client.post(f"/api/v1/library/materials/{mat['id']}/review/", {"approve": True}, format="json")
        self.client.post(f"/api/v1/library/materials/{mat['id']}/publish/", {}, format="json")

        # entitled student needs course param
        self.auth(self.student)
        no_course = self.client.get(f"/api/v1/library/attachments/{att_id}/download/")
        self.assertEqual(no_course.status_code, 400)
        ok = self.client.get(f"/api/v1/library/attachments/{att_id}/download/?course={self.course1.id}")
        self.assertEqual(ok.status_code, 200)

        # other student denied even if guesses id
        self.auth(self.student2)
        denied = self.client.get(f"/api/v1/library/attachments/{att_id}/download/?course={self.course1.id}")
        self.assertEqual(denied.status_code, 403)

    def test_lecturer_cannot_link_unassigned_course(self):
        self.auth(self.lecturer)
        res = self.client.post("/api/v1/library/materials/", {
            "title": "Bad",
            "category": self.cat.id,
            "course_ids": [self.course2.id],
        }, format="json")
        self.assertEqual(res.status_code, 400)

    def test_invalid_file_rejected(self):
        mat = self.create_material()
        bad = SimpleUploadedFile("bad.exe", b"MZ-bad", content_type="application/octet-stream")
        res = self.client.post(f"/api/v1/library/materials/{mat['id']}/upload-attachment/", {"file": bad}, format="multipart")
        self.assertEqual(res.status_code, 400)
