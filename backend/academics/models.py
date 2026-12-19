
from django.db import models


class Campus(models.Model):
    name = models.CharField(max_length=150, unique=True)
    code = models.CharField(max_length=30, unique=True)
    address = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "campuses"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Faculty(models.Model):
    campus = models.ForeignKey(
        Campus,
        on_delete=models.PROTECT,
        related_name="faculties"
    )
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=30, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "faculties"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Department(models.Model):
    faculty = models.ForeignKey(
        Faculty,
        on_delete=models.PROTECT,
        related_name="departments"
    )
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=30, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "departments"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Programme(models.Model):
    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="programmes"
    )
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, unique=True)
    description = models.TextField(blank=True)
    duration_years = models.PositiveSmallIntegerField()
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "programmes"
        ordering = ["name"]

    def __str__(self):
        return self.name


class AcademicPeriod(models.Model):

    class PeriodType(models.TextChoices):
        SEMESTER = "SEMESTER", "Semester"
        TRIMESTER = "TRIMESTER", "Trimester"
        QUARTER = "QUARTER", "Quarter"
        ANNUAL = "ANNUAL", "Annual"

    name = models.CharField(max_length=100)
    academic_year = models.CharField(max_length=20)
    period_type = models.CharField(
        max_length=20,
        choices=PeriodType.choices,
        default=PeriodType.SEMESTER
    )
    start_date = models.DateField()
    end_date = models.DateField()
    is_current = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "academic_periods"
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["name", "academic_year"],
                name="unique_academic_period"
            )
        ]

    def clean(self):
        from django.core.exceptions import ValidationError
        if self.end_date < self.start_date:
            raise ValidationError("end_date cannot be before start_date.")

    def __str__(self):
        return f"{self.name} - {self.academic_year}"


class Course(models.Model):

    department = models.ForeignKey(
        Department,
        on_delete=models.PROTECT,
        related_name="courses"
    )

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, unique=True)
    description = models.TextField(blank=True)
    credit_units = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "courses"
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} - {self.name}"


class ClassGroup(models.Model):

    programme = models.ForeignKey(
        Programme,
        on_delete=models.PROTECT,
        related_name="class_groups"
    )

    academic_period = models.ForeignKey(
        AcademicPeriod,
        on_delete=models.PROTECT,
        related_name="class_groups"
    )

    name = models.CharField(max_length=100)
    year_of_study = models.PositiveSmallIntegerField()
    group_code = models.CharField(max_length=50, unique=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "class_groups"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["programme", "academic_period", "name"],
                name="unique_class_group_per_programme_period"
            )
        ]

    def __str__(self):
        return self.group_code


class StudentCourseEnrolment(models.Model):

    student = models.ForeignKey(
        "accounts.User",
        on_delete=models.PROTECT,
        related_name="course_enrolments"
    )

    course = models.ForeignKey(
        Course,
        on_delete=models.PROTECT,
        related_name="student_enrolments"
    )

    academic_period = models.ForeignKey(
        AcademicPeriod,
        on_delete=models.PROTECT,
        related_name="student_enrolments"
    )

    class_group = models.ForeignKey(
        ClassGroup,
        on_delete=models.PROTECT,
        related_name="student_enrolments"
    )

    enrolled_at = models.DateTimeField(auto_now_add=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "student_course_enrolments"
        constraints = [
            models.UniqueConstraint(
                fields=["student", "course", "academic_period"],
                name="unique_student_course_enrolment"
            )
        ]
        ordering = ["student"]

    def __str__(self):
        return f"{self.student.username} - {self.course.code}"


class LecturerCourseAssignment(models.Model):

    lecturer = models.ForeignKey(
        "accounts.User",
        on_delete=models.PROTECT,
        related_name="lecturer_course_assignments"
    )

    course = models.ForeignKey(
        Course,
        on_delete=models.PROTECT,
        related_name="lecturer_assignments"
    )

    academic_period = models.ForeignKey(
        AcademicPeriod,
        on_delete=models.PROTECT,
        related_name="lecturer_assignments"
    )

    class_group = models.ForeignKey(
        ClassGroup,
        on_delete=models.PROTECT,
        related_name="lecturer_assignments"
    )

    assigned_at = models.DateTimeField(auto_now_add=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "lecturer_course_assignments"
        constraints = [
            models.UniqueConstraint(
                fields=[
                    "lecturer",
                    "course",
                    "academic_period",
                    "class_group"
                ],
                name="unique_lecturer_course_assignment"
            )
        ]
        ordering = ["course"]

    def __str__(self):
        return (
            f"{self.lecturer.username} - "
            f"{self.course.code} - "
            f"{self.class_group.group_code}"
        )
