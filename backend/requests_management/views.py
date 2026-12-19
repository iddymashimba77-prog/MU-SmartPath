from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets, status, generics
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import has_role
from accounts.models import User
from .models import Request, RequestCategory, RequestAssignment, RequestHistory, RequestAttachment, RequestResponse
from .serializers import (
    RequestSerializer, RequestCategorySerializer, RequestAttachmentSerializer,
    RequestHistorySerializer, RequestResponseSerializer,
    ForwardRequestSerializer, RespondRequestSerializer, ReturnToStudentSerializer
)

# Allowed transitions
TRANSITIONS = {
    Request.Status.SUBMITTED_TO_CR: {Request.Status.CR_REVIEW, Request.Status.REJECTED},
    Request.Status.CR_REVIEW: {Request.Status.FORWARDED_TO_OFFICER, Request.Status.REJECTED},
    Request.Status.FORWARDED_TO_OFFICER: {Request.Status.IN_PROGRESS, Request.Status.REJECTED},
    Request.Status.IN_PROGRESS: {Request.Status.RESPONDED, Request.Status.REJECTED},
    Request.Status.RESPONDED: {Request.Status.RETURNED_TO_STUDENT, Request.Status.REJECTED},
    Request.Status.RETURNED_TO_STUDENT: {Request.Status.RESOLVED},
    # legacy
    Request.Status.SUBMITTED: {Request.Status.UNDER_REVIEW, Request.Status.REJECTED},
    Request.Status.UNDER_REVIEW: {Request.Status.FORWARDED, Request.Status.REJECTED},
    Request.Status.FORWARDED: {Request.Status.IN_PROGRESS, Request.Status.REJECTED},
}


def _transition(request_obj, actor, new_status, action, note=""):
    old = request_obj.status
    allowed = TRANSITIONS.get(old, set())
    if new_status not in allowed:
        raise ValueError(f"Invalid status transition: {old} -> {new_status}")
    request_obj.status = new_status
    if new_status == Request.Status.RESOLVED:
        request_obj.resolved_at = timezone.now()
    request_obj.save(update_fields=["status", "updated_at", "resolved_at"])
    RequestHistory.objects.create(request=request_obj, actor=actor, previous_status=old, new_status=new_status, action=action, note=note)
    _notify_request_transition(request_obj, old, new_status, note)
    return request_obj


def _notify_request_transition(request_obj, old_status, new_status, note=""):
    try:
        from notifications.services import safe_notify
        from notifications.models import Notification
    except Exception:
        return
    recipients = set()
    # student is notified on submission ack, returned-to-student, resolved/rejected; NOT on internal officer response
    if new_status in {Request.Status.SUBMITTED_TO_CR, Request.Status.RETURNED_TO_STUDENT, Request.Status.RESOLVED, Request.Status.REJECTED}:
        if request_obj.student_id:
            recipients.add(request_obj.student_id)
    # CR notified when submitted/forwarded/responded/returned
    if request_obj.submitted_through_cr_id and new_status in {
        Request.Status.SUBMITTED_TO_CR, Request.Status.FORWARDED_TO_OFFICER, Request.Status.RESPONDED,
        Request.Status.RETURNED_TO_STUDENT, Request.Status.REJECTED, Request.Status.RESOLVED
    }:
        recipients.add(request_obj.submitted_through_cr_id)
    # officer notified when forwarded
    if request_obj.responsible_officer_id and new_status in {Request.Status.FORWARDED_TO_OFFICER}:
        recipients.add(request_obj.responsible_officer_id)

    if not recipients:
        return
    title = f"Request update: {new_status}"
    msg = f"Request #{request_obj.id} changed from {old_status} to {new_status}."
    if note:
        msg += f" Note: {note}"

    def send():
        safe_notify(
            recipient_ids=list(recipients),
            title=title,
            message=msg,
            category=Notification.Category.REQUEST,
            notification_type="REQUEST_STATUS",
            related_object_type="request",
            related_object_id=request_obj.id,
            event_key_prefix=f"request:{request_obj.id}:{old_status}:{new_status}",
        )
    try:
        transaction.on_commit(send)
    except Exception:
        send()


def _is_request_cr(request_obj, user):
    return request_obj.submitted_through_cr_id == user.id or has_role(user, {"ADMIN"})


def _is_responsible_officer(request_obj, user):
    return request_obj.responsible_officer_id == user.id or has_role(user, {"ADMIN"})


class RequestCategoryViewSet(viewsets.ModelViewSet):
    queryset = RequestCategory.objects.all().order_by("name")
    serializer_class = RequestCategorySerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [IsAuthenticated()]
        from accounts.permissions import IsAdminRole
        return [IsAuthenticated(), IsAdminRole()]


class RequestViewSet(viewsets.ModelViewSet):
    serializer_class = RequestSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Request.objects.select_related("student","submitted_through_cr","responsible_officer","category","class_group","academic_period").prefetch_related("attachments","history","responses").all()
        if has_role(user, {"ADMIN"}):
            return qs
        if has_role(user, {"LECTURER","OFFICER"}) and not has_role(user, {"CR","STUDENT"}):
            return qs.filter(responsible_officer=user)
        if has_role(user, {"CR"}) and not has_role(user, {"LECTURER","OFFICER"}):
            return (qs.filter(submitted_through_cr=user) | qs.filter(student=user)).distinct()
        if has_role(user, {"STUDENT"}) and not has_role(user, {"CR","LECTURER","OFFICER"}):
            return qs.filter(student=user)
        # mixed roles: union
        q = qs.none()
        if has_role(user, {"STUDENT"}): q = q | qs.filter(student=user)
        if has_role(user, {"CR"}): q = q | qs.filter(submitted_through_cr=user)
        if has_role(user, {"LECTURER","OFFICER"}): q = q | qs.filter(responsible_officer=user)
        return q.distinct()

    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        return Response({"detail": "Direct update not allowed. Use workflow actions."}, status=405)

    def partial_update(self, request, *args, **kwargs):
        return Response({"detail": "Direct update not allowed. Use workflow actions."}, status=405)

    @action(detail=True, methods=["post"], url_path="cr-review")
    def cr_review(self, request, pk=None):
        obj = self.get_object()
        if not _is_request_cr(obj, request.user):
            return Response({"detail": "Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                _transition(obj, request.user, Request.Status.CR_REVIEW, "CR_REVIEW", request.data.get("note","CR reviewed request."))
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="forward")
    def forward(self, request, pk=None):
        obj = self.get_object()
        if not _is_request_cr(obj, request.user):
            return Response({"detail": "Not allowed."}, status=403)
        ser = ForwardRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        officer = get_object_or_404(User, pk=ser.validated_data["responsible_officer_id"])
        if not (has_role(officer, {"LECTURER","OFFICER","ADMIN"}) or officer.is_superuser):
            return Response({"detail": "Target must be a lecturer/officer/admin."}, status=400)
        note = ser.validated_data.get("note","")
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                # ensure CR is reviewing or submitted
                if obj.status == Request.Status.SUBMITTED_TO_CR:
                    _transition(obj, request.user, Request.Status.CR_REVIEW, "CR_REVIEW", "Auto moved to CR review before forwarding.")
                    obj = Request.objects.select_for_update().get(pk=obj.pk)
                obj.responsible_officer = officer
                obj.save(update_fields=["responsible_officer","updated_at"])
                RequestAssignment.objects.create(request=obj, assigned_by=request.user, assigned_to=officer, assignee_role=RequestAssignment.Role.OFFICER, assignment_note=note)
                _transition(obj, request.user, Request.Status.FORWARDED_TO_OFFICER, "FORWARDED_TO_OFFICER", note or "Forwarded by CR to responsible officer.")
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="start-review")
    def start_review(self, request, pk=None):
        obj = self.get_object()
        if not _is_responsible_officer(obj, request.user):
            return Response({"detail": "Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                _transition(obj, request.user, Request.Status.IN_PROGRESS, "IN_PROGRESS", request.data.get("note","Officer started review."))
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="respond")
    def respond(self, request, pk=None):
        obj = self.get_object()
        if not _is_responsible_officer(obj, request.user):
            return Response({"detail": "Not allowed."}, status=403)
        ser = RespondRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                if obj.status == Request.Status.FORWARDED_TO_OFFICER:
                    _transition(obj, request.user, Request.Status.IN_PROGRESS, "IN_PROGRESS", "Auto started on response.")
                    obj = Request.objects.select_for_update().get(pk=obj.pk)
                resp = RequestResponse.objects.create(request=obj, responder=request.user, response_text=ser.validated_data["response_text"], is_visible_to_student=False)
                _transition(obj, request.user, Request.Status.RESPONDED, "RESPONDED", "Officer responded; pending CR delivery to student.")
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="return-to-student")
    def return_to_student(self, request, pk=None):
        obj = self.get_object()
        if not _is_request_cr(obj, request.user):
            return Response({"detail": "Not allowed."}, status=403)
        ser = ReturnToStudentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                # mark latest response(s) visible
                latest = obj.responses.filter(is_visible_to_student=False).order_by("-created_at")
                if not latest.exists():
                    return Response({"detail": "No officer response to return."}, status=400)
                now = timezone.now()
                for r in latest:
                    r.is_visible_to_student = True
                    r.returned_to_student_by = request.user
                    r.returned_at = now
                    r.save(update_fields=["is_visible_to_student","returned_to_student_by","returned_at"])
                _transition(obj, request.user, Request.Status.RETURNED_TO_STUDENT, "RETURNED_TO_STUDENT", ser.validated_data.get("note","Returned to student by CR."))
                # auto-resolve? keep explicit close step; but we can also allow resolve
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="resolve")
    def resolve(self, request, pk=None):
        obj = self.get_object()
        # student or CR can resolve after returned
        if not (obj.student_id == request.user.id or _is_request_cr(obj, request.user) or has_role(request.user, {"ADMIN"})):
            return Response({"detail": "Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                _transition(obj, request.user, Request.Status.RESOLVED, "RESOLVED", request.data.get("note","Request resolved."))
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        obj = self.get_object()
        if not (_is_request_cr(obj, request.user) or _is_responsible_officer(obj, request.user)):
            return Response({"detail": "Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Request.objects.select_for_update().get(pk=obj.pk)
                _transition(obj, request.user, Request.Status.REJECTED, "REJECTED", request.data.get("note","Request rejected."))
        except ValueError as e:
            return Response({"detail": str(e)}, status=400)
        return Response(RequestSerializer(obj, context={"request": request}).data)

    @action(detail=True, methods=["get", "post"], url_path="attachments")
    def attachments(self, request, pk=None):
        obj = self.get_object()
        if request.method == "GET":
            return Response(RequestAttachmentSerializer(obj.attachments.all(), many=True).data)
        # upload
        if not (obj.student_id == request.user.id or _is_request_cr(obj, request.user) or _is_responsible_officer(obj, request.user)):
            return Response({"detail": "Not allowed."}, status=403)
        f = request.FILES.get("file")
        if not f:
            return Response({"detail": "file is required."}, status=400)
        # validate
        allowed = {".pdf",".doc",".docx",".png",".jpg",".jpeg",".txt"}
        import os
        ext = os.path.splitext(f.name)[1].lower()
        if ext not in allowed:
            return Response({"detail": "File type not allowed."}, status=400)
        if f.size > 5 * 1024 * 1024:
            return Response({"detail": "File too large (max 5MB)."}, status=400)
        att = RequestAttachment.objects.create(request=obj, uploaded_by=request.user, file=f, original_filename=f.name[:255])
        RequestHistory.objects.create(request=obj, actor=request.user, previous_status=obj.status, new_status=obj.status, action="ATTACHMENT_UPLOADED", note=f.name)
        return Response(RequestAttachmentSerializer(att).data, status=201)
