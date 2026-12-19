from django.contrib import admin
from .models import RegulationCategory, RegulationDocument, RegulationClause, RegulationDocumentHistory, RegulationBookmark

@admin.register(RegulationCategory)
class RegulationCategoryAdmin(admin.ModelAdmin):
    list_display=("id","name","is_active")
    search_fields=("name",)

class ClauseInline(admin.TabularInline):
    model = RegulationClause
    extra = 0

@admin.register(RegulationDocument)
class RegulationDocumentAdmin(admin.ModelAdmin):
    list_display=("id","title","document_code","category","publication_status","version_number","is_featured")
    list_filter=("publication_status","category","is_featured")
    search_fields=("title","document_code","description")
    readonly_fields=("approved_by","approved_at","published_at","created_at","updated_at")
    inlines=[ClauseInline]

@admin.register(RegulationDocumentHistory)
class RegulationDocumentHistoryAdmin(admin.ModelAdmin):
    list_display=("id","regulation_document","action","previous_status","new_status","actor","created_at")
    readonly_fields=("regulation_document","actor","action","previous_status","new_status","reason","created_at")
