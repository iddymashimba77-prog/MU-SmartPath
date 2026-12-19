from django.contrib import admin
from .models import MaterialCategory, LearningMaterial, MaterialCourse, MaterialAttachment, MaterialApprovalHistory, MaterialAccessLog


@admin.register(MaterialCategory)
class MaterialCategoryAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name",)


class MaterialCourseInline(admin.TabularInline):
    model = MaterialCourse
    extra = 0


class MaterialAttachmentInline(admin.TabularInline):
    model = MaterialAttachment
    extra = 0
    readonly_fields = ("original_filename", "file_format", "mime_type", "file_size", "uploaded_by", "version", "uploaded_at")


@admin.register(LearningMaterial)
class LearningMaterialAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "category", "status", "is_published", "uploaded_by", "academic_year", "created_at")
    list_filter = ("status", "is_published", "category", "academic_year")
    search_fields = ("title", "description")
    readonly_fields = ("is_published", "submitted_at", "approved_at", "approved_by", "rejected_at", "published_at", "created_at", "updated_at")
    inlines = [MaterialCourseInline, MaterialAttachmentInline]


@admin.register(MaterialApprovalHistory)
class MaterialApprovalHistoryAdmin(admin.ModelAdmin):
    list_display = ("id", "material", "action", "from_status", "to_status", "actor", "created_at")
    list_filter = ("action", "to_status")
    search_fields = ("material__title", "actor__username")


@admin.register(MaterialAccessLog)
class MaterialAccessLogAdmin(admin.ModelAdmin):
    list_display = ("id", "material", "user", "course", "action", "created_at")
    list_filter = ("action",)
    search_fields = ("material__title", "user__username")
