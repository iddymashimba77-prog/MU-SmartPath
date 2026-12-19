from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError


class OfficeHourSchedule(models.Model):
    class SessionMode(models.TextChoices):
        INDIVIDUAL = "INDIVIDUAL", "Individual"
        GROUP = "GROUP", "Group"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"
        CANCELLED = "CANCELLED", "Cancelled"
        COMPLETED = "COMPLETED", "Completed"

    lecturer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="office_hour_schedules")
    course = models.ForeignKey("academics.Course", on_delete=models.PROTECT, related_name="office_hour_schedules")
    academic_period = models.ForeignKey("academics.AcademicPeriod", on_delete=models.PROTECT, related_name="office_hour_schedules")
    availability = models.ForeignKey("appointments.StaffAvailability", on_delete=models.PROTECT, null=True, blank=True, related_name="office_hour_schedules")
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField()
    consultation_duration = models.PositiveSmallIntegerField(default=15, help_text="Minutes per consultation slot")
    session_mode = models.CharField(max_length=20, choices=SessionMode.choices, default=SessionMode.INDIVIDUAL)
    maximum_participants = models.PositiveSmallIntegerField(default=1)
    location = models.CharField(max_length=200, blank=True)
    meeting_platform = models.CharField(max_length=100, blank=True)
    meeting_link = models.CharField(max_length=500, blank=True)
    consultation_instructions = models.TextField(blank=True)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "office_hour_schedules"
        ordering = ["-start_datetime"]

    def clean(self):
        if self.end_datetime <= self.start_datetime:
            raise ValidationError("end_datetime must be after start_datetime.")
        if self.consultation_duration <= 0:
            raise ValidationError("consultation_duration must be positive.")
        if self.session_mode == self.SessionMode.INDIVIDUAL:
            self.maximum_participants = 1
        if self.maximum_participants <= 0:
            raise ValidationError("maximum_participants must be positive.")

    def __str__(self):
        return f"OfficeHour {self.id} {self.lecturer_id} {self.course_id}"


class OfficeHourBooking(models.Model):
    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        CONFIRMED = "CONFIRMED", "Confirmed"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"
        COMPLETED = "COMPLETED", "Completed"
        NO_SHOW = "NO_SHOW", "No Show"

    office_hour_schedule = models.ForeignKey(OfficeHourSchedule, on_delete=models.PROTECT, related_name="bookings")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="office_hour_bookings")
    slot = models.ForeignKey("appointments.AppointmentSlot", on_delete=models.PROTECT, related_name="office_hour_bookings")
    appointment = models.ForeignKey("appointments.Appointment", on_delete=models.PROTECT, null=True, blank=True, related_name="office_hour_bookings")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.REQUESTED)
    student_question = models.TextField(blank=True)
    lecturer_notes = models.TextField(blank=True)
    cancel_reason = models.TextField(blank=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="cancelled_office_hour_bookings")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "office_hour_bookings"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["office_hour_schedule", "student", "slot"], name="unique_office_hour_booking_student_slot")
        ]

    def __str__(self):
        return f"OHBooking {self.id} {self.student_id} {self.status}"


class OfficeHourHistory(models.Model):
    booking = models.ForeignKey(OfficeHourBooking, on_delete=models.CASCADE, null=True, blank=True, related_name="history")
    schedule = models.ForeignKey(OfficeHourSchedule, on_delete=models.CASCADE, null=True, blank=True, related_name="history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="office_hour_history_actions")
    action = models.CharField(max_length=50)
    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "office_hour_history"
        ordering = ["-created_at"]
