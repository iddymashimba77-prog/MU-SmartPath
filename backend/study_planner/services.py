from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone
from notifications.services import safe_notify
from .models import StudyPlan, StudyTask, StudyReminder

REMINDER_CATEGORY = "REMINDER"


def ensure_owner(user, obj):
    owner_id = getattr(obj, "user_id", None)
    if owner_id is None and hasattr(obj, "study_plan"):
        owner_id = obj.study_plan.user_id
    if owner_id != user.id:
        raise PermissionDenied("Not allowed.")


def mark_overdue_tasks(user):
    now = timezone.now()
    StudyTask.objects.filter(study_plan__user=user, status__in=[StudyTask.Status.PENDING, StudyTask.Status.IN_PROGRESS], due_date__lt=now).update(status=StudyTask.Status.MISSED)


def send_due_reminders(user, limit=20):
    """Send due in-app reminders for the authenticated user (best-effort, no background worker claimed)."""
    now = timezone.now()
    qs = StudyReminder.objects.select_related("study_task","study_task__study_plan").filter(
        study_task__study_plan__user=user, status=StudyReminder.Status.PENDING, reminder_datetime__lte=now
    )[:limit]
    sent = 0
    for rem in qs:
        task = rem.study_task
        msg = rem.reminder_message or f"Reminder: {task.title} is due/planned."
        safe_notify(
            recipient_ids=[user.id],
            title="Study reminder",
            message=msg,
            notification_type="STUDY_REMINDER",
            category="SYSTEM",
            related_object_type="StudyTask",
            related_object_id=task.id,
            event_key_prefix=f"study-reminder:{rem.id}",
        )
        rem.status = StudyReminder.Status.SENT
        rem.sent_at = now
        rem.save(update_fields=["status","sent_at"])
        sent += 1
    return sent
