from django.conf import settings
from django.db import models
from django.core.exceptions import ValidationError
from django.utils import timezone


class StaffAvailability(models.Model):
    class DayOfWeek(models.IntegerChoices):
        MONDAY = 0, "Monday"
        TUESDAY = 1, "Tuesday"
        WEDNESDAY = 2, "Wednesday"
        THURSDAY = 3, "Thursday"
        FRIDAY = 4, "Friday"
        SATURDAY = 5, "Saturday"
        SUNDAY = 6, "Sunday"

    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="availabilities")
    date = models.DateField(null=True, blank=True, help_text="Specific date; leave blank for recurring weekly availability.")
    day_of_week = models.IntegerField(choices=DayOfWeek.choices, null=True, blank=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    slot_duration_minutes = models.PositiveSmallIntegerField(default=30)
    max_appointments_per_slot = models.PositiveSmallIntegerField(default=1)
    location = models.CharField(max_length=200, blank=True)
    meeting_method = models.CharField(max_length=100, blank=True, help_text="e.g. In-person, Phone, Online")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "staff_availabilities"
        ordering = ["staff", "date", "day_of_week", "start_time"]

    def clean(self):
        if self.end_time <= self.start_time:
            raise ValidationError("end_time must be after start_time.")
        if self.slot_duration_minutes <= 0:
            raise ValidationError("slot_duration_minutes must be positive.")
        if not self.date and self.day_of_week is None:
            raise ValidationError("Either date or day_of_week must be provided.")
        if self.date and self.day_of_week is not None and self.date.weekday() != self.day_of_week:
            raise ValidationError("day_of_week does not match date.")

    def __str__(self):
        d = self.date or self.get_day_of_week_display()
        return f"{self.staff_id} {d} {self.start_time}-{self.end_time}"


class AvailabilityException(models.Model):
    """Marks unavailable/break periods within or on a date for a staff member."""
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="availability_exceptions")
    date = models.DateField()
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    reason = models.CharField(max_length=255, blank=True)
    is_full_day = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "availability_exceptions"
        ordering = ["-date", "start_time"]

    def clean(self):
        if self.is_full_day:
            return
        if not self.start_time or not self.end_time:
            raise ValidationError("start_time and end_time are required for partial exceptions.")
        if self.end_time <= self.start_time:
            raise ValidationError("end_time must be after start_time.")

    def __str__(self):
        return f"Exception {self.staff_id} {self.date}"


class AppointmentSlot(models.Model):
    class Status(models.TextChoices):
        AVAILABLE = "AVAILABLE", "Available"
        RESERVED = "RESERVED", "Reserved"
        BOOKED = "BOOKED", "Booked"
        CANCELLED = "CANCELLED", "Cancelled"
        UNAVAILABLE = "UNAVAILABLE", "Unavailable"

    availability = models.ForeignKey(StaffAvailability, on_delete=models.PROTECT, related_name="slots")
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="appointment_slots")
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    capacity = models.PositiveSmallIntegerField(default=1)
    booked_count = models.PositiveSmallIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.AVAILABLE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "appointment_slots"
        ordering = ["date", "start_time"]
        constraints = [
            models.UniqueConstraint(fields=["staff", "date", "start_time", "end_time"], name="unique_staff_slot_window")
        ]

    def clean(self):
        if self.end_time <= self.start_time:
            raise ValidationError("end_time must be after start_time.")
        if self.booked_count > self.capacity:
            raise ValidationError("booked_count cannot exceed capacity.")

    @property
    def is_bookable(self):
        return self.status == self.Status.AVAILABLE and self.booked_count < self.capacity

    def __str__(self):
        return f"{self.staff_id} {self.date} {self.start_time}-{self.end_time} ({self.status})"


class Appointment(models.Model):
    class BookingMode(models.TextChoices):
        STUDENT_SELECT = "STUDENT_SELECT", "Student Select"
        STAFF_ASSIGN = "STAFF_ASSIGN", "Staff Assign"

    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        CR_REVIEW = "CR_REVIEW", "CR Review"
        FORWARDED_TO_STAFF = "FORWARDED_TO_STAFF", "Forwarded to Staff"
        APPROVED = "APPROVED", "Approved"
        ASSIGNED = "ASSIGNED", "Assigned"
        CONFIRMED = "CONFIRMED", "Confirmed"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"
        REJECTED = "REJECTED", "Rejected"
        NO_SHOW = "NO_SHOW", "No Show"

    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="student_appointments")
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="staff_appointments")
    routed_through_cr = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="cr_routed_appointments")
    class_group = models.ForeignKey("academics.ClassGroup", on_delete=models.PROTECT, null=True, blank=True, related_name="appointments")
    academic_period = models.ForeignKey("academics.AcademicPeriod", on_delete=models.PROTECT, null=True, blank=True, related_name="appointments")
    slot = models.ForeignKey(AppointmentSlot, on_delete=models.PROTECT, null=True, blank=True, related_name="appointments")
    booking_mode = models.CharField(max_length=20, choices=BookingMode.choices)
    appointment_date = models.DateField(null=True, blank=True)
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    purpose = models.TextField()
    location = models.CharField(max_length=200, blank=True)
    meeting_method = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=30, choices=Status.choices, default=Status.REQUESTED)
    requested_at = models.DateTimeField(auto_now_add=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="cancelled_appointments")
    cancel_reason = models.TextField(blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "appointments"
        ordering = ["-requested_at"]

    def clean(self):
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValidationError("end_time must be after start_time.")

    def __str__(self):
        return f"Appointment {self.pk} {self.student_id}->{self.staff_id} {self.status}"


class AppointmentHistory(models.Model):
    appointment = models.ForeignKey(Appointment, on_delete=models.PROTECT, related_name="history")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="appointment_history_actions")
    previous_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30, blank=True)
    action = models.CharField(max_length=100)
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "appointment_history"
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.appointment_id} {self.action}"


class QueueEntry(models.Model):
    class Status(models.TextChoices):
        WAITING = "WAITING", "Waiting"
        CALLED = "CALLED", "Called"
        SERVING = "SERVING", "Serving"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"
        NO_SHOW = "NO_SHOW", "No Show"
        SKIPPED = "SKIPPED", "Skipped"

    appointment = models.OneToOneField(Appointment, on_delete=models.PROTECT, related_name="queue_entry")
    staff = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="queue_entries")
    service_date = models.DateField()
    queue_number = models.PositiveIntegerField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.WAITING)
    checked_in_at = models.DateTimeField(auto_now_add=True)
    called_at = models.DateTimeField(null=True, blank=True)
    service_started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    no_show_at = models.DateTimeField(null=True, blank=True)
    note = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "queue_entries"
        ordering = ["service_date", "queue_number"]
        constraints = [
            models.UniqueConstraint(fields=["staff", "service_date", "queue_number"], name="unique_queue_number_per_staff_date")
        ]

    def __str__(self):
        return f"Q{self.queue_number} {self.staff_id} {self.service_date} {self.status}"
