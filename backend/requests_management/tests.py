from django.test import TestCase
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, ClassGroup
from leadership.models import ClassRepresentativeAssignment
from requests_management.models import RequestCategory, Request, RequestHistory

User = get_user_model()

class RequestWorkflowTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        for code,name in [("ADMIN","Admin"),("STUDENT","Student"),("CR","CR"),("LECTURER","Lecturer"),("OFFICER","Officer")]:
            Role.objects.get_or_create(code=code, defaults={"name":name})
        self.student_role = Role.objects.get(code="STUDENT")
        self.cr_role = Role.objects.get(code="CR")
        self.lec_role = Role.objects.get(code="LECTURER")
        self.admin_role = Role.objects.get(code="ADMIN")

        campus = Campus.objects.create(name="Main", code="MAIN")
        faculty = Faculty.objects.create(campus=campus, name="FST", code="FST")
        dept = Department.objects.create(faculty=faculty, name="CS", code="CS")
        prog = Programme.objects.create(department=dept, name="BSc CS", code="BSC-CS", duration_years=3)
        self.period = AcademicPeriod.objects.create(name="Sem1", academic_year="2026/2027", start_date="2026-10-01", end_date="2027-02-01", is_current=True)
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Year 1", year_of_study=1, group_code="BSC-CS-Y1-26")
        self.other_group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Year 2", year_of_study=2, group_code="BSC-CS-Y2-26")
        self.cat = RequestCategory.objects.create(name="Academic")

        self.student = User.objects.create_user(username="student1", password="StrongPass123!")
        UserRole.objects.create(user=self.student, role=self.student_role)
        StudentProfile.objects.create(user=self.student, registration_number="STU-001", programme=prog, class_group=self.group)

        self.cr = User.objects.create_user(username="cr1", password="StrongPass123!")
        UserRole.objects.create(user=self.cr, role=self.student_role)
        UserRole.objects.create(user=self.cr, role=self.cr_role)
        StudentProfile.objects.create(user=self.cr, registration_number="STU-CR-001", programme=prog, class_group=self.group)
        ClassRepresentativeAssignment.objects.create(user=self.cr, class_group=self.group, academic_period=self.period, start_date="2026-10-01", is_active=True)

        self.lect = User.objects.create_user(username="lect1", password="StrongPass123!")
        UserRole.objects.create(user=self.lect, role=self.lec_role)
        StaffProfile.objects.create(user=self.lect, staff_number="STAFF-001", department=dept)

        self.other_student = User.objects.create_user(username="student2", password="StrongPass123!")
        UserRole.objects.create(user=self.other_student, role=self.student_role)
        StudentProfile.objects.create(user=self.other_student, registration_number="STU-002", programme=prog, class_group=self.other_group)

    def test_full_cr_mediated_workflow(self):
        # student submits
        self.client.force_authenticate(self.student)
        r = self.client.post("/api/v1/requests/", {
            "category": self.cat.id, "class_group": self.group.id, "academic_period": self.period.id,
            "subject": "Missing marks", "description": "Please check", "priority": "NORMAL"
        }, format="json")
        self.assertEqual(r.status_code, 201)
        req_id = r.data["id"]
        req = Request.objects.get(pk=req_id)
        self.assertEqual(req.status, Request.Status.SUBMITTED_TO_CR)
        self.assertEqual(req.submitted_through_cr_id, self.cr.id)
        self.assertEqual(req.original_subject, "Missing marks")

        # student cannot see internal response (none yet) and cannot forward
        r_forbidden = self.client.post(f"/api/v1/requests/{req_id}/forward/", {"responsible_officer_id": self.lect.id}, format="json")
        self.assertEqual(r_forbidden.status_code, 403)

        # CR forwards (cannot alter original content via API - no update endpoint)
        self.client.force_authenticate(self.cr)
        r2 = self.client.post(f"/api/v1/requests/{req_id}/forward/", {"responsible_officer_id": self.lect.id, "note":"Forwarding"}, format="json")
        self.assertEqual(r2.status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, Request.Status.FORWARDED_TO_OFFICER)
        self.assertEqual(req.responsible_officer_id, self.lect.id)

        # officer responds
        self.client.force_authenticate(self.lect)
        r3 = self.client.post(f"/api/v1/requests/{req_id}/respond/", {"response_text":"Issue resolved in records."}, format="json")
        self.assertEqual(r3.status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, Request.Status.RESPONDED)
        self.assertEqual(req.responses.count(), 1)
        self.assertFalse(req.responses.first().is_visible_to_student)

        # student cannot see internal response before CR delivery
        self.client.force_authenticate(self.student)
        detail = self.client.get(f"/api/v1/requests/{req_id}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(len(detail.data["responses"]), 0)

        # CR returns to student
        self.client.force_authenticate(self.cr)
        r4 = self.client.post(f"/api/v1/requests/{req_id}/return-to-student/", {"note":"Delivered"}, format="json")
        self.assertEqual(r4.status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, Request.Status.RETURNED_TO_STUDENT)
        self.assertTrue(req.responses.first().is_visible_to_student)

        # student can now see response
        self.client.force_authenticate(self.student)
        detail2 = self.client.get(f"/api/v1/requests/{req_id}/")
        self.assertEqual(len(detail2.data["responses"]), 1)
        self.assertEqual(detail2.data["responses"][0]["response_text"], "Issue resolved in records.")

        # resolve
        r5 = self.client.post(f"/api/v1/requests/{req_id}/resolve/", {"note":"ok"}, format="json")
        self.assertEqual(r5.status_code, 200)
        req.refresh_from_db()
        self.assertEqual(req.status, Request.Status.RESOLVED)

        # history recorded
        actions = list(RequestHistory.objects.filter(request=req).values_list("action", flat=True))
        self.assertIn("SUBMITTED_TO_CR", actions)
        self.assertIn("FORWARDED_TO_OFFICER", actions)
        self.assertIn("RESPONDED", actions)
        self.assertIn("RETURNED_TO_STUDENT", actions)
        self.assertIn("RESOLVED", actions)

    def test_student_cannot_submit_for_other_group_and_invalid_transitions(self):
        self.client.force_authenticate(self.student)
        r = self.client.post("/api/v1/requests/", {
            "category": self.cat.id, "class_group": self.other_group.id, "academic_period": self.period.id,
            "subject": "X", "description": "Y"
        }, format="json")
        self.assertEqual(r.status_code, 400)

        # valid submit then invalid transition
        r = self.client.post("/api/v1/requests/", {
            "category": self.cat.id, "class_group": self.group.id, "academic_period": self.period.id,
            "subject": "A", "description": "B"
        }, format="json")
        req_id = r.data["id"]
        # student cannot resolve before returned
        r2 = self.client.post(f"/api/v1/requests/{req_id}/resolve/", {}, format="json")
        self.assertEqual(r2.status_code, 400)

    def test_cr_cannot_forward_unassigned_and_attachment_validation(self):
        # create request in other group
        # make CR for other group
        cr2 = User.objects.create_user(username="cr2", password="StrongPass123!")
        UserRole.objects.create(user=cr2, role=self.student_role)
        UserRole.objects.create(user=cr2, role=self.cr_role)
        StudentProfile.objects.create(user=cr2, registration_number="STU-CR-002", programme=self.group.programme, class_group=self.other_group)
        ClassRepresentativeAssignment.objects.create(user=cr2, class_group=self.other_group, academic_period=self.period, start_date="2026-10-01", is_active=True)

        self.client.force_authenticate(self.other_student)
        r = self.client.post("/api/v1/requests/", {
            "category": self.cat.id, "class_group": self.other_group.id, "academic_period": self.period.id,
            "subject": "A", "description": "B"
        }, format="json")
        req_id = r.data["id"]

        # wrong CR cannot forward
        self.client.force_authenticate(self.cr)
        r2 = self.client.post(f"/api/v1/requests/{req_id}/forward/", {"responsible_officer_id": self.lect.id}, format="json")
        self.assertEqual(r2.status_code, 404)  # not in queryset

        # attachment type validation
        self.client.force_authenticate(self.other_student)
        from django.core.files.uploadedfile import SimpleUploadedFile
        bad = SimpleUploadedFile("x.exe", b"abc", content_type="application/octet-stream")
        r3 = self.client.post(f"/api/v1/requests/{req_id}/attachments/", {"file": bad}, format="multipart")
        self.assertEqual(r3.status_code, 400)
