from rest_framework import serializers
from django.db import transaction
from accounts.permissions import has_role
from .models import TimetableEntry, TimetableHistory, TimetableImportBatch
from .services import validate_entry, record_history, can_manage_timetable, is_admin_or_officer


class TimetableHistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", read_only=True)
    class Meta:
        model = TimetableHistory
        fields = ["id","action","previous_status","new_status","snapshot","note","actor","actor_name","created_at"]


class TimetableEntrySerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    class_group_code = serializers.CharField(source="class_group.group_code", read_only=True)
    lecturer_name = serializers.CharField(source="lecturer.username", read_only=True)
    history = TimetableHistorySerializer(many=True, read_only=True)

    class Meta:
        model = TimetableEntry
        fields = [
            "id","course","course_code","course_name","academic_period","class_group","class_group_code","lecturer","lecturer_name",
            "day_of_week","start_time","end_time","venue","session_type","status","is_published","source","notes",
            "created_by","created_at","updated_at","history"
        ]
        read_only_fields = ["id","is_published","created_by","created_at","updated_at"]

    def validate(self, attrs):
        # build temp instance for validation
        instance = TimetableEntry(**{**({f.name:getattr(self.instance,f.name) for f in TimetableEntry._meta.fields if f.name not in ['id']} if self.instance else {}), **attrs})
        if self.instance:
            for k,v in attrs.items():
                setattr(instance, k, v)
            instance.pk = self.instance.pk
        validate_entry(instance, instance_id=self.instance.pk if self.instance else None)
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        user = request.user
        if not can_manage_timetable(user):
            raise serializers.ValidationError("Not allowed.")
        if has_role(user, {"LECTURER"}) and not is_admin_or_officer(user):
            # lecturer can only create for self
            if validated_data.get("lecturer") != user:
                raise serializers.ValidationError("Lecturers can only create their own timetable entries.")
        validated_data["created_by"] = user
        with transaction.atomic():
            entry = TimetableEntry.objects.create(**validated_data)
            record_history(entry, user, "CREATED", "", entry.status, "Timetable entry created.")
        return entry

    def update(self, instance, validated_data):
        request = self.context["request"]
        user = request.user
        if not can_manage_timetable(user):
            raise serializers.ValidationError("Not allowed.")
        if has_role(user, {"LECTURER"}) and not is_admin_or_officer(user) and instance.lecturer_id != user.id:
            raise serializers.ValidationError("Lecturers can only modify their own timetable entries.")
        old_status = instance.status
        with transaction.atomic():
            for k,v in validated_data.items():
                setattr(instance, k, v)
            instance.save()
            record_history(instance, user, "UPDATED", old_status, instance.status, "Timetable entry updated.")
        return instance


class TimetableImportBatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimetableImportBatch
        fields = "__all__"
        read_only_fields = ["id","uploaded_by","status","total_rows","valid_rows","error_rows","created_rows","duplicate_rows","created_at"]
