from django.contrib import admin
from .models import AdminActionLog

@admin.register(AdminActionLog)
class AdminActionLogAdmin(admin.ModelAdmin):
    list_display=("id","action_type","actor","target_user","summary","created_at")
    readonly_fields=("actor","target_user","action_type","summary","metadata","created_at")
    list_filter=("action_type",)
