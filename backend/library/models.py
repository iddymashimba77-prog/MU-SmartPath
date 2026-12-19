import os
import uuid
from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


def material_upload_path(instance, filename):
    _, ext = os.path.splitext(filename)
    safe = uuid.uuid4().hex
    mat_id = instance.material_id or "unassigned"
    return f"library/materials/{mat_id}/{safe}{ext.lower()}"


class MaterialCategory(models.Model):
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "library_material_categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class LearningMaterial(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        PUBLISHED = "PUBLISHED", "Published"
        UNPUBLISHED = "UNPUBLISHED", "Unpublished"
        ARCHIVED = "ARCHIVED", "Archived"

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    category = models.ForeignKey(MaterialCategory, on_delete=models.PROTECT, related_name="materials")
    academic_period = models.ForeignKey("academics.AcademicPeriod", on_delete=models.PROTECT, null=True, blank=True, related_name="learning_materials")
    academic_year = models.CharField(max_length=20, blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="uploaded_materials")
    status = models.CharField(max_length=30, choices=Status.choices, default=Status.DRAFT)
    is_published = models.BooleanField(default=False)
    copyright_info = models.TextField(blank=True)
    visibility_notes = models.TextField(blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="approved_materials")
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    courses = models.ManyToManyField("academics.Course", through="MaterialCourse", related_name="library_materials")

    class Meta:
        db_table = "library_learning_materials"
        ordering = ["-created_at"]

    def clean(self):
        if self.academic_period and not self.academic_year:
            self.academic_year = self.academic_period.academic_year

    def save(self, *args, **kwargs):
        self.is_published = self.status == self.Status.PUBLISHED
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title


class MaterialCourse(models.Model):
    material = models.ForeignKey(LearningMaterial, on_delete=models.CASCADE, related_name="material_courses")
    course = models.ForeignKey("academics.Course", on_delete=models.PROTECT, related_name="course_materials")
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "library_material_courses"
        constraints = [models.UniqueConstraint(fields=["material", "course"], name="unique_material_course")]
        ordering = ["course__code"]

    def __str__(self):
        return f"{self.material_id}-{self.course_id}"


class MaterialAttachment(models.Model):
    material = models.ForeignKey(LearningMaterial, on_delete=models.CASCADE, related_name="attachments")
    original_filename = models.CharField(max_length=255)
    file = models.FileField(upload_to=material_upload_path)
    file_format = models.CharField(max_length=20)
    mime_type = models.CharField(max_length=100)
    file_size = models.PositiveBigIntegerField()
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="uploaded_material_attachments")
    version = models.PositiveSmallIntegerField(default=1)
    is_active = models.BooleanField(default=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "library_material_attachments"
        ordering = ["-uploaded_at"]


class MaterialApprovalHistory(models.Model):
    material = models.ForeignKey(LearningMaterial, on_delete=models.CASCADE, related_name="approval_history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="material_approval_actions")
    action = models.CharField(max_length=50)
    from_status = models.CharField(max_length=30, blank=True)
    to_status = models.CharField(max_length=30, blank=True)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "library_material_approval_history"
        ordering = ["created_at"]


class MaterialAccessLog(models.Model):
    material = models.ForeignKey(LearningMaterial, on_delete=models.CASCADE, related_name="access_logs")
    attachment = models.ForeignKey(MaterialAttachment, on_delete=models.CASCADE, null=True, blank=True, related_name="access_logs")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="material_access_logs")
    course = models.ForeignKey("academics.Course", on_delete=models.PROTECT, null=True, blank=True, related_name="material_access_logs")
    action = models.CharField(max_length=30, default="VIEW")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "library_material_access_logs"
        ordering = ["-created_at"]
