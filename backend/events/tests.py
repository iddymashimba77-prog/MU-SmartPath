from django.utils import timezone
from datetime import timedelta
from rest_framework.test import APITestCase
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole
from events.models import EventCategory, UniversityEvent

User=get_user_model()
def mkrole(code): r,_=Role.objects.get_or_create(code=code, defaults={"name":code}); return r
def mkuser(u, role=None):
    user=User.objects.create_user(username=u,password='Pass12345!', email=f'{u}@mu.ac.tz')
    if role: UserRole.objects.create(user=user, role=mkrole(role))
    return user

class EventTests(APITestCase):
    def setUp(self):
        self.officer=mkuser('off1','OFFICER'); self.student=mkuser('stu1','STUDENT'); self.cat=EventCategory.objects.create(name='Academic')
    def test_student_sees_published_only_and_registers(self):
        now=timezone.now()
        pub=UniversityEvent.objects.create(title='Pub', category=self.cat, organizer=self.officer, start_datetime=now+timedelta(days=1), end_datetime=now+timedelta(days=1,hours=2), registration_required=True, publication_status=UniversityEvent.Status.PUBLISHED, visibility=UniversityEvent.Visibility.STUDENTS, created_by=self.officer)
        draft=UniversityEvent.objects.create(title='Draft', category=self.cat, organizer=self.officer, start_datetime=now+timedelta(days=2), end_datetime=now+timedelta(days=2,hours=2), created_by=self.officer)
        self.client.force_authenticate(self.student)
        r=self.client.get('/api/v1/events/events/')
        ids=[x['id'] for x in (r.data if isinstance(r.data,list) else r.data.get('results',r.data))]
        self.assertIn(pub.id, ids); self.assertNotIn(draft.id, ids)
        r2=self.client.post(f'/api/v1/events/events/{pub.id}/register/')
        self.assertEqual(r2.status_code,201)
        r3=self.client.post(f'/api/v1/events/events/{pub.id}/register/')
        self.assertEqual(r3.status_code,400)
