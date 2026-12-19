from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


class TimetableEntry(models.Model):
    class SessionType(models.TextChoices):
        LECTURE = "LECTURE", "Lecture"
        TUTORIAL = "TUTORIAL", "Tutorial"
        PRACTICAL = "PRACTICAL", "Practical"
        SEMINAR = "SEMINAR", "Seminar"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"
        CANCELLED = "CANCELLED", "Cancelled"
        RESCHEDULED = "RESCHEDULED", "Rescheduled"

    class DayOfWeek(models.IntegerChoices):
        MONDAY = 0, "Monday"
        TUESDAY = 1, "Tuesday"
        WEDNESDAY = 2, "Wednesday"
        THURSDAY = 3, "Thursday"
        FRIDAY = 4, "Friday"
        SATURDAY = 5, "Saturday"
        SUNDAY = 6, "Sunday"

    course = models.ForeignKey("academics.Course", on_delete=models.PROTECT, related_name="timetable_entries")
    academic_period = models.ForeignKey("academics.AcademicPeriod", on_delete=models.PROTECT, related_name="timetable_entries")
    class_group = models.ForeignKey("academics.ClassGroup", on_delete=models.PROTECT, related_name="timetable_entries")
    lecturer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="timetable_entries")
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    venue = models.CharField(max_length=200, blank=True)
    session_type = models.CharField(max_length=20, choices=SessionType.choices, default=SessionType.LECTURE)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    is_published = models.BooleanField(default=False)
    source = models.CharField(max_length=50, default="MANUAL")  # MANUAL / CSV_IMPORT / FUTURE_API
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_timetable_entries", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "timetable_entries"
        ordering = ["academic_period", "day_of_week", "start_time", "class_group"]
        indexes = [
            models.Index(fields=["academic_period", "day_of_week", "start_time"]),
            models.Index(fields=["class_group", "day_of_week"]),
            models.Index(fields=["lecturer", "day_of_week"]),
        ]

    def clean(self):
        if self.end_time <= self.start_time:
            raise ValidationError("end_time must be after start_time.")
        if self.class_group_id and self.academic_period_id and self.class_group.academic_period_id != self.academic_period_id:
            raise ValidationError("class_group does not belong to academic_period.")
        if self.class_group_id and self.course_id and self.class_group.programme.department_id != self.course.department_id:
            # allow cross-dept? keep permissive but could be flagged; do not block hard except obvious mismatch not required
            pass
        if self.status == self.Status.PUBLISHED:
            self.is_published = True
        if self.status in (self.Status.DRAFT, self.Status.CANCELLED, self.Status.RESCHEDULED):
            if self.status != self.Status.PUBLISHED:
                # published flag follows status
                if self.status == self.Status.DRAFT:
                    pass

    def save(self, *args, **kwargs):
        self.is_published = self.status == self.Status.PUBLISHED
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.course_id} {self.get_day_of_week_display()} {self.start_time}-{self.end_time}"


class TimetableHistory(models.Model):
    entry = models.ForeignKey(TimetableEntry, on_delete=models.CASCADE, related_name="history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="timetable_history_actions")
    action = models.CharField(max_length=100)
    previous_status = models.CharField(max_length=20, blank=True)
    new_status = models.CharField(max_length=20, blank=True)
    snapshot = models.JSONField(default=dict, blank=True)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "timetable_history"
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.entry_id} {self.action}"


class TimetableImportBatch(models.Model):
    class Status(models.TextChoices):
        PREVIEWED = "PREVIEWED", "Previewed"
        COMMITTED = "COMMITTED", "Committed"
        FAILED = "FAILED", "Failed"

    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="timetable_imports")
    source_name = models.CharField(max_length=255, default="CSV Upload")
    file_name = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PREVIEWED)
    total_rows = models.PositiveIntegerField(default=0)
    valid_rows = models.PositiveIntegerField(default=0)
    error_rows = models.PositiveIntegerField(default=0)
    created_rows = models.PositiveIntegerField(default=0)
    duplicate_rows = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "timetable_import_batches"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Import {self.id} {self.status}"
