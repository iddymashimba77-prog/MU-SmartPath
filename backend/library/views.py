import mimetypes
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment
from .models import MaterialCategory, LearningMaterial, MaterialAttachment, MaterialApprovalHistory
from .serializers import (
    MaterialCategorySerializer, LearningMaterialSerializer, MaterialAttachmentSerializer,
    MaterialApprovalHistorySerializer, MaterialUploadSerializer
)
from .services import (
    ensure_default_categories, can_manage_library, can_review_library, is_admin, is_officer, is_lecturer, is_student,
    lecturer_course_ids, student_entitled_course_ids, user_can_view_material, user_can_access_material_course,
    validate_attachment_file, submit_material, review_material, publish_material, unpublish_material, archive_material,
    log_access, record_history
)


class MaterialCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = MaterialCategorySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        ensure_default_categories()
        qs = MaterialCategory.objects.all()
        if not (is_admin(self.request.user) or is_officer(self.request.user) or is_lecturer(self.request.user)):
            qs = qs.filter(is_active=True)
        active = self.request.query_params.get("is_active")
        if active is not None:
            qs = qs.filter(is_active=str(active).lower() == "true")
        return qs


class LearningMaterialViewSet(viewsets.ModelViewSet):
    serializer_class = LearningMaterialSerializer
    permission_classes = [IsAuthenticated]

    def get_base_queryset(self):
        return LearningMaterial.objects.select_related("category","academic_period","uploaded_by","approved_by").prefetch_related(
            "material_courses__course", "courses", "attachments", "approval_history"
        ).all()

    def get_queryset(self):
        ensure_default_categories()
        qs = self.get_base_queryset()
        user = self.request.user
        params = self.request.query_params
        # filters
        if params.get("category"): qs = qs.filter(category_id=params.get("category"))
        if params.get("course"): qs = qs.filter(material_courses__course_id=params.get("course"))
        if params.get("academic_year"): qs = qs.filter(academic_year=params.get("academic_year"))
        if params.get("academic_period"): qs = qs.filter(academic_period_id=params.get("academic_period"))
        if params.get("status") and can_manage_library(user): qs = qs.filter(status=params.get("status"))
        search = params.get("search")
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search) | Q(courses__code__icontains=search) | Q(courses__name__icontains=search))
        qs = qs.distinct()

        if is_admin(user) or is_officer(user):
            return qs
        if is_lecturer(user):
            assigned = lecturer_course_ids(user)
            return qs.filter(Q(uploaded_by=user) | Q(material_courses__course_id__in=assigned)).distinct()
        if is_student(user):
            entitled = student_entitled_course_ids(user)
            return qs.filter(status=LearningMaterial.Status.PUBLISHED, material_courses__course_id__in=entitled).distinct()
        return qs.none()

    def _get_manage_object(self, pk):
        # for workflow actions: allow locating object for permission check, avoid leaking existence to unrelated students
        obj = get_object_or_404(self.get_base_queryset(), pk=pk)
        return obj

    def create(self, request, *args, **kwargs):
        if not can_manage_library(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        if not can_manage_library(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not can_manage_library(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        user = request.user
        if not (is_admin(user) or is_officer(user) or (is_lecturer(user) and obj.uploaded_by_id == user.id)):
            return Response({"detail":"Not allowed."}, status=403)
        if obj.status in {LearningMaterial.Status.PUBLISHED, LearningMaterial.Status.PENDING_APPROVAL}:
            return Response({"detail":"Cannot delete material in current status; archive or unpublish instead."}, status=400)
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["get"], url_path="my-courses")
    def my_courses(self, request):
        user = request.user
        if is_student(user):
            ids = student_entitled_course_ids(user)
        elif is_lecturer(user):
            ids = lecturer_course_ids(user)
        elif is_admin(user) or is_officer(user):
            from academics.models import Course
            data = list(Course.objects.filter(is_active=True).values("id","code","name").order_by("code"))
            return Response(data)
        else:
            return Response({"detail":"Not allowed."}, status=403)
        from academics.models import Course
        data = list(Course.objects.filter(id__in=ids, is_active=True).values("id","code","name").order_by("code"))
        return Response(data)

    @action(detail=False, methods=["get"], url_path="my-library")
    def my_library(self, request):
        """Student: only own entitled courses + published materials; supports course/category filters."""
        user = request.user
        if not is_student(user):
            return Response({"detail":"Student role required."}, status=403)
        qs = self.get_queryset()
        ser = self.get_serializer(qs, many=True, context={"request": request})
        return Response(ser.data)

    @action(detail=True, methods=["post"], url_path="upload-attachment")
    def upload_attachment(self, request, pk=None):
        material = self._get_manage_object(pk)
        user = request.user
        if not (is_admin(user) or is_officer(user) or (is_lecturer(user) and material.uploaded_by_id == user.id)):
            return Response({"detail":"Not allowed."}, status=403)
        if material.status in {LearningMaterial.Status.PENDING_APPROVAL, LearningMaterial.Status.PUBLISHED}:
            return Response({"detail":"Cannot upload attachment in current status."}, status=400)
        ser = MaterialUploadSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        f = ser.validated_data["file"]
        ext, mime, size = validate_attachment_file(f)
        version = (material.attachments.order_by("-version").values_list("version", flat=True).first() or 0) + 1
        att = MaterialAttachment.objects.create(
            material=material, original_filename=f.name, file=f, file_format=ext, mime_type=mime,
            file_size=size, uploaded_by=user, version=version, is_active=True
        )
        record_history(material, user, "ATTACHMENT_UPLOADED", material.status, material.status, f"Uploaded {att.original_filename} v{version}.")
        return Response(MaterialAttachmentSerializer(att, context={"request":request}).data, status=201)

    @action(detail=True, methods=["post"], url_path="submit")
    def submit(self, request, pk=None):
        material = self._get_manage_object(pk)
        try:
            submit_material(material, request.user, request.data.get("reason",""))
        except Exception as e:
            msg = getattr(e, "message", None) or getattr(e, "messages", None) or str(e)
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": msg}, status=code)
        return Response(self.get_serializer(material, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="review")
    def review(self, request, pk=None):
        material = self._get_manage_object(pk)
        approve = str(request.data.get("approve")).lower() in ("1","true","yes")
        reason = request.data.get("reason","")
        try:
            review_material(material, request.user, approve=approve, reason=reason)
        except Exception as e:
            msg = getattr(e, "message", None) or getattr(e, "messages", None) or str(e)
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": msg}, status=code)
        return Response(self.get_serializer(material, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="publish")
    def publish(self, request, pk=None):
        material = self._get_manage_object(pk)
        try:
            publish_material(material, request.user, request.data.get("reason",""))
        except Exception as e:
            msg = getattr(e, "message", None) or getattr(e, "messages", None) or str(e)
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": msg}, status=code)
        return Response(self.get_serializer(material, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="unpublish")
    def unpublish(self, request, pk=None):
        material = self._get_manage_object(pk)
        try:
            unpublish_material(material, request.user, request.data.get("reason",""))
        except Exception as e:
            msg = getattr(e, "message", None) or getattr(e, "messages", None) or str(e)
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": msg}, status=code)
        return Response(self.get_serializer(material, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="archive")
    def archive(self, request, pk=None):
        material = self._get_manage_object(pk)
        try:
            archive_material(material, request.user, request.data.get("reason",""))
        except Exception as e:
            msg = getattr(e, "message", None) or getattr(e, "messages", None) or str(e)
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": msg}, status=code)
        return Response(self.get_serializer(material, context={"request":request}).data)


class AttachmentDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        attachment = get_object_or_404(MaterialAttachment.objects.select_related("material"), pk=pk, is_active=True)
        material = attachment.material
        course_id = request.query_params.get("course")
        # Must provide course context for student access; also validates mapping
        if is_student(request.user):
            if not course_id:
                return Response({"detail":"course query parameter is required for student access."}, status=400)
            if not user_can_access_material_course(request.user, material, course_id):
                return Response({"detail":"Not allowed."}, status=403)
        else:
            # staff: must have view access; if course provided, validate mapping
            if course_id and not material.material_courses.filter(course_id=course_id).exists():
                return Response({"detail":"Invalid course for this material."}, status=400)
            if not user_can_view_material(request.user, material):
                return Response({"detail":"Not allowed."}, status=403)
            # lecturers must be owner or assigned to one of material courses
            if is_lecturer(request.user) and not (is_admin(request.user) or is_officer(request.user)):
                if material.uploaded_by_id != request.user.id:
                    assigned = lecturer_course_ids(request.user)
                    if not material.material_courses.filter(course_id__in=assigned).exists():
                        return Response({"detail":"Not allowed."}, status=403)

        if not attachment.file:
            raise Http404
        log_access(material, attachment, request.user, course_id and material.material_courses.filter(course_id=course_id).first().course if course_id and material.material_courses.filter(course_id=course_id).exists() else None, action="DOWNLOAD")
        response = FileResponse(attachment.file.open("rb"), as_attachment=True, filename=attachment.original_filename)
        return response
