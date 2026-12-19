from rest_framework import serializers
from django.shortcuts import get_object_or_404
from academics.models import Course, AcademicPeriod
from .models import (
    MaterialCategory, LearningMaterial, MaterialCourse, MaterialAttachment, MaterialApprovalHistory
)
from .services import validate_attachment_file, ensure_default_categories, can_manage_library, is_admin, is_officer, is_lecturer


class MaterialCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = MaterialCategory
        fields = ["id", "name", "description", "is_active"]


class MaterialAttachmentSerializer(serializers.ModelSerializer):
    file_name = serializers.CharField(source="original_filename", read_only=True)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = MaterialAttachment
        fields = ["id", "material", "file_name", "file_format", "mime_type", "file_size", "version", "is_active", "uploaded_at", "download_url"]
        read_only_fields = ["id", "material", "file_format", "mime_type", "file_size", "version", "uploaded_at", "download_url"]

    def get_download_url(self, obj):
        request = self.context.get("request")
        path = f"/api/v1/library/attachments/{obj.id}/download/"
        return request.build_absolute_uri(path) if request else path


class MaterialApprovalHistorySerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = MaterialApprovalHistory
        fields = ["id", "action", "from_status", "to_status", "reason", "actor", "actor_username", "created_at"]
        read_only_fields = fields


class LearningMaterialSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    uploaded_by_username = serializers.CharField(source="uploaded_by.username", read_only=True)
    course_ids = serializers.PrimaryKeyRelatedField(source="courses", many=True, queryset=Course.objects.all(), required=False)
    courses_detail = serializers.SerializerMethodField()
    attachments = MaterialAttachmentSerializer(many=True, read_only=True)
    approval_history = MaterialApprovalHistorySerializer(many=True, read_only=True)

    class Meta:
        model = LearningMaterial
        fields = [
            "id", "title", "description", "category", "category_name", "academic_period", "academic_year",
            "uploaded_by", "uploaded_by_username", "status", "is_published", "copyright_info", "visibility_notes",
            "submitted_at", "approved_at", "approved_by", "rejected_at", "rejection_reason", "published_at",
            "course_ids", "courses_detail", "attachments", "approval_history", "created_at", "updated_at",
        ]
        read_only_fields = [
            "uploaded_by", "status", "is_published", "submitted_at", "approved_at", "approved_by",
            "rejected_at", "rejection_reason", "published_at", "created_at", "updated_at", "approval_history"
        ]

    def get_courses_detail(self, obj):
        return [{"id": c.id, "code": c.code, "name": c.name} for c in obj.courses.all()]

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not can_manage_library(user):
            raise serializers.ValidationError("Not allowed.")
        category = attrs.get("category") or getattr(self.instance, "category", None)
        if category and not category.is_active:
            raise serializers.ValidationError({"category": "Selected category is inactive."})
        # lecturers can only manage own materials after creation
        if self.instance and is_lecturer(user) and not (is_admin(user) or is_officer(user)):
            if self.instance.uploaded_by_id != user.id:
                raise serializers.ValidationError("You can only manage your own materials.")
            if self.instance.status in {LearningMaterial.Status.PENDING_APPROVAL, LearningMaterial.Status.APPROVED, LearningMaterial.Status.PUBLISHED}:
                raise serializers.ValidationError("Cannot edit material in current status; unpublish/reject workflow required.")
        return attrs

    def create(self, validated_data):
        courses = validated_data.pop("courses", [])
        request = self.context["request"]
        validated_data["uploaded_by"] = request.user
        material = LearningMaterial.objects.create(**validated_data)
        if courses:
            self._set_courses(material, courses, request.user)
        MaterialApprovalHistory.objects.create(
            material=material, actor=request.user, action="CREATED", from_status="", to_status=material.status, reason="Material created."
        )
        return material

    def update(self, instance, validated_data):
        courses = validated_data.pop("courses", None)
        request = self.context["request"]
        # prevent direct status/publication manipulation via serializer
        for f in ["status","is_published","submitted_at","approved_at","approved_by","rejected_at","rejection_reason","published_at","uploaded_by"]:
            validated_data.pop(f, None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if courses is not None:
            self._set_courses(instance, courses, request.user)
        MaterialApprovalHistory.objects.create(
            material=instance, actor=request.user, action="UPDATED", from_status=instance.status, to_status=instance.status, reason="Material updated."
        )
        return instance

    def _set_courses(self, material, courses, user):
        # lecturers can only link courses they are assigned to (unless admin/officer)
        if is_lecturer(user) and not (is_admin(user) or is_officer(user)):
            from .services import lecturer_course_ids
            allowed = lecturer_course_ids(user)
            bad = [c.code for c in courses if c.id not in allowed]
            if bad:
                raise serializers.ValidationError({"course_ids": f"You are not assigned to course(s): {', '.join(bad)}"})
        MaterialCourse.objects.filter(material=material).exclude(course__in=courses).delete()
        for c in courses:
            MaterialCourse.objects.get_or_create(material=material, course=c)


class MaterialUploadSerializer(serializers.Serializer):
    file = serializers.FileField()

    def validate_file(self, f):
        validate_attachment_file(f)
        return f
