from django.test import TestCase
from rest_framework.test import APIClient
from accounts.models import User, Role, UserRole, StudentProfile, StaffProfile
from academics.models import Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
from forum.models import ForumCategory, DiscussionTopic, DiscussionPost, DiscussionReport


class ForumApiTests(TestCase):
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
        self.course2 = Course.objects.create(department=dept, name="DB", code="CS102")
        self.group = ClassGroup.objects.create(programme=prog, academic_period=self.period, name="Y1", year_of_study=1, group_code="BSCCS-Y1")

        self.admin = User.objects.create_user(username="admin1", password="pass12345")
        UserRole.objects.create(user=self.admin, role=self.role_admin)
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
        StudentCourseEnrolment.objects.create(student=self.student2, course=self.course2, academic_period=self.period, class_group=self.group)

        self.category = ForumCategory.objects.create(name="Course Questions", is_active=True)

    def auth(self, user):
        self.client.force_authenticate(user=user)

    def test_student_can_create_course_topic_and_enrolled_visibility(self):
        self.auth(self.student)
        res = self.client.post("/api/v1/forum/topics/", {
            "title": "Help", "description": "Need help", "category": self.category.id, "course": self.course.id,
            "academic_period": self.period.id, "topic_type": "QUESTION", "status": "PUBLISHED"
        }, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        topic_id = res.data["id"]

        # enrolled student sees it
        self.auth(self.student)
        res = self.client.get("/api/v1/forum/topics/")
        self.assertEqual(res.status_code, 200)
        ids = [t["id"] for t in (res.data["results"] if isinstance(res.data, dict) and "results" in res.data else res.data)]
        self.assertIn(topic_id, ids)

        # non-enrolled student cannot see
        self.auth(self.student2)
        res = self.client.get("/api/v1/forum/topics/")
        ids = [t["id"] for t in (res.data["results"] if isinstance(res.data, dict) and "results" in res.data else res.data)]
        self.assertNotIn(topic_id, ids)

    def test_reply_report_and_moderation(self):
        self.auth(self.student)
        topic = self.client.post("/api/v1/forum/topics/", {
            "title": "Q", "category": self.category.id, "course": self.course.id, "topic_type":"QUESTION"
        }, format="json").data
        # reply
        res = self.client.post(f"/api/v1/forum/topics/{topic['id']}/posts/", {"content":"My answer?"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        post_id = res.data["id"]
        # report
        res = self.client.post(f"/api/v1/forum/posts/{post_id}/report/", {"reason":"spam","description":"bad"}, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        report_id = res.data["id"]
        # lecturer moderates
        self.auth(self.lecturer)
        res = self.client.post(f"/api/v1/forum/reports/{report_id}/review/", {"action":"HIDE","resolution_notes":"inappropriate"}, format="json")
        self.assertEqual(res.status_code, 200, res.content)
        post = DiscussionPost.objects.get(id=post_id)
        self.assertEqual(post.status, "HIDDEN")
        self.assertTrue(post.moderation_history.exists())
