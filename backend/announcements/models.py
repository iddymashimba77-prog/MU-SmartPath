import os, uuid
from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError

def announcement_attachment_path(instance, filename):
    _, ext = os.path.splitext(filename)
    return f"announcements/{uuid.uuid4().hex}{ext.lower()}"


class AnnouncementCategory(models.Model):
    name = models.CharField(max_length=150, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        db_table = "announcement_categories"
        ordering = ["name"]
    def __str__(self): return self.name


class Announcement(models.Model):
    class Status(models.TextChoices):
        DRAFT="DRAFT","Draft"
        PENDING_APPROVAL="PENDING_APPROVAL","Pending Approval"
        PUBLISHED="PUBLISHED","Published"
        ARCHIVED="ARCHIVED","Archived"

    class Priority(models.TextChoices):
        LOW="LOW","Low"; NORMAL="NORMAL","Normal"; HIGH="HIGH","High"; URGENT="URGENT","Urgent"

    class Visibility(models.TextChoices):
        ALL="ALL","All Users"
        STUDENTS="STUDENTS","Students"
        LECTURERS="LECTURERS","Lecturers"
        OFFICERS="OFFICERS","Officers"
        SPECIFIC="SPECIFIC","Specific Audience"

    title = models.CharField(max_length=255)
    content = models.TextField()
    category = models.ForeignKey(AnnouncementCategory, on_delete=models.PROTECT, related_name="announcements")
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.NORMAL)
    target_audience = models.CharField(max_length=20, choices=Visibility.choices, default=Visibility.ALL)
    target_class_group = models.ForeignKey("academics.ClassGroup", on_delete=models.PROTECT, null=True, blank=True, related_name="announcements")
    publication_status = models.CharField(max_length=30, choices=Status.choices, default=Status.DRAFT)
    publish_at = models.DateTimeField(null=True, blank=True)
    expiry_at = models.DateTimeField(null=True, blank=True)
    is_pinned = models.BooleanField(default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_announcements")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="approved_announcements")
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "announcements"
        ordering = ["-is_pinned","-published_at","-created_at"]

    def clean(self):
        if self.expiry_at and self.publish_at and self.expiry_at < self.publish_at:
            raise ValidationError("expiry_at cannot be before publish_at.")


class AnnouncementAttachment(models.Model):
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField(upload_to=announcement_attachment_path)
    original_filename = models.CharField(max_length=255, blank=True)
    file_type = models.CharField(max_length=100, blank=True)
    file_size = models.PositiveBigIntegerField(default=0)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="announcement_attachments")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        db_table = "announcement_attachments"


class AnnouncementHistory(models.Model):
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="announcement_actions")
    action = models.CharField(max_length=50)
    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        db_table = "announcement_history"
        ordering = ["-created_at"]


class AnnouncementReadReceipt(models.Model):
    announcement = models.ForeignKey(Announcement, on_delete=models.CASCADE, related_name="read_receipts")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="announcement_reads")
    read_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        db_table = "announcement_read_receipts"
        constraints = [models.UniqueConstraint(fields=["announcement","user"], name="unique_announcement_read")]
