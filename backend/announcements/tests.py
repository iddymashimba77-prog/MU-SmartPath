from rest_framework.test import APITestCase
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole
from announcements.models import AnnouncementCategory, Announcement

User=get_user_model()
def mkrole(code): r,_=Role.objects.get_or_create(code=code, defaults={"name":code}); return r
def mkuser(u, role):
    user=User.objects.create_user(username=u,password='Pass12345!', email=f'{u}@mu.ac.tz')
    UserRole.objects.create(user=user, role=mkrole(role)); return user

class AnnouncementTests(APITestCase):
    def setUp(self):
        self.admin=mkuser('ad1','ADMIN'); self.student=mkuser('st1','STUDENT'); self.lect=mkuser('le1','LECTURER')
        self.cat=AnnouncementCategory.objects.create(name='General')
    def test_audience_and_read(self):
        pub=Announcement.objects.create(title='For students', content='Hi', category=self.cat, target_audience=Announcement.Visibility.STUDENTS, publication_status=Announcement.Status.PUBLISHED, created_by=self.admin)
        staff=Announcement.objects.create(title='For lecturers', content='Hi', category=self.cat, target_audience=Announcement.Visibility.LECTURERS, publication_status=Announcement.Status.PUBLISHED, created_by=self.admin)
        draft=Announcement.objects.create(title='Draft', content='x', category=self.cat, created_by=self.admin)
        self.client.force_authenticate(self.student)
        r=self.client.get('/api/v1/announcements/announcements/')
        ids=[x['id'] for x in (r.data if isinstance(r.data,list) else r.data.get('results',r.data))]
        self.assertIn(pub.id, ids); self.assertNotIn(staff.id, ids); self.assertNotIn(draft.id, ids)
        r2=self.client.post(f'/api/v1/announcements/announcements/{pub.id}/read/')
        self.assertEqual(r2.status_code,200)
        self.assertEqual(pub.read_receipts.filter(user=self.student).count(),1)
