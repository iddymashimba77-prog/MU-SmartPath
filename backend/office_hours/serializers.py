from rest_framework import serializers
from django.utils import timezone
from academics.models import Course, AcademicPeriod
from appointments.models import StaffAvailability, AppointmentSlot
from .models import OfficeHourSchedule, OfficeHourBooking, OfficeHourHistory
from .services import is_admin, is_officer, is_lecturer, is_student, ensure_lecturer_owns_course, validate_schedule, get_available_slots, can_manage_schedule


class OfficeHourScheduleSerializer(serializers.ModelSerializer):
    lecturer_username = serializers.CharField(source="lecturer.username", read_only=True)
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    available_slots_count = serializers.SerializerMethodField()

    class Meta:
        model = OfficeHourSchedule
        fields = [
            "id","lecturer","lecturer_username","course","course_code","course_name","academic_period","availability",
            "start_datetime","end_datetime","consultation_duration","session_mode","maximum_participants",
            "location","meeting_platform","meeting_link","consultation_instructions","description","status",
            "available_slots_count","created_at","updated_at"
        ]
        read_only_fields = ["status","created_at","updated_at","available_slots_count"]

    def get_available_slots_count(self, obj):
        try:
            return len(get_available_slots(obj))
        except Exception:
            return 0

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        # protect meeting link: only lecturer owner/admin/officer or confirmed booking participant? schedule-level hide for non-owners except maybe not necessary
        if not user or not (is_admin(user) or is_officer(user) or (is_lecturer(user) and instance.lecturer_id == user.id)):
            # students can see meeting link only if they have confirmed booking - handled in booking serializer; hide here
            data["meeting_link"] = None
        return data

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        if not (is_admin(user) or is_officer(user) or is_lecturer(user)):
            raise serializers.ValidationError("Not allowed.")
        lecturer = attrs.get("lecturer") or getattr(self.instance, "lecturer", None)
        if not (is_admin(user) or is_officer(user)):
            if lecturer and lecturer != user:
                raise serializers.ValidationError({"lecturer": "Lecturers can only create schedules for themselves."})
            attrs["lecturer"] = user
            lecturer = user
        course = attrs.get("course") or getattr(self.instance, "course", None)
        period = attrs.get("academic_period") or getattr(self.instance, "academic_period", None)
        if lecturer and course and period:
            try:
                ensure_lecturer_owns_course(lecturer, course, period)
            except Exception as e:
                raise serializers.ValidationError(str(e))
        temp = self.instance or OfficeHourSchedule()
        for k,v in attrs.items(): setattr(temp, k, v)
        if not temp.lecturer_id and is_lecturer(user): temp.lecturer = user
        try:
            validate_schedule(temp)
        except Exception as e:
            from django.core.exceptions import ValidationError as DjangoVE
            if isinstance(e, DjangoVE):
                raise serializers.ValidationError(e.message_dict if hasattr(e,'message_dict') else e.messages)
            raise serializers.ValidationError(str(e))
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        if is_lecturer(request.user) and not (is_admin(request.user) or is_officer(request.user)):
            validated_data["lecturer"] = request.user
        return super().create(validated_data)


class OfficeHourBookingSerializer(serializers.ModelSerializer):
    student_username = serializers.CharField(source="student.username", read_only=True)
    lecturer_username = serializers.CharField(source="office_hour_schedule.lecturer.username", read_only=True)
    course_code = serializers.CharField(source="office_hour_schedule.course.code", read_only=True)
    slot_detail = serializers.SerializerMethodField()
    meeting_link = serializers.SerializerMethodField()

    class Meta:
        model = OfficeHourBooking
        fields = [
            "id","office_hour_schedule","course_code","student","student_username","lecturer_username","slot","slot_detail",
            "appointment","status","student_question","lecturer_notes","cancel_reason","cancelled_by","meeting_link","created_at","updated_at"
        ]
        read_only_fields = ["student","appointment","status","cancel_reason","cancelled_by","created_at","updated_at","meeting_link","slot_detail"]

    def get_slot_detail(self, obj):
        s = obj.slot
        return {"id": s.id, "date": s.date, "start_time": s.start_time, "end_time": s.end_time}

    def get_meeting_link(self, obj):
        # actual visibility enforced in to_representation
        return None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        schedule = instance.office_hour_schedule
        is_owner_lecturer = user and (is_admin(user) or is_officer(user) or (is_lecturer(user) and schedule.lecturer_id == user.id))
        is_owner_student = user and instance.student_id == user.id
        # lecturer notes only for staff owner/admin/officer
        if not is_owner_lecturer:
            data["lecturer_notes"] = None
        # meeting link only for owner student when confirmed or lecturer/admin
        if is_owner_lecturer or (is_owner_student and instance.status == OfficeHourBooking.Status.CONFIRMED):
            data["meeting_link"] = schedule.meeting_link or None
        else:
            data["meeting_link"] = None
        return data


class OfficeHourBookRequestSerializer(serializers.Serializer):
    office_hour_schedule = serializers.IntegerField()
    slot = serializers.IntegerField()
    student_question = serializers.CharField(required=False, allow_blank=True, default="")


class OfficeHourHistorySerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)
    class Meta:
        model = OfficeHourHistory
        fields = ["id","action","previous_status","new_status","reason","actor","actor_username","created_at"]
