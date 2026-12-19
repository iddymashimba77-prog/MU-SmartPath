from django.contrib import admin
from .models import ForumCategory, DiscussionTopic, DiscussionPost, DiscussionAttachment, DiscussionReaction, DiscussionReport, DiscussionModerationHistory

@admin.register(ForumCategory)
class ForumCategoryAdmin(admin.ModelAdmin):
    list_display = ("id","name","is_active")
    list_filter = ("is_active",)
    search_fields = ("name",)

@admin.register(DiscussionTopic)
class DiscussionTopicAdmin(admin.ModelAdmin):
    list_display = ("id","title","course","category","topic_type","status","is_pinned","is_locked","created_by","created_at")
    list_filter = ("status","topic_type","is_pinned","is_locked","category")
    search_fields = ("title","description","created_by__username")

@admin.register(DiscussionPost)
class DiscussionPostAdmin(admin.ModelAdmin):
    list_display = ("id","topic","author","parent_post","status","created_at")
    list_filter = ("status",)
    search_fields = ("content","author__username")

@admin.register(DiscussionReport)
class DiscussionReportAdmin(admin.ModelAdmin):
    list_display = ("id","post","reported_by","reason","status","reviewed_by","created_at")
    list_filter = ("status","reason")
    search_fields = ("description","reported_by__username")

@admin.register(DiscussionModerationHistory)
class DiscussionModerationHistoryAdmin(admin.ModelAdmin):
    list_display = ("id","action","actor","topic","post","created_at")
    list_filter = ("action",)
    readonly_fields = ("topic","post","actor","action","reason","created_at")
