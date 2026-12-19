from datetime import datetime, timedelta
from django.utils import timezone
from django.db import transaction
from rest_framework import serializers
from accounts.permissions import has_role
from .models import StaffAvailability, AvailabilityException, AppointmentSlot, Appointment, AppointmentHistory, QueueEntry
from .services import (
    get_active_cr_for_student, record_appointment_history, transition_appointment,
    book_slot_for_appointment, release_slot, is_admin, is_staff_user, generate_slots_for_availability
)


class StaffAvailabilitySerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source="staff.username", read_only=True)

    class Meta:
        model = StaffAvailability
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        staff = attrs.get("staff", getattr(self.instance, "staff", None))
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        duration = attrs.get("slot_duration_minutes", getattr(self.instance, "slot_duration_minutes", None))
        date = attrs.get("date", getattr(self.instance, "date", None))
        day = attrs.get("day_of_week", getattr(self.instance, "day_of_week", None))
        if start and end and end <= start:
            raise serializers.ValidationError("end_time must be after start_time.")
        if duration and duration <= 0:
            raise serializers.ValidationError("slot_duration_minutes must be positive.")
        if not date and day is None:
            raise serializers.ValidationError("Either date or day_of_week is required.")
        if date and day is not None and date.weekday() != int(day):
            raise serializers.ValidationError("day_of_week does not match date.")
        # overlap check
        if staff and start and end:
            qs = StaffAvailability.objects.filter(staff=staff, is_active=True)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if date:
                qs = qs.filter(date=date)
            else:
                qs = qs.filter(day_of_week=day, date__isnull=True)
            for other in qs:
                if start < other.end_time and end > other.start_time:
                    raise serializers.ValidationError("Overlapping availability exists.")
        return attrs


class AvailabilityExceptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AvailabilityException
        fields = "__all__"
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        is_full_day = attrs.get("is_full_day", getattr(self.instance, "is_full_day", False))
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if not is_full_day:
            if not start or not end:
                raise serializers.ValidationError("start_time and end_time required for partial exception.")
            if end <= start:
                raise serializers.ValidationError("end_time must be after start_time.")
        return attrs


class AppointmentSlotSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source="staff.username", read_only=True)

    class Meta:
        model = AppointmentSlot
        fields = "__all__"
        read_only_fields = ["id", "booked_count", "created_at", "updated_at", "staff", "availability"]


class AppointmentHistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", read_only=True)
    class Meta:
        model = AppointmentHistory
        fields = ["id", "action", "previous_status", "new_status", "note", "actor", "actor_name", "created_at"]


class AppointmentSerializer(serializers.ModelSerializer):
    history = AppointmentHistorySerializer(many=True, read_only=True)
    student_name = serializers.CharField(source="student.username", read_only=True)
    staff_name = serializers.CharField(source="staff.username", read_only=True)

    class Meta:
        model = Appointment
        fields = [
            "id", "student", "student_name", "staff", "staff_name", "routed_through_cr", "class_group", "academic_period",
            "slot", "booking_mode", "appointment_date", "start_time", "end_time", "purpose", "location", "meeting_method",
            "status", "requested_at", "confirmed_at", "cancelled_at", "cancelled_by", "cancel_reason", "completed_at", "updated_at", "history"
        ]
        read_only_fields = ["id", "student", "routed_through_cr", "status", "requested_at", "confirmed_at", "cancelled_at", "cancelled_by", "completed_at", "updated_at"]

    def validate(self, attrs):
        # prevent direct status manipulation
        if self.instance and "status" in self.initial_data:
            raise serializers.ValidationError("Status cannot be changed directly.")
        slot = attrs.get("slot")
        booking_mode = attrs.get("booking_mode", getattr(self.instance, "booking_mode", None))
        appt_date = attrs.get("appointment_date", getattr(self.instance, "appointment_date", None))
        start = attrs.get("start_time", getattr(self.instance, "start_time", None))
        end = attrs.get("end_time", getattr(self.instance, "end_time", None))
        if start and end and end <= start:
            raise serializers.ValidationError("end_time must be after start_time.")
        if slot:
            if appt_date and slot.date != appt_date:
                raise serializers.ValidationError("Slot date does not match appointment_date.")
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        user = request.user
        if not has_role(user, {"STUDENT"}):
            raise serializers.ValidationError("Only students can submit appointment requests.")
        staff = validated_data["staff"]
        if not (has_role(staff, {"LECTURER","OFFICER","ADMIN"}) or staff.is_superuser):
            raise serializers.ValidationError("Selected staff must be a lecturer/officer.")
        cr, class_group, academic_period = get_active_cr_for_student(user, validated_data.get("class_group"), validated_data.get("academic_period"))
        if not cr:
            raise serializers.ValidationError("No active class representative found for your class group/academic period.")
        # ensure student belongs to class group
        profile = getattr(user, "student_profile", None)
        cg = validated_data.get("class_group") or class_group
        if profile and profile.class_group_id and cg and profile.class_group_id != cg.id:
            raise serializers.ValidationError("You can only request appointments for your assigned class group.")
        validated_data["student"] = user
        validated_data["routed_through_cr"] = cr.user
        validated_data["class_group"] = cg
        validated_data["academic_period"] = validated_data.get("academic_period") or academic_period
        validated_data["status"] = Appointment.Status.REQUESTED
        # slot selection is not allowed at initial student request submission in CR-mediated flow
        validated_data.pop("slot", None)
        validated_data.pop("appointment_date", None)
        validated_data.pop("start_time", None)
        validated_data.pop("end_time", None)
        with transaction.atomic():
            appt = Appointment.objects.create(**validated_data)
            record_appointment_history(appt, user, "REQUESTED", "", Appointment.Status.REQUESTED, "Appointment request submitted to CR.")
        return appt


class AppointmentActionSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True)


class ApproveAppointmentSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True)
    booking_mode = serializers.ChoiceField(choices=Appointment.BookingMode.choices, required=False)


class AssignSlotSerializer(serializers.Serializer):
    slot_id = serializers.IntegerField()
    note = serializers.CharField(required=False, allow_blank=True)


class RescheduleSerializer(serializers.Serializer):
    slot_id = serializers.IntegerField()
    note = serializers.CharField(required=False, allow_blank=True)


class QueueEntrySerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="appointment.student.username", read_only=True)
    staff_name = serializers.CharField(source="staff.username", read_only=True)

    class Meta:
        model = QueueEntry
        fields = "__all__"
        read_only_fields = ["id", "queue_number", "status", "checked_in_at", "called_at", "service_started_at", "completed_at", "no_show_at", "updated_at"]
