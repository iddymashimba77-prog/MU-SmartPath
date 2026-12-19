from rest_framework import serializers
from .models import StudyPlan, StudyTask, StudyReminder

class StudyReminderSerializer(serializers.ModelSerializer):
    class Meta:
        model=StudyReminder
        fields=["id","study_task","reminder_datetime","reminder_message","status","sent_at","created_at"]
        read_only_fields=["status","sent_at","created_at"]

class StudyTaskSerializer(serializers.ModelSerializer):
    reminders=StudyReminderSerializer(many=True, read_only=True)
    class Meta:
        model=StudyTask
        fields=["id","study_plan","title","description","planned_start","planned_end","due_date","priority","status","completed_at","created_at","updated_at","reminders"]
        read_only_fields=["completed_at","created_at","updated_at","reminders"]

class StudyPlanSerializer(serializers.ModelSerializer):
    tasks=StudyTaskSerializer(many=True, read_only=True)
    progress=serializers.SerializerMethodField()
    class Meta:
        model=StudyPlan
        fields=["id","user","title","description","course","academic_period","start_date","end_date","status","created_at","updated_at","tasks","progress"]
        read_only_fields=["user","created_at","updated_at","tasks","progress"]
    def get_progress(self,obj):
        total=obj.tasks.count()
        done=obj.tasks.filter(status=StudyTask.Status.COMPLETED).count()
        return {"total":total,"completed":done,"percent": round((done*100.0/total),2) if total else 0.0}
