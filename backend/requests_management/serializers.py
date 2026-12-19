from django.utils import timezone
from django.db import transaction
from rest_framework import serializers
from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment
from leadership.models import ClassRepresentativeAssignment
from .models import Request, RequestCategory, RequestAssignment, RequestHistory, RequestAttachment, RequestResponse


class RequestCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RequestCategory
        fields = "__all__"
        read_only_fields = ["id", "created_at", "updated_at"]


class RequestAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = RequestAttachment
        fields = ["id", "request", "uploaded_by", "file", "original_filename", "uploaded_at"]
        read_only_fields = ["id", "uploaded_by", "original_filename", "uploaded_at"]


class RequestHistorySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = RequestHistory
        fields = ["id", "actor", "actor_name", "previous_status", "new_status", "action", "note", "created_at"]
        read_only_fields = fields


class RequestResponseSerializer(serializers.ModelSerializer):
    responder_name = serializers.CharField(source="responder.username", read_only=True)

    class Meta:
        model = RequestResponse
        fields = ["id", "request", "responder", "responder_name", "response_text", "is_visible_to_student", "returned_to_student_by", "created_at", "returned_at"]
        read_only_fields = ["id", "request", "responder", "responder_name", "is_visible_to_student", "returned_to_student_by", "created_at", "returned_at"]


class RequestSerializer(serializers.ModelSerializer):
    attachments = RequestAttachmentSerializer(many=True, read_only=True)
    history = RequestHistorySerializer(many=True, read_only=True)
    responses = serializers.SerializerMethodField()

    class Meta:
        model = Request
        fields = [
            "id", "student", "submitted_through_cr", "responsible_officer", "category", "class_group", "academic_period",
            "subject", "description", "original_subject", "original_description", "priority", "status",
            "submitted_at", "updated_at", "resolved_at", "attachments", "history", "responses"
        ]
        read_only_fields = [
            "id", "student", "submitted_through_cr", "responsible_officer", "original_subject", "original_description",
            "status", "submitted_at", "updated_at", "resolved_at"
        ]

    def get_responses(self, obj):
        user = self.context["request"].user
        qs = obj.responses.all().order_by("created_at")
        if has_role(user, {"ADMIN"}):
            return RequestResponseSerializer(qs, many=True).data
        # responsible officer/lecturer can see responses for requests assigned to them
        if has_role(user, {"LECTURER", "OFFICER"}) and obj.responsible_officer_id == user.id:
            return RequestResponseSerializer(qs, many=True).data
        # CR can see responses for requests in their CR scope
        if has_role(user, {"CR"}) and obj.submitted_through_cr_id == user.id:
            return RequestResponseSerializer(qs, many=True).data
        # student can see only responses returned via CR
        if has_role(user, {"STUDENT"}) and obj.student_id == user.id:
            qs = qs.filter(is_visible_to_student=True)
            return RequestResponseSerializer(qs, many=True).data
        return []

    def validate(self, attrs):
        # disallow changing subject/description after create via this serializer (original protected in model)
        if self.instance:
            if "subject" in attrs and attrs["subject"] != self.instance.subject:
                raise serializers.ValidationError("Subject cannot be changed after submission.")
            if "description" in attrs and attrs["description"] != self.instance.description:
                raise serializers.ValidationError("Description cannot be changed after submission.")
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        user = request.user
        if not has_role(user, {"STUDENT"}):
            raise serializers.ValidationError("Only students can submit requests.")
        class_group = validated_data["class_group"]
        academic_period = validated_data["academic_period"]
        # verify student belongs to class group / enrolled
        profile = getattr(user, "student_profile", None)
        if not profile or not profile.class_group_id:
            # fallback to enrolment
            enrolled = StudentCourseEnrolment.objects.filter(student=user, class_group=class_group, academic_period=academic_period, is_active=True).exists()
            if not enrolled:
                raise serializers.ValidationError("Student is not assigned/enrolled to the selected class group and academic period.")
        else:
            if profile.class_group_id != class_group.id:
                raise serializers.ValidationError("You can only submit requests for your assigned class group.")
        # find active CR
        cr_assignment = ClassRepresentativeAssignment.objects.filter(class_group=class_group, academic_period=academic_period, is_active=True).select_related("user").first()
        if not cr_assignment:
            raise serializers.ValidationError("No active class representative assigned for this class group and academic period.")
        with transaction.atomic():
            obj = Request.objects.create(
                student=user,
                submitted_through_cr=cr_assignment.user,
                status=Request.Status.SUBMITTED_TO_CR,
                **validated_data
            )
            RequestHistory.objects.create(
                request=obj, actor=user, previous_status="", new_status=Request.Status.SUBMITTED_TO_CR,
                action="SUBMITTED_TO_CR", note="Request submitted by student to class representative."
            )
            RequestAssignment.objects.create(
                request=obj, assigned_by=user, assigned_to=cr_assignment.user,
                assignee_role=RequestAssignment.Role.CR, assignment_note="Auto-routed to active class representative."
            )
            try:
                from notifications.services import safe_notify
                from notifications.models import Notification
                def send():
                    safe_notify(
                        recipient_ids=[user.id, cr_assignment.user_id],
                        title="Request submitted to CR",
                        message=f"Request #{obj.id} was submitted and routed to class representative.",
                        category=Notification.Category.REQUEST,
                        notification_type="REQUEST_SUBMITTED",
                        related_object_type="request",
                        related_object_id=obj.id,
                        event_key_prefix=f"request:{obj.id}:SUBMITTED_TO_CR",
                    )
                transaction.on_commit(send)
            except Exception:
                pass
            return obj


class ForwardRequestSerializer(serializers.Serializer):
    responsible_officer_id = serializers.IntegerField()
    note = serializers.CharField(required=False, allow_blank=True)


class RespondRequestSerializer(serializers.Serializer):
    response_text = serializers.CharField()


class ReturnToStudentSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True)
