from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole
from regulations.models import RegulationCategory, RegulationDocument

User=get_user_model()

def mkrole(code):
    r,_=Role.objects.get_or_create(code=code, defaults={"name":code.title()}); return r

def mkuser(username, role=None):
    u=User.objects.create_user(username=username, password="Pass12345!", email=f"{username}@mu.ac.tz")
    if role: UserRole.objects.create(user=u, role=mkrole(role))
    return u

class RegulationTests(APITestCase):
    def setUp(self):
        self.admin=mkuser("admin1","ADMIN"); self.student=mkuser("stud1","STUDENT")
        self.cat=RegulationCategory.objects.create(name="University By-laws")

    def test_student_sees_only_published_and_download_protected(self):
        pdf=SimpleUploadedFile("r.pdf", b"%PDF-1.4 test", content_type="application/pdf")
        draft=RegulationDocument.objects.create(title="Draft", document_code="D1", category=self.cat, document_file=pdf, uploaded_by=self.admin)
        pdf2=SimpleUploadedFile("r2.pdf", b"%PDF-1.4 test", content_type="application/pdf")
        pub=RegulationDocument.objects.create(title="Pub", document_code="P1", category=self.cat, document_file=pdf2, uploaded_by=self.admin, publication_status=RegulationDocument.Status.PUBLISHED)
        self.client.force_authenticate(self.student)
        r=self.client.get("/api/v1/regulations/documents/")
        ids=[x['id'] for x in r.data] if isinstance(r.data,list) else [x['id'] for x in r.data.get('results',r.data)]
        self.assertIn(pub.id, ids); self.assertNotIn(draft.id, ids)
        r2=self.client.get(f"/api/v1/regulations/documents/{draft.id}/download/")
        self.assertEqual(r2.status_code, 403)
        r3=self.client.get(f"/api/v1/regulations/documents/{pub.id}/download/")
        self.assertEqual(r3.status_code, 200)

    def test_daily_returns_published_clause(self):
        pdf=SimpleUploadedFile("r3.pdf", b"%PDF-1.4 test", content_type="application/pdf")
        pub=RegulationDocument.objects.create(title="Pub2", document_code="P2", category=self.cat, document_file=pdf, uploaded_by=self.admin, publication_status=RegulationDocument.Status.PUBLISHED)
        pub.clauses.create(clause_number="1.1", heading="Duty", content="Students must comply.", display_order=1)
        self.client.force_authenticate(self.student)
        r=self.client.get("/api/v1/regulations/daily/")
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.data["clause_number"],"1.1")
