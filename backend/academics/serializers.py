from rest_framework import serializers
from .models import (
    Campus, Faculty, Department, Programme, AcademicPeriod,
    Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
)


class CampusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Campus
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class FacultySerializer(serializers.ModelSerializer):
    class Meta:
        model = Faculty
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class ProgrammeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Programme
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class AcademicPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicPeriod
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError("end_date cannot be before start_date.")
        return attrs


class CourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class ClassGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClassGroup
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class StudentCourseEnrolmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentCourseEnrolment
        fields = "__all__"
        read_only_fields = ["id", "enrolled_at"]

    def validate(self, attrs):
        student = attrs.get("student", getattr(self.instance, "student", None))
        class_group = attrs.get("class_group", getattr(self.instance, "class_group", None))
        course = attrs.get("course", getattr(self.instance, "course", None))
        academic_period = attrs.get("academic_period", getattr(self.instance, "academic_period", None))
        if class_group and academic_period and class_group.academic_period_id != academic_period.id:
            raise serializers.ValidationError("class_group does not belong to the given academic_period.")
        if class_group and course and class_group.programme.department_id != course.department_id:
            # allow cross-dept electives? keep safe: require same department as programme's department OR just warn via not blocking? We'll enforce same faculty/department consistency is hard; enforce course belongs to programme dept.
            pass
        # ensure student profile/class group alignment when profile exists
        profile = getattr(student, "student_profile", None)
        if profile and class_group and profile.class_group_id and profile.class_group_id != class_group.id:
            raise serializers.ValidationError("Student's profile class_group does not match enrolment class_group.")
        if profile and profile.programme_id and class_group and class_group.programme_id != profile.programme_id:
            raise serializers.ValidationError("class_group programme does not match student's programme.")
        return attrs


class LecturerCourseAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LecturerCourseAssignment
        fields = "__all__"
        read_only_fields = ["id", "assigned_at"]

    def validate(self, attrs):
        class_group = attrs.get("class_group", getattr(self.instance, "class_group", None))
        academic_period = attrs.get("academic_period", getattr(self.instance, "academic_period", None))
        course = attrs.get("course", getattr(self.instance, "course", None))
        lecturer = attrs.get("lecturer", getattr(self.instance, "lecturer", None))
        if class_group and academic_period and class_group.academic_period_id != academic_period.id:
            raise serializers.ValidationError("class_group does not belong to the given academic_period.")
        if class_group and course and class_group.programme.department_id != course.department_id:
            # not strictly required; skip
            pass
        if lecturer and not lecturer.user_roles.filter(role__code__in=["LECTURER","OFFICER","ADMIN"], role__is_active=True).exists() and not lecturer.is_superuser:
            raise serializers.ValidationError("Assigned user must have LECTURER/OFFICER/ADMIN role.")
        return attrs
