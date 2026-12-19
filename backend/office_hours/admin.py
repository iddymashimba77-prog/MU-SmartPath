from django.contrib import admin
from .models import OfficeHourSchedule, OfficeHourBooking, OfficeHourHistory


@admin.register(OfficeHourSchedule)
class OfficeHourScheduleAdmin(admin.ModelAdmin):
    list_display = ("id", "lecturer", "course", "academic_period", "start_datetime", "end_datetime", "session_mode", "status")
    list_filter = ("status", "session_mode", "academic_period")
    search_fields = ("lecturer__username", "course__code", "course__name")
    readonly_fields = ("created_at", "updated_at")


@admin.register(OfficeHourBooking)
class OfficeHourBookingAdmin(admin.ModelAdmin):
    list_display = ("id", "office_hour_schedule", "student", "slot", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("student__username", "office_hour_schedule__course__code", "office_hour_schedule__lecturer__username")
    readonly_fields = ("created_at", "updated_at")


@admin.register(OfficeHourHistory)
class OfficeHourHistoryAdmin(admin.ModelAdmin):
    list_display = ("id", "action", "actor", "booking", "schedule", "previous_status", "new_status", "created_at")
    list_filter = ("action",)
    readonly_fields = ("booking", "schedule", "actor", "action", "previous_status", "new_status", "reason", "created_at")
