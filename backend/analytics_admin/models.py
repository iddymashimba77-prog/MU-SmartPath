from django.conf import settings
from django.db import models


class AdminActionLog(models.Model):
    class ActionType(models.TextChoices):
        USER_ACTIVATED = "USER_ACTIVATED", "User activated"
        USER_DEACTIVATED = "USER_DEACTIVATED", "User deactivated"
        ROLE_ASSIGNED = "ROLE_ASSIGNED", "Role assigned"
        ROLE_REMOVED = "ROLE_REMOVED", "Role removed"
        USER_UPDATED = "USER_UPDATED", "User updated"

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="admin_actions_performed")
    target_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="admin_actions_received")
    action_type = models.CharField(max_length=50, choices=ActionType.choices)
    summary = models.CharField(max_length=255)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "admin_action_logs"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action_type} by {self.actor_id}"
