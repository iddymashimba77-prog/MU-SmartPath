from django.contrib import admin
from .models import TimetableEntry, TimetableHistory, TimetableImportBatch

class TimetableHistoryInline(admin.TabularInline):
    model = TimetableHistory
    extra = 0
    readonly_fields = ("actor","action","previous_status","new_status","snapshot","note","created_at")
    can_delete = False

@admin.register(TimetableEntry)
class TimetableEntryAdmin(admin.ModelAdmin):
    list_display = ("id","course","class_group","lecturer","day_of_week","start_time","end_time","venue","status","is_published","source")
    list_filter = ("status","is_published","day_of_week","session_type","source")
    search_fields = ("course__code","course__name","class_group__group_code","lecturer__username","venue")
    readonly_fields = ("created_by","created_at","updated_at")
    inlines = [TimetableHistoryInline]

@admin.register(TimetableImportBatch)
class TimetableImportBatchAdmin(admin.ModelAdmin):
    list_display = ("id","uploaded_by","file_name","status","total_rows","valid_rows","error_rows","created_rows","duplicate_rows","created_at")
    list_filter = ("status",)
    readonly_fields = ("created_at",)
