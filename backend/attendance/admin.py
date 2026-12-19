from django.contrib import admin
from .models import AttendanceSession, AttendanceRecord, AttendanceHistory, Classroom, AttendanceCheckInAttempt


@admin.register(Classroom)
class ClassroomAdmin(admin.ModelAdmin):
    list_display = ("id", "code", "name", "campus", "latitude", "longitude", "geofence_width_m", "geofence_length_m", "max_gps_accuracy_m", "geofence_enabled", "is_active")
    list_filter = ("geofence_enabled", "is_active", "campus")
    search_fields = ("code", "name")


class AttendanceRecordInline(admin.TabularInline):
    model = AttendanceRecord
    extra = 0
    readonly_fields = ("student", "status", "check_in_time", "remarks", "marked_by", "marked_at", "updated_at", "source")
    can_delete = False


@admin.register(AttendanceSession)
class AttendanceSessionAdmin(admin.ModelAdmin):
    list_display = ("id", "course", "class_group", "academic_period", "lecturer", "classroom", "session_date", "status", "geofence_required")
    list_filter = ("status", "session_type", "academic_period", "course", "geofence_required")
    search_fields = ("course__code", "class_group__group_code", "lecturer__username", "topic_or_description")
    readonly_fields = ("created_by", "completed_at", "locked_at", "cancelled_at", "created_at", "updated_at")
    inlines = [AttendanceRecordInline]


@admin.register(AttendanceRecord)
class AttendanceRecordAdmin(admin.ModelAdmin):
    list_display = ("id", "attendance_session", "student", "status", "source", "check_in_time", "marked_by", "marked_at")
    list_filter = ("status", "source", "attendance_session__course")
    search_fields = ("student__username", "student__student_profile__registration_number", "attendance_session__course__code")
    readonly_fields = ("marked_at", "updated_at")


@admin.register(AttendanceHistory)
class AttendanceHistoryAdmin(admin.ModelAdmin):
    list_display = ("id", "attendance_record", "action", "previous_status", "new_status", "changed_by", "changed_at")
    list_filter = ("action", "new_status")
    search_fields = ("attendance_record__student__username", "changed_by__username")
    readonly_fields = ("attendance_record", "previous_status", "new_status", "changed_by", "reason", "changed_at", "action", "metadata")


@admin.register(AttendanceCheckInAttempt)
class AttendanceCheckInAttemptAdmin(admin.ModelAdmin):
    list_display = ("id", "attendance_session", "student", "result", "failure_reason", "gps_accuracy_m", "distance_from_center_m", "attempted_at")
    list_filter = ("result", "failure_reason")
    search_fields = ("student__username", "attendance_session__course__code")
    readonly_fields = ("attendance_session", "student", "attempted_at", "latitude", "longitude", "gps_accuracy_m", "distance_from_center_m", "is_within_geofence", "result", "failure_reason", "failure_detail", "client_metadata")
