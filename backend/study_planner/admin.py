from django.contrib import admin
from .models import StudyPlan, StudyTask, StudyReminder
admin.site.register(StudyPlan)
admin.site.register(StudyTask)
admin.site.register(StudyReminder)
