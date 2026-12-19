import os, uuid
from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


def regulation_upload_path(instance, filename):
    _, ext = os.path.splitext(filename)
    return f"regulations/documents/{uuid.uuid4().hex}{ext.lower()}"


class RegulationCategory(models.Model):
    name = models.CharField(max_length=150, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "regulation_categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class RegulationDocument(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Approval"
        APPROVED = "APPROVED", "Approved"
        PUBLISHED = "PUBLISHED", "Published"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"
        ARCHIVED = "ARCHIVED", "Archived"

    title = models.CharField(max_length=255)
    document_code = models.CharField(max_length=100, unique=True)
    category = models.ForeignKey(RegulationCategory, on_delete=models.PROTECT, related_name="documents")
    description = models.TextField(blank=True)
    document_file = models.FileField(upload_to=regulation_upload_path)
    original_filename = models.CharField(max_length=255, blank=True)
    file_type = models.CharField(max_length=100, blank=True)
    file_size = models.PositiveBigIntegerField(default=0)
    version_number = models.CharField(max_length=50, default="1.0")
    issuing_authority = models.CharField(max_length=255, blank=True)
    effective_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    publication_status = models.CharField(max_length=30, choices=Status.choices, default=Status.DRAFT)
    is_featured = models.BooleanField(default=False)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="uploaded_regulations")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="approved_regulations")
    approved_at = models.DateTimeField(null=True, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "regulation_documents"
        ordering = ["-created_at"]

    def clean(self):
        if self.expiry_date and self.effective_date and self.expiry_date < self.effective_date:
            raise ValidationError("expiry_date cannot be before effective_date.")

    def __str__(self):
        return f"{self.document_code} - {self.title}"


class RegulationClause(models.Model):
    regulation_document = models.ForeignKey(RegulationDocument, on_delete=models.CASCADE, related_name="clauses")
    clause_number = models.CharField(max_length=100)
    heading = models.CharField(max_length=255, blank=True)
    content = models.TextField()
    parent_clause = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="children")
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "regulation_clauses"
        ordering = ["display_order", "id"]
        constraints = [
            models.UniqueConstraint(fields=["regulation_document", "parent_clause", "clause_number"], name="unique_clause_number_per_parent")
        ]

    def clean(self):
        if self.parent_clause_id and self.parent_clause.regulation_document_id != self.regulation_document_id:
            raise ValidationError("Parent clause must belong to the same document.")

    def __str__(self):
        return f"{self.regulation_document_id} {self.clause_number}"


class RegulationDocumentHistory(models.Model):
    regulation_document = models.ForeignKey(RegulationDocument, on_delete=models.CASCADE, related_name="history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="regulation_actions")
    action = models.CharField(max_length=50)
    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "regulation_document_history"
        ordering = ["-created_at"]


class RegulationBookmark(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="regulation_bookmarks")
    document = models.ForeignKey(RegulationDocument, on_delete=models.CASCADE, related_name="bookmarks")
    clause = models.ForeignKey(RegulationClause, on_delete=models.CASCADE, null=True, blank=True, related_name="bookmarks")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "regulation_bookmarks"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "document", "clause"], name="unique_regulation_bookmark")
        ]
