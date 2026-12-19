from django.utils import timezone
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import StudyPlan, StudyTask, StudyReminder
from .serializers import StudyPlanSerializer, StudyTaskSerializer, StudyReminderSerializer
from .services import ensure_owner, mark_overdue_tasks, send_due_reminders


class StudyPlanViewSet(viewsets.ModelViewSet):
    serializer_class=StudyPlanSerializer
    permission_classes=[IsAuthenticated]
    def get_queryset(self):
        return StudyPlan.objects.filter(user=self.request.user).prefetch_related("tasks","tasks__reminders")
    def perform_create(self, serializer): serializer.save(user=self.request.user)
    @action(detail=False, methods=["get"], url_path="dashboard")
    def dashboard(self, request):
        mark_overdue_tasks(request.user)
        sent = send_due_reminders(request.user)
        qs=self.get_queryset()
        tasks=StudyTask.objects.filter(study_plan__user=request.user)
        today=timezone.localdate()
        return Response({
            "reminders_sent": sent,
            "plans_total": qs.count(),
            "tasks_total": tasks.count(),
            "tasks_completed": tasks.filter(status=StudyTask.Status.COMPLETED).count(),
            "tasks_pending": tasks.filter(status=StudyTask.Status.PENDING).count(),
            "tasks_in_progress": tasks.filter(status=StudyTask.Status.IN_PROGRESS).count(),
            "tasks_missed": tasks.filter(status=StudyTask.Status.MISSED).count(),
            "due_today": tasks.filter(due_date__date=today).exclude(status=StudyTask.Status.COMPLETED).count(),
        })

class StudyTaskViewSet(viewsets.ModelViewSet):
    serializer_class=StudyTaskSerializer
    permission_classes=[IsAuthenticated]
    def get_queryset(self):
        qs=StudyTask.objects.filter(study_plan__user=self.request.user).select_related("study_plan").prefetch_related("reminders")
        plan=self.request.query_params.get("plan")
        if plan: qs=qs.filter(study_plan_id=plan)
        status_q=self.request.query_params.get("status")
        if status_q: qs=qs.filter(status=status_q)
        return qs
    def perform_create(self, serializer):
        plan=serializer.validated_data["study_plan"]; ensure_owner(self.request.user, plan); serializer.save()
    def perform_update(self, serializer):
        ensure_owner(self.request.user, self.get_object()); serializer.save()
    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        task=self.get_object(); ensure_owner(request.user, task)
        task.status=StudyTask.Status.COMPLETED; task.completed_at=timezone.now(); task.save(); return Response(self.get_serializer(task).data)

class StudyReminderViewSet(viewsets.ModelViewSet):
    serializer_class=StudyReminderSerializer
    permission_classes=[IsAuthenticated]
    http_method_names=["get","post","patch","delete","head","options"]
    def get_queryset(self):
        qs=StudyReminder.objects.filter(study_task__study_plan__user=self.request.user).select_related("study_task")
        task=self.request.query_params.get("task")
        if task: qs=qs.filter(study_task_id=task)
        return qs
    def perform_create(self, serializer):
        task=serializer.validated_data["study_task"]; ensure_owner(self.request.user, task); serializer.save()
    @action(detail=False, methods=["post"], url_path="send-due")
    def send_due(self, request):
        sent=send_due_reminders(request.user)
        return Response({"sent":sent})
