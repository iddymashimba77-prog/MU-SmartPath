from rest_framework import serializers
from django.utils import timezone
from accounts.models import User
from academics.models import Course, AcademicPeriod, ClassGroup, StudentCourseEnrolment
from timetable.models import TimetableEntry
from .models import AttendanceSession, AttendanceRecord, AttendanceHistory, Classroom, AttendanceCheckInAttempt
from .services import validate_session, ensure_lecturer_assignment, is_admin, is_officer, is_lecturer


class ClassroomSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)
    updated_by_username = serializers.CharField(source="updated_by.username", read_only=True)

    class Meta:
        model = Classroom
        fields = [
            "id", "name", "code", "campus", "latitude", "longitude", "geofence_width_m", "geofence_length_m",
            "max_gps_accuracy_m", "geofence_enabled", "is_active", "notes", "created_by", "created_by_username",
            "updated_by", "updated_by_username", "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at", "created_by_username", "updated_by_username"]

    def validate(self, attrs):
        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lon = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if (lat is None) ^ (lon is None):
            raise serializers.ValidationError("latitude and longitude must both be provided.")
        return attrs


class AttendanceHistorySerializer(serializers.ModelSerializer):
    changed_by_username = serializers.CharField(source="changed_by.username", read_only=True)

    class Meta:
        model = AttendanceHistory
        fields = ["id", "action", "previous_status", "new_status", "reason", "changed_by", "changed_by_username", "changed_at", "metadata"]
        read_only_fields = fields


class AttendanceRecordSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source="student.username", read_only=True)
    student_registration_number = serializers.SerializerMethodField()
    marked_by_username = serializers.CharField(source="marked_by.username", read_only=True)
    history = AttendanceHistorySerializer(many=True, read_only=True)
    session_date = serializers.DateField(source="attendance_session.session_date", read_only=True)
    course_code = serializers.CharField(source="attendance_session.course.code", read_only=True)
    course_name = serializers.CharField(source="attendance_session.course.name", read_only=True)

    class Meta:
        model = AttendanceRecord
        fields = [
            "id", "attendance_session", "session_date", "course_code", "course_name", "student", "student_username", "student_registration_number",
            "status", "check_in_time", "remarks", "marked_by", "marked_by_username", "marked_at", "updated_at",
            "source", "check_in_latitude", "check_in_longitude", "gps_accuracy_m", "distance_from_center_m", "is_within_geofence", "history"
        ]
        read_only_fields = ["marked_by", "marked_at", "updated_at", "history", "source", "check_in_latitude", "check_in_longitude", "gps_accuracy_m", "distance_from_center_m", "is_within_geofence"]

    def get_student_registration_number(self, obj):
        prof = getattr(obj.student, "student_profile", None)
        return prof.registration_number if prof else None


class AttendanceSessionSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    class_group_code = serializers.CharField(source="class_group.group_code", read_only=True)
    lecturer_username = serializers.CharField(source="lecturer.username", read_only=True)
    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    classroom_code = serializers.CharField(source="classroom.code", read_only=True)
    records_count = serializers.SerializerMethodField()

    class Meta:
        model = AttendanceSession
        fields = [
            "id", "course", "course_code", "course_name", "academic_period", "class_group", "class_group_code",
            "lecturer", "lecturer_username", "timetable_entry", "classroom", "classroom_name", "classroom_code",
            "session_date", "start_time", "end_time", "check_in_opens_at", "check_in_closes_at", "geofence_required",
            "session_type", "topic_or_description", "status", "notes", "created_by", "completed_at", "locked_at",
            "cancelled_at", "cancelled_reason", "records_count", "created_at", "updated_at"
        ]
        read_only_fields = [
            "status", "created_by", "completed_at", "locked_at", "cancelled_at", "cancelled_reason", "created_at", "updated_at", "records_count"
        ]

    def get_records_count(self, obj):
        return obj.records.count()

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        instance = getattr(self, "instance", None)
        course = attrs.get("course") or (instance.course if instance else None)
        academic_period = attrs.get("academic_period") or (instance.academic_period if instance else None)
        class_group = attrs.get("class_group") or (instance.class_group if instance else None)
        lecturer = attrs.get("lecturer") or (instance.lecturer if instance else None)
        timetable_entry = attrs.get("timetable_entry") if "timetable_entry" in attrs else (instance.timetable_entry if instance else None)

        if instance and instance.status in {AttendanceSession.Status.LOCKED, AttendanceSession.Status.CANCELLED}:
            raise serializers.ValidationError("Locked/cancelled sessions cannot be modified.")

        if not (is_admin(user) or is_officer(user)):
            if is_lecturer(user):
                if lecturer and lecturer != user:
                    raise serializers.ValidationError({"lecturer": "Lecturers can only create sessions for themselves."})
                lecturer = user
                attrs["lecturer"] = user
            else:
                raise serializers.ValidationError("Not allowed.")

        if lecturer and not (is_lecturer(lecturer) or is_admin(lecturer) or is_officer(lecturer)):
            raise serializers.ValidationError({"lecturer": "Selected user is not an authorized lecturer/staff."})

        if timetable_entry:
            if course and timetable_entry.course_id != course.id:
                raise serializers.ValidationError({"timetable_entry": "Timetable entry course mismatch."})
            if academic_period and timetable_entry.academic_period_id != academic_period.id:
                raise serializers.ValidationError({"timetable_entry": "Timetable entry academic period mismatch."})
            if class_group and timetable_entry.class_group_id != class_group.id:
                raise serializers.ValidationError({"timetable_entry": "Timetable entry class group mismatch."})
            if lecturer and timetable_entry.lecturer_id != lecturer.id and not (is_admin(user) or is_officer(user)):
                raise serializers.ValidationError({"timetable_entry": "You are not authorized to use this timetable entry."})
            if not attrs.get("start_time") and not (instance and instance.start_time):
                attrs["start_time"] = timetable_entry.start_time
            if not attrs.get("end_time") and not (instance and instance.end_time):
                attrs["end_time"] = timetable_entry.end_time
            if not attrs.get("session_type") and not (instance and instance.session_type):
                attrs["session_type"] = timetable_entry.session_type

        if lecturer and course and academic_period and class_group:
            try:
                ensure_lecturer_assignment(lecturer, course, academic_period, class_group)
            except Exception as e:
                raise serializers.ValidationError(str(e))

        temp = instance or AttendanceSession()
        for k, v in attrs.items():
            setattr(temp, k, v)
        if not instance:
            temp.created_by = user
            if not temp.lecturer_id and is_lecturer(user):
                temp.lecturer = user
        try:
            temp.clean()
        except Exception as e:
            from django.core.exceptions import ValidationError as DjangoVE
            if isinstance(e, DjangoVE):
                raise serializers.ValidationError(e.message_dict if hasattr(e, "message_dict") else e.messages)
            raise
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        validated_data["created_by"] = request.user
        if not validated_data.get("lecturer") and is_lecturer(request.user):
            validated_data["lecturer"] = request.user
        obj = AttendanceSession(**validated_data)
        validate_session(obj)
        obj.save()
        return obj

    def update(self, instance, validated_data):
        for k in ["status", "created_by", "completed_at", "locked_at", "cancelled_at", "cancelled_reason"]:
            validated_data.pop(k, None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        validate_session(instance)
        instance.save()
        return instance


class AttendanceMarkItemSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    status = serializers.ChoiceField(choices=AttendanceRecord.Status.choices)
    remarks = serializers.CharField(required=False, allow_blank=True, default="")
    check_in_time = serializers.DateTimeField(required=False, allow_null=True)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class BulkAttendanceSerializer(serializers.Serializer):
    attendance_session = serializers.IntegerField()
    correction_reason = serializers.CharField(required=False, allow_blank=True, default="")
    records = AttendanceMarkItemSerializer(many=True)

    def validate_records(self, value):
        if not value:
            raise serializers.ValidationError("At least one record is required.")
        return value


class SelfCheckInSerializer(serializers.Serializer):
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6)
    accuracy_m = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=0)
    client_metadata = serializers.DictField(required=False, default=dict)


class AttendanceCheckInAttemptSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source="student.username", read_only=True)

    class Meta:
        model = AttendanceCheckInAttempt
        fields = [
            "id", "attendance_session", "student", "student_username", "attempted_at", "latitude", "longitude",
            "gps_accuracy_m", "distance_from_center_m", "is_within_geofence", "result", "failure_reason", "failure_detail"
        ]
