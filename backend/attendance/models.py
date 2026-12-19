from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


class Classroom(models.Model):
    """Physical classroom/venue with configurable geofence for attendance check-in."""

    name = models.CharField(max_length=150)
    code = models.CharField(max_length=50, unique=True)
    campus = models.ForeignKey(
        "academics.Campus", on_delete=models.PROTECT, null=True, blank=True, related_name="classrooms"
    )
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    geofence_width_m = models.PositiveIntegerField(default=50)
    geofence_length_m = models.PositiveIntegerField(default=50)
    max_gps_accuracy_m = models.PositiveIntegerField(default=50)
    geofence_enabled = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="created_classrooms"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="updated_classrooms"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "attendance_classrooms"
        ordering = ["name"]

    def clean(self):
        if self.latitude is not None and not (-90 <= float(self.latitude) <= 90):
            raise ValidationError("latitude must be between -90 and 90.")
        if self.longitude is not None and not (-180 <= float(self.longitude) <= 180):
            raise ValidationError("longitude must be between -180 and 180.")
        if bool(self.latitude is None) ^ bool(self.longitude is None):
            raise ValidationError("latitude and longitude must both be provided.")
        if self.geofence_width_m <= 0 or self.geofence_length_m <= 0:
            raise ValidationError("Geofence dimensions must be positive.")
        if self.max_gps_accuracy_m <= 0:
            raise ValidationError("max_gps_accuracy_m must be positive.")

    @property
    def has_coordinates(self):
        return self.latitude is not None and self.longitude is not None

    def __str__(self):
        return f"{self.code} - {self.name}"


class AttendanceSession(models.Model):
    class SessionType(models.TextChoices):
        LECTURE = "LECTURE", "Lecture"
        TUTORIAL = "TUTORIAL", "Tutorial"
        PRACTICAL = "PRACTICAL", "Practical"
        SEMINAR = "SEMINAR", "Seminar"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        OPEN = "OPEN", "Open"
        COMPLETED = "COMPLETED", "Completed"
        LOCKED = "LOCKED", "Locked"
        CANCELLED = "CANCELLED", "Cancelled"

    course = models.ForeignKey("academics.Course", on_delete=models.PROTECT, related_name="attendance_sessions")
    academic_period = models.ForeignKey("academics.AcademicPeriod", on_delete=models.PROTECT, related_name="attendance_sessions")
    class_group = models.ForeignKey("academics.ClassGroup", on_delete=models.PROTECT, related_name="attendance_sessions")
    lecturer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="attendance_sessions")
    timetable_entry = models.ForeignKey("timetable.TimetableEntry", on_delete=models.PROTECT, null=True, blank=True, related_name="attendance_sessions")
    classroom = models.ForeignKey(Classroom, on_delete=models.PROTECT, null=True, blank=True, related_name="attendance_sessions")
    session_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    check_in_opens_at = models.DateTimeField(null=True, blank=True)
    check_in_closes_at = models.DateTimeField(null=True, blank=True)
    geofence_required = models.BooleanField(default=False)
    session_type = models.CharField(max_length=20, choices=SessionType.choices, default=SessionType.LECTURE)
    topic_or_description = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_attendance_sessions")
    completed_at = models.DateTimeField(null=True, blank=True)
    locked_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    cancelled_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "attendance_sessions"
        ordering = ["-session_date", "-start_time"]
        indexes = [
            models.Index(fields=["course", "academic_period", "class_group"]),
            models.Index(fields=["lecturer", "session_date"]),
            models.Index(fields=["status", "session_date"]),
        ]

    def clean(self):
        if self.end_time and self.start_time and self.end_time <= self.start_time:
            raise ValidationError("end_time must be after start_time.")
        if self.class_group_id and self.academic_period_id and self.class_group.academic_period_id != self.academic_period_id:
            raise ValidationError("class_group does not belong to academic_period.")
        if self.class_group_id and self.course_id and self.class_group.programme.department_id != self.course.department_id:
            raise ValidationError("course department does not match class group programme department.")
        if self.timetable_entry_id:
            te = self.timetable_entry
            if te.course_id != self.course_id or te.academic_period_id != self.academic_period_id or te.class_group_id != self.class_group_id:
                raise ValidationError("timetable_entry does not match session course/period/class_group.")
            if te.lecturer_id != self.lecturer_id:
                raise ValidationError("timetable_entry lecturer does not match session lecturer.")
            if self.session_date and te.day_of_week != self.session_date.weekday():
                raise ValidationError("session_date does not match timetable_entry day_of_week.")
        if self.check_in_opens_at and self.check_in_closes_at and self.check_in_closes_at <= self.check_in_opens_at:
            raise ValidationError("check_in_closes_at must be after check_in_opens_at.")

    def __str__(self):
        return f"{self.course_id} {self.class_group_id} {self.session_date}"


class AttendanceRecord(models.Model):
    class Status(models.TextChoices):
        PRESENT = "PRESENT", "Present"
        ABSENT = "ABSENT", "Absent"
        LATE = "LATE", "Late"
        EXCUSED = "EXCUSED", "Excused"

    class Source(models.TextChoices):
        MANUAL = "MANUAL", "Manual"
        GPS_SELF_CHECK_IN = "GPS_SELF_CHECK_IN", "GPS self check-in"
        ADMIN_CORRECTION = "ADMIN_CORRECTION", "Admin correction"

    attendance_session = models.ForeignKey(AttendanceSession, on_delete=models.CASCADE, related_name="records")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="attendance_records")
    status = models.CharField(max_length=20, choices=Status.choices)
    check_in_time = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="marked_attendance_records")
    marked_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    source = models.CharField(max_length=30, choices=Source.choices, default=Source.MANUAL)
    check_in_latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    check_in_longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    gps_accuracy_m = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    distance_from_center_m = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    is_within_geofence = models.BooleanField(null=True, blank=True)

    class Meta:
        db_table = "attendance_records"
        ordering = ["student_id"]
        constraints = [
            models.UniqueConstraint(fields=["attendance_session", "student"], name="unique_attendance_record_per_session_student")
        ]
        indexes = [models.Index(fields=["attendance_session", "status"])]

    def __str__(self):
        return f"{self.attendance_session_id}-{self.student_id}-{self.status}"


class AttendanceHistory(models.Model):
    attendance_record = models.ForeignKey(AttendanceRecord, on_delete=models.CASCADE, related_name="history")
    previous_status = models.CharField(max_length=20, blank=True)
    new_status = models.CharField(max_length=20, blank=True)
    changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="attendance_history_changes")
    reason = models.TextField(blank=True)
    changed_at = models.DateTimeField(auto_now_add=True)
    action = models.CharField(max_length=50)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "attendance_history"
        ordering = ["changed_at"]

    def __str__(self):
        return f"{self.attendance_record_id} {self.action}"


class AttendanceCheckInAttempt(models.Model):
    class Result(models.TextChoices):
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"

    attendance_session = models.ForeignKey(AttendanceSession, on_delete=models.CASCADE, related_name="check_in_attempts")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="attendance_check_in_attempts")
    attempted_at = models.DateTimeField(auto_now_add=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    gps_accuracy_m = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True)
    distance_from_center_m = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    is_within_geofence = models.BooleanField(null=True, blank=True)
    result = models.CharField(max_length=20, choices=Result.choices)
    failure_reason = models.CharField(max_length=100, blank=True)
    failure_detail = models.TextField(blank=True)
    client_metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "attendance_check_in_attempts"
        ordering = ["-attempted_at"]
        indexes = [
            models.Index(fields=["attendance_session", "student", "attempted_at"]),
            models.Index(fields=["result", "attempted_at"]),
        ]

    def __str__(self):
        return f"{self.attendance_session_id}-{self.student_id}-{self.result}"
