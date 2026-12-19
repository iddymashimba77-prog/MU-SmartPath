from rest_framework.routers import DefaultRouter
from .views import StudyPlanViewSet, StudyTaskViewSet, StudyReminderViewSet
router=DefaultRouter()
router.register(r"plans", StudyPlanViewSet, basename="study-plan")
router.register(r"tasks", StudyTaskViewSet, basename="study-task")
router.register(r"reminders", StudyReminderViewSet, basename="study-reminder")
urlpatterns=router.urls
