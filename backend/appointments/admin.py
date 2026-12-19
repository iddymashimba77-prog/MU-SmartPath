from django.contrib import admin
from .models import StaffAvailability, AvailabilityException, AppointmentSlot, Appointment, AppointmentHistory, QueueEntry

@admin.register(StaffAvailability)
class StaffAvailabilityAdmin(admin.ModelAdmin):
    list_display = ("id","staff","date","day_of_week","start_time","end_time","slot_duration_minutes","max_appointments_per_slot","is_active")
    list_filter = ("is_active","day_of_week")
    search_fields = ("staff__username",)

@admin.register(AvailabilityException)
class AvailabilityExceptionAdmin(admin.ModelAdmin):
    list_display = ("id","staff","date","start_time","end_time","is_full_day","reason")
    list_filter = ("is_full_day","date")

@admin.register(AppointmentSlot)
class AppointmentSlotAdmin(admin.ModelAdmin):
    list_display = ("id","staff","date","start_time","end_time","capacity","booked_count","status")
    list_filter = ("status","date")
    search_fields = ("staff__username",)

class AppointmentHistoryInline(admin.TabularInline):
    model = AppointmentHistory
    extra = 0
    readonly_fields = ("actor","previous_status","new_status","action","note","created_at")
    can_delete = False

@admin.register(Appointment)
class AppointmentAdmin(admin.ModelAdmin):
    list_display = ("id","student","staff","status","booking_mode","appointment_date","start_time","routed_through_cr")
    list_filter = ("status","booking_mode")
    search_fields = ("student__username","staff__username")
    readonly_fields = ("requested_at","confirmed_at","cancelled_at","completed_at","updated_at")
    inlines = [AppointmentHistoryInline]

@admin.register(QueueEntry)
class QueueEntryAdmin(admin.ModelAdmin):
    list_display = ("id","staff","service_date","queue_number","status","appointment","checked_in_at")
    list_filter = ("status","service_date")
    search_fields = ("staff__username","appointment__student__username")
