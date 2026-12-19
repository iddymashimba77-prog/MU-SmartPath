from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


class EventCategory(models.Model):
    name = models.CharField(max_length=120, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "event_categories"
        ordering = ["name"]

    def __str__(self): return self.name


class UniversityEvent(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING_APPROVAL = "PENDING_APPROVAL", "Pending Approval"
        PUBLISHED = "PUBLISHED", "Published"
        CANCELLED = "CANCELLED", "Cancelled"
        COMPLETED = "COMPLETED", "Completed"
        ARCHIVED = "ARCHIVED", "Archived"

    class Visibility(models.TextChoices):
        UNIVERSITY_WIDE = "UNIVERSITY_WIDE", "University Wide"
        STUDENTS = "STUDENTS", "Students"
        STAFF = "STAFF", "Staff"
        SPECIFIC_AUDIENCE = "SPECIFIC_AUDIENCE", "Specific Audience"

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    category = models.ForeignKey(EventCategory, on_delete=models.PROTECT, related_name="events")
    organizer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="organized_events")
    campus = models.ForeignKey("academics.Campus", on_delete=models.PROTECT, null=True, blank=True, related_name="events")
    venue = models.CharField(max_length=255, blank=True)
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    registration_deadline = models.DateTimeField(null=True, blank=True)
    capacity = models.PositiveIntegerField(null=True, blank=True)
    registration_required = models.BooleanField(default=False)
    publication_status = models.CharField(max_length=30, choices=Status.choices, default=Status.DRAFT)
    visibility = models.CharField(max_length=30, choices=Visibility.choices, default=Visibility.UNIVERSITY_WIDE)
    target_class_group = models.ForeignKey("academics.ClassGroup", on_delete=models.PROTECT, null=True, blank=True, related_name="targeted_events")
    contact_information = models.CharField(max_length=255, blank=True)
    poster = models.FileField(upload_to="events/posters/", null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_events")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="approved_events")
    approved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "university_events"
        ordering = ["-start_datetime"]

    def clean(self):
        if self.end_datetime <= self.start_datetime:
            raise ValidationError("end_datetime must be after start_datetime.")
        if self.registration_deadline and self.registration_deadline > self.start_datetime:
            raise ValidationError("registration_deadline must be on or before start_datetime.")

    def __str__(self): return self.title


class EventRegistration(models.Model):
    class Status(models.TextChoices):
        REGISTERED = "REGISTERED", "Registered"
        CANCELLED = "CANCELLED", "Cancelled"

    event = models.ForeignKey(UniversityEvent, on_delete=models.CASCADE, related_name="registrations")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="event_registrations")
    registration_status = models.CharField(max_length=20, choices=Status.choices, default=Status.REGISTERED)
    registered_at = models.DateTimeField(auto_now_add=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "event_registrations"
        constraints = [models.UniqueConstraint(fields=["event","user"], name="unique_event_registration_user")]

class EventAttendance(models.Model):
    class Status(models.TextChoices):
        PRESENT = "PRESENT", "Present"
        ABSENT = "ABSENT", "Absent"

    event = models.ForeignKey(UniversityEvent, on_delete=models.CASCADE, related_name="attendance_records")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="event_attendance_records")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PRESENT)
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="marked_event_attendance")
    marked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "event_attendance"
        constraints = [models.UniqueConstraint(fields=["event","user"], name="unique_event_attendance_user")]


class EventHistory(models.Model):
    event = models.ForeignKey(UniversityEvent, on_delete=models.CASCADE, related_name="history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="event_actions")
    action = models.CharField(max_length=50)
    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "event_history"
        ordering = ["-created_at"]
