from django.utils import timezone
from rest_framework.test import APITestCase
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole
from analytics_admin.models import AdminActionLog

User=get_user_model()

def mkrole(code):
    r,_=Role.objects.get_or_create(code=code, defaults={"name":code.title(),"is_active":True}); return r

def mkuser(username, role=None, **kw):
    u=User.objects.create_user(username=username, password="Pass12345!", email=f"{username}@mu.ac.tz", **kw)
    if role: UserRole.objects.get_or_create(user=u, role=mkrole(role))
    return u

class AnalyticsAdminTests(APITestCase):
    def setUp(self):
        self.admin=mkuser("adminx","ADMIN")
        self.officer=mkuser("offx","OFFICER")
        self.student=mkuser("studx","STUDENT")

    def test_student_cannot_access_analytics_or_admin(self):
        self.client.force_authenticate(self.student)
        r=self.client.get("/api/v1/analytics/overview/")
        self.assertEqual(r.status_code,403)
        r2=self.client.get("/api/v1/administration/users/")
        self.assertEqual(r2.status_code,403)

    def test_officer_can_view_analytics_but_not_admin_user_management(self):
        self.client.force_authenticate(self.officer)
        r=self.client.get("/api/v1/analytics/users/")
        self.assertEqual(r.status_code,200)
        self.assertIn("total_users", r.data)
        r2=self.client.get("/api/v1/administration/users/")
        self.assertEqual(r2.status_code,403)

    def test_admin_can_view_reports_and_export_csv(self):
        self.client.force_authenticate(self.admin)
        r=self.client.get("/api/v1/analytics/reports/?type=academics")
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.data["type"],"academics")
        r2=self.client.get("/api/v1/analytics/reports/export/?type=users&format=csv")
        self.assertEqual(r2.status_code,200)
        self.assertIn("text/csv", r2["Content-Type"])

    def test_admin_user_activation_and_role_audit(self):
        u=mkuser("target1","STUDENT")
        self.client.force_authenticate(self.admin)
        r=self.client.post(f"/api/v1/administration/users/{u.id}/activation/", {"is_active": False}, format='json')
        self.assertEqual(r.status_code,200)
        u.refresh_from_db(); self.assertFalse(u.is_active)
        # assign role
        role=mkrole("LECTURER")
        r2=self.client.post(f"/api/v1/administration/users/{u.id}/roles/", {"role_id": role.id}, format='json')
        self.assertEqual(r2.status_code,201)
        self.assertTrue(UserRole.objects.filter(user=u, role=role).exists())
        self.assertTrue(AdminActionLog.objects.filter(target_user=u).exists())
        # cannot deactivate last admin
        r3=self.client.post(f"/api/v1/administration/users/{self.admin.id}/activation/", {"is_active": False}, format='json')
        self.assertEqual(r3.status_code,400)

    def test_health_endpoints(self):
        # minimal health public
        r=self.client.get("/api/v1/administration/health/")
        self.assertEqual(r.status_code,200)
        self.assertIn("status", r.data)
        self.assertNotIn("database_vendor_details", str(r.data))
        # details admin only
        r2=self.client.get("/api/v1/administration/health/details/")
        self.assertIn(r2.status_code, (401,403))
        self.client.force_authenticate(self.student)
        r3=self.client.get("/api/v1/administration/health/details/")
        self.assertEqual(r3.status_code,403)
        self.client.force_authenticate(self.admin)
        r4=self.client.get("/api/v1/administration/health/details/")
        self.assertEqual(r4.status_code,200)
        self.assertIn("migrations", r4.data)
        # no secrets
        text=str(r4.data).lower()
        self.assertNotIn("secret_key", text)
        self.assertNotIn("password", text)
