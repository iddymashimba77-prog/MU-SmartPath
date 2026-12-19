
from django.conf import settings
from django.db import models


class LeadershipPosition(models.Model):

    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "leadership_positions"
        ordering = ["name"]

    def __str__(self):
        return self.name


class LeadershipAssignment(models.Model):

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="leadership_assignments"
    )

    position = models.ForeignKey(
        LeadershipPosition,
        on_delete=models.PROTECT,
        related_name="assignments"
    )

    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)

    is_active = models.BooleanField(default=True)

    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "leadership_assignments"
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "position", "start_date"],
                name="unique_leadership_assignment"
            )
        ]

    def clean(self):
        from django.core.exceptions import ValidationError
        if self.end_date and self.end_date < self.start_date:
            raise ValidationError("end_date cannot be before start_date.")

    def __str__(self):
        return f"{self.user.username} - {self.position.name}"


class ClassRepresentativeAssignment(models.Model):

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="class_representative_assignments"
    )

    class_group = models.ForeignKey(
        "academics.ClassGroup",
        on_delete=models.PROTECT,
        related_name="representative_assignments"
    )

    academic_period = models.ForeignKey(
        "academics.AcademicPeriod",
        on_delete=models.PROTECT,
        related_name="representative_assignments"
    )

    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)

    is_active = models.BooleanField(default=True)

    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "class_representative_assignments"
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["class_group", "academic_period", "user"],
                name="unique_cr_assignment_per_group_period_user"
            ),
        ]

    def clean(self):
        from django.core.exceptions import ValidationError
        if self.end_date and self.end_date < self.start_date:
            raise ValidationError("end_date cannot be before start_date.")
        if self.is_active and self.class_group_id and self.academic_period_id:
            qs = ClassRepresentativeAssignment.objects.filter(
                class_group_id=self.class_group_id,
                academic_period_id=self.academic_period_id,
                is_active=True,
            )
            if self.pk:
                qs = qs.exclude(pk=self.pk)
            if qs.exists():
                raise ValidationError("An active class representative already exists for this class group and academic period.")

    def __str__(self):
        return (
            f"{self.user.username} - "
            f"{self.class_group.group_code}"
        )
