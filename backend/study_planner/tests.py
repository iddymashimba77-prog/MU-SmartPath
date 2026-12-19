from django.utils import timezone
from datetime import timedelta
from rest_framework.test import APITestCase
from django.contrib.auth import get_user_model
from accounts.models import Role, UserRole
from study_planner.models import StudyPlan, StudyTask, StudyReminder

User=get_user_model()
def mkrole(code): r,_=Role.objects.get_or_create(code=code, defaults={"name":code}); return r
def mkuser(u, role='STUDENT'):
    user=User.objects.create_user(username=u,password='Pass12345!', email=f'{u}@mu.ac.tz')
    UserRole.objects.create(user=user, role=mkrole(role)); return user

class StudyPlannerTests(APITestCase):
    def setUp(self):
        self.u1=mkuser('s1','STUDENT'); self.u2=mkuser('s2','STUDENT')
        self.plan=StudyPlan.objects.create(user=self.u1, title='Plan A')
        self.task=StudyTask.objects.create(study_plan=self.plan, title='Read', due_date=timezone.now()+timedelta(days=1))

    def test_user_cannot_access_others_plan(self):
        self.client.force_authenticate(self.u2)
        r=self.client.get(f'/api/v1/study-planner/plans/{self.plan.id}/')
        self.assertEqual(r.status_code, 404)

    def test_due_reminder_sent_in_app(self):
        StudyReminder.objects.create(study_task=self.task, reminder_datetime=timezone.now()-timedelta(minutes=5), reminder_message='Do it')
        self.client.force_authenticate(self.u1)
        r=self.client.post('/api/v1/study-planner/reminders/send-due/')
        self.assertEqual(r.status_code,200)
        self.assertEqual(r.data['sent'],1)
        self.assertEqual(self.u1.notifications.count(),1)
