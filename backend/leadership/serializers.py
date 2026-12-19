from rest_framework import serializers
from django.db import transaction
from accounts.models import User
from accounts.permissions import has_role
from .models import LeadershipPosition, LeadershipAssignment, ClassRepresentativeAssignment


class LeadershipPositionSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeadershipPosition
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class LeadershipAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeadershipAssignment
        fields = "__all__"
        read_only_fields = ["id", "assigned_at"]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError("end_date cannot be before start_date.")
        return attrs


class ClassRepresentativeAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClassRepresentativeAssignment
        fields = "__all__"
        read_only_fields = ["id", "assigned_at"]

    def validate(self, attrs):
        user = attrs.get("user", getattr(self.instance, "user", None))
        class_group = attrs.get("class_group", getattr(self.instance, "class_group", None))
        academic_period = attrs.get("academic_period", getattr(self.instance, "academic_period", None))
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        is_active = attrs.get("is_active", getattr(self.instance, "is_active", True))

        if start and end and end < start:
            raise serializers.ValidationError("end_date cannot be before start_date.")
        if user and not has_role(user, {"STUDENT", "CR"}):
            # allow assigning CR role-holder or student; also allow if they will be given CR role later? require student role
            if not user.user_roles.filter(role__code__in=["STUDENT","CR"], role__is_active=True).exists() and not user.is_superuser:
                raise serializers.ValidationError("CR assignee must be a student user.")
        if class_group and academic_period and class_group.academic_period_id != academic_period.id:
            raise serializers.ValidationError("class_group does not belong to the academic_period.")
        # ensure student belongs to class group when profile exists
        profile = getattr(user, "student_profile", None)
        if profile and class_group:
            if profile.class_group_id and profile.class_group_id != class_group.id:
                raise serializers.ValidationError("Student profile class_group does not match assignment class_group.")
            if profile.programme_id and class_group.programme_id != profile.programme_id:
                raise serializers.ValidationError("Student programme does not match class group programme.")
        return attrs

    def create(self, validated_data):
        return self._save_with_lock(validated_data)

    def update(self, instance, validated_data):
        return self._save_with_lock(validated_data, instance=instance)

    def _save_with_lock(self, validated_data, instance=None):
        with transaction.atomic():
            class_group = validated_data.get("class_group", getattr(instance, "class_group", None))
            academic_period = validated_data.get("academic_period", getattr(instance, "academic_period", None))
            is_active = validated_data.get("is_active", getattr(instance, "is_active", True))
            if is_active and class_group and academic_period:
                qs = ClassRepresentativeAssignment.objects.select_for_update().filter(
                    class_group=class_group, academic_period=academic_period, is_active=True
                )
                if instance:
                    qs = qs.exclude(pk=instance.pk)
                if qs.exists():
                    raise serializers.ValidationError("An active class representative already exists for this class group and academic period.")
            if instance:
                for k,v in validated_data.items():
                    setattr(instance, k, v)
                instance.full_clean()
                instance.save()
                return instance
            obj = ClassRepresentativeAssignment(**validated_data)
            obj.full_clean()
            obj.save()
            # ensure user has CR role
            from accounts.models import Role, UserRole
            cr_role = Role.objects.filter(code="CR").first()
            if cr_role:
                UserRole.objects.get_or_create(user=obj.user, role=cr_role)
            return obj
