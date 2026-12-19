from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers
from .models import Role, UserRole, StudentProfile, StaffProfile

User = get_user_model()


class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = ["id", "code", "name", "description", "is_active"]


class StudentProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentProfile
        fields = ["id", "registration_number", "programme", "class_group", "status", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class StaffProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffProfile
        fields = ["id", "staff_number", "department", "status", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class UserRoleSerializer(serializers.ModelSerializer):
    role = RoleSerializer(read_only=True)
    role_id = serializers.PrimaryKeyRelatedField(queryset=Role.objects.filter(is_active=True), source="role", write_only=True)

    class Meta:
        model = UserRole
        fields = ["id", "role", "role_id", "assigned_at"]
        read_only_fields = ["id", "assigned_at"]


class UserSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()
    student_profile = StudentProfileSerializer(read_only=True)
    staff_profile = StaffProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "is_active", "roles", "student_profile", "staff_profile"]
        read_only_fields = ["id", "is_active"]

    def get_roles(self, obj):
        return list(obj.user_roles.filter(role__is_active=True).values_list("role__code", flat=True))


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    roles = serializers.ListField(child=serializers.CharField(), write_only=True, required=False)
    student_profile = StudentProfileSerializer(required=False)
    staff_profile = StaffProfileSerializer(required=False)

    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "password", "is_active", "roles", "student_profile", "staff_profile"]
        read_only_fields = ["id"]

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate(self, attrs):
        roles = [r.upper() for r in attrs.get("roles", [])]
        if "STUDENT" in roles and not self.initial_data.get("student_profile"):
            raise serializers.ValidationError({"student_profile": "Student profile is required for STUDENT role."})
        if any(r in roles for r in ("LECTURER","OFFICER","ADMIN")) and not self.initial_data.get("staff_profile"):
            # allow admin without staff profile? require staff profile only when provided or for lecturer/officer
            pass
        if "LECTURER" in [r.upper() for r in attrs.get("roles", [])] and not self.initial_data.get("staff_profile"):
            raise serializers.ValidationError({"staff_profile": "Staff profile is required for LECTURER role."})
        if "OFFICER" in [r.upper() for r in attrs.get("roles", [])] and not self.initial_data.get("staff_profile"):
            raise serializers.ValidationError({"staff_profile": "Staff profile is required for OFFICER role."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        roles = validated_data.pop("roles", [])
        student_data = validated_data.pop("student_profile", None)
        staff_data = validated_data.pop("staff_profile", None)
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        for code in roles:
            role = Role.objects.get(code=code.upper(), is_active=True)
            UserRole.objects.get_or_create(user=user, role=role)
        if student_data:
            StudentProfile.objects.create(user=user, **student_data)
        if staff_data:
            StaffProfile.objects.create(user=user, **staff_data)
        return user


class MeSerializer(UserSerializer):
    pass
