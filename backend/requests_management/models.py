from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


class RequestCategory(models.Model):

    name = models.CharField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "request_categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Request(models.Model):

    class Status(models.TextChoices):
        SUBMITTED_TO_CR = "SUBMITTED_TO_CR", "Submitted to CR"
        CR_REVIEW = "CR_REVIEW", "CR Review"
        FORWARDED_TO_OFFICER = "FORWARDED_TO_OFFICER", "Forwarded to Officer"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        RESPONDED = "RESPONDED", "Responded"
        RETURNED_TO_STUDENT = "RETURNED_TO_STUDENT", "Returned to Student"
        RESOLVED = "RESOLVED", "Resolved"
        REJECTED = "REJECTED", "Rejected"
        # legacy values kept for compatibility with existing rows
        SUBMITTED = "SUBMITTED", "Submitted"
        UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
        FORWARDED = "FORWARDED", "Forwarded"

    class Priority(models.TextChoices):
        LOW = "LOW", "Low"
        NORMAL = "NORMAL", "Normal"
        HIGH = "HIGH", "High"
        URGENT = "URGENT", "Urgent"

    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="submitted_requests"
    )

    submitted_through_cr = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="cr_forwarded_requests",
        null=True,
        blank=True
    )

    responsible_officer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="assigned_responsible_requests",
        null=True,
        blank=True
    )

    category = models.ForeignKey(
        RequestCategory,
        on_delete=models.PROTECT,
        related_name="requests"
    )

    class_group = models.ForeignKey(
        "academics.ClassGroup",
        on_delete=models.PROTECT,
        related_name="requests"
    )

    academic_period = models.ForeignKey(
        "academics.AcademicPeriod",
        on_delete=models.PROTECT,
        related_name="requests"
    )

    subject = models.CharField(max_length=200)
    description = models.TextField()
    original_subject = models.CharField(max_length=200, blank=True)
    original_description = models.TextField(blank=True)

    priority = models.CharField(
        max_length=20,
        choices=Priority.choices,
        default=Priority.NORMAL
    )

    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.SUBMITTED_TO_CR
    )

    submitted_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "requests"
        ordering = ["-submitted_at"]

    def clean(self):
        # preserve original content once set
        if self.pk:
            old = Request.objects.filter(pk=self.pk).only("original_subject", "original_description").first()
            if old and old.original_subject and self.original_subject != old.original_subject:
                raise ValidationError("Original request subject cannot be changed.")
            if old and old.original_description and self.original_description != old.original_description:
                raise ValidationError("Original request description cannot be changed.")

    def save(self, *args, **kwargs):
        if not self.original_subject:
            self.original_subject = self.subject
        if not self.original_description:
            self.original_description = self.description
        super().save(*args, **kwargs)

    def __str__(self):
        return self.subject


class RequestAssignment(models.Model):

    class Role(models.TextChoices):
        CR = "CR", "Class Representative"
        OFFICER = "OFFICER", "Responsible Officer/Lecturer"

    request = models.ForeignKey(
        Request,
        on_delete=models.PROTECT,
        related_name="assignments"
    )

    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="request_assignments_made"
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="request_assignments_received"
    )

    assignee_role = models.CharField(max_length=20, choices=Role.choices, default=Role.CR)
    assignment_note = models.TextField(blank=True)
    assigned_at = models.DateTimeField(auto_now_add=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "request_assignments"
        ordering = ["-assigned_at"]

    def __str__(self):
        return f"{self.request_id} - {self.assigned_to.username}"


class RequestHistory(models.Model):

    request = models.ForeignKey(
        Request,
        on_delete=models.PROTECT,
        related_name="history"
    )

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="request_history_actions"
    )

    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    action = models.CharField(max_length=150)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "request_history"
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.request_id} - {self.action}"


class RequestResponse(models.Model):

    request = models.ForeignKey(
        Request,
        on_delete=models.PROTECT,
        related_name="responses"
    )

    responder = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="request_responses"
    )

    response_text = models.TextField()
    is_visible_to_student = models.BooleanField(default=False)
    returned_to_student_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="responses_returned_to_students",
        null=True,
        blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    returned_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "request_responses"
        ordering = ["created_at"]

    def __str__(self):
        return f"Response {self.request_id} by {self.responder_id}"


class RequestAttachment(models.Model):

    request = models.ForeignKey(
        Request,
        on_delete=models.PROTECT,
        related_name="attachments"
    )

    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="request_attachments"
    )

    file = models.FileField(upload_to="request_attachments/")
    original_filename = models.CharField(max_length=255)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "request_attachments"
        ordering = ["-uploaded_at"]

    def __str__(self):
        return self.original_filename
