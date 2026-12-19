from django.contrib import admin
from .models import EventCategory, UniversityEvent, EventRegistration, EventAttendance, EventHistory
admin.site.register(EventCategory)
@admin.register(UniversityEvent)
class UniversityEventAdmin(admin.ModelAdmin):
    list_display=("id","title","category","start_datetime","end_datetime","publication_status","visibility")
    list_filter=("publication_status","visibility","category")
    search_fields=("title","description","venue")
admin.site.register(EventRegistration)
admin.site.register(EventAttendance)
admin.site.register(EventHistory)
