from django.db import transaction
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.shortcuts import get_object_or_404

from accounts.permissions import has_role
from academics.models import StudentCourseEnrolment
from .models import TimetableEntry, TimetableHistory, TimetableImportBatch
from .serializers import TimetableEntrySerializer, TimetableHistorySerializer, TimetableImportBatchSerializer
from .services import (
    can_manage_timetable, is_admin_or_officer, record_history, affected_student_user_ids,
    parse_timetable_csv, validate_csv_rows, validate_entry
)


class TimetableEntryViewSet(viewsets.ModelViewSet):
    serializer_class = TimetableEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = TimetableEntry.objects.select_related("course","academic_period","class_group","lecturer","created_by").prefetch_related("history").all()
        user = self.request.user
        params = self.request.query_params
        for f in ["course","academic_period","class_group","lecturer","day_of_week","status","session_type"]:
            v = params.get(f)
            if v: qs = qs.filter(**{f+"_id" if f in ["course","academic_period","class_group","lecturer"] else f: v})
        if params.get("is_published") is not None:
            qs = qs.filter(is_published=str(params.get("is_published")).lower()=="true")

        if is_admin_or_officer(user):
            return qs
        if has_role(user, {"LECTURER"}):
            return qs.filter(lecturer=user) | qs.filter(is_published=True, class_group__student_enrolments__student=user)
        if has_role(user, {"STUDENT"}):
            # only published entries relevant to enrolments/class group
            group_ids = StudentCourseEnrolment.objects.filter(student=user, is_active=True).values_list("class_group_id", flat=True)
            course_ids = StudentCourseEnrolment.objects.filter(student=user, is_active=True).values_list("course_id", flat=True)
            return qs.filter(is_published=True, class_group_id__in=group_ids, course_id__in=course_ids).distinct()
        return qs.filter(is_published=True)

    def create(self, request, *args, **kwargs):
        if not can_manage_timetable(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        if not can_manage_timetable(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not can_manage_timetable(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        user = request.user
        if not (is_admin_or_officer(user) or (has_role(user,{"LECTURER"}) and obj.lecturer_id==user.id)):
            return Response({"detail":"Not allowed."}, status=403)
        return super().destroy(request, *args, **kwargs)

    def _notify_timetable_event(self, entry, action, title, message):
        recipient_ids = affected_student_user_ids(entry)
        if recipient_ids:
            from notifications.services import safe_notify
            safe_notify(
                recipient_ids=recipient_ids,
                title=title,
                message=message,
                notification_type="TIMETABLE",
                category="TIMETABLE",
                related_object_type="timetable_entry",
                related_object_id=entry.id,
                event_key_prefix=f"timetable:{entry.id}:{action}:{entry.updated_at.isoformat()}",
            )

    @action(detail=True, methods=["post"], url_path="publish")
    def publish(self, request, pk=None):
        entry = self.get_object()
        if not (is_admin_or_officer(request.user) or (has_role(request.user,{"LECTURER"}) and entry.lecturer_id==request.user.id)):
            return Response({"detail":"Not allowed."}, status=403)
        if entry.status == TimetableEntry.Status.PUBLISHED:
            return Response({"detail":"Already published."}, status=400)
        old = entry.status
        with transaction.atomic():
            entry.status = TimetableEntry.Status.PUBLISHED
            entry.save()
            record_history(entry, request.user, "PUBLISHED", old, entry.status, request.data.get("note","Published."))
            transaction.on_commit(lambda: self._notify_timetable_event(
                entry, "PUBLISHED", "Timetable published",
                f"Timetable published for {entry.course.code} ({entry.get_day_of_week_display()} {entry.start_time}-{entry.end_time})."
            ))
        return Response(TimetableEntrySerializer(entry, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="unpublish")
    def unpublish(self, request, pk=None):
        entry = self.get_object()
        if not (is_admin_or_officer(request.user) or (has_role(request.user,{"LECTURER"}) and entry.lecturer_id==request.user.id)):
            return Response({"detail":"Not allowed."}, status=403)
        old = entry.status
        with transaction.atomic():
            entry.status = TimetableEntry.Status.DRAFT
            entry.save()
            record_history(entry, request.user, "UNPUBLISHED", old, entry.status, request.data.get("note","Unpublished."))
        return Response(TimetableEntrySerializer(entry, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        entry = self.get_object()
        if not (is_admin_or_officer(request.user) or (has_role(request.user,{"LECTURER"}) and entry.lecturer_id==request.user.id)):
            return Response({"detail":"Not allowed."}, status=403)
        old = entry.status
        with transaction.atomic():
            entry.status = TimetableEntry.Status.CANCELLED
            entry.save()
            record_history(entry, request.user, "CANCELLED", old, entry.status, request.data.get("note","Cancelled."))
            transaction.on_commit(lambda: self._notify_timetable_event(
                entry, "CANCELLED", "Timetable session cancelled",
                f"Session cancelled for {entry.course.code} ({entry.get_day_of_week_display()} {entry.start_time}-{entry.end_time})."
            ))
        return Response(TimetableEntrySerializer(entry, context={"request":request}).data)

    @action(detail=False, methods=["get"], url_path="my")
    def my_timetable(self, request):
        # student timetable
        if not has_role(request.user, {"STUDENT"}):
            return Response({"detail":"Student role required."}, status=403)
        qs = self.get_queryset()
        ser = self.get_serializer(qs, many=True)
        return Response(ser.data)

    @action(detail=False, methods=["get"], url_path="lecturer")
    def lecturer_timetable(self, request):
        if not has_role(request.user, {"LECTURER","ADMIN","OFFICER"}):
            return Response({"detail":"Not allowed."}, status=403)
        user = request.user
        qs = TimetableEntry.objects.select_related("course","academic_period","class_group","lecturer").all()
        if not is_admin_or_officer(user):
            qs = qs.filter(lecturer=user)
        ser = self.get_serializer(qs, many=True)
        return Response(ser.data)

    @action(detail=False, methods=["get"], url_path="class-group/(?P<class_group_id>[^/.]+)")
    def by_class_group(self, request, class_group_id=None):
        qs = self.get_queryset().filter(class_group_id=class_group_id)
        ser = self.get_serializer(qs, many=True)
        return Response(ser.data)

    @action(detail=False, methods=["post"], url_path="import-csv-preview")
    def import_csv_preview(self, request):
        if not is_admin_or_officer(request.user):
            return Response({"detail":"Admin/officer only."}, status=403)
        f = request.FILES.get("file")
        if not f:
            return Response({"detail":"CSV file required (field name: file)."}, status=400)
        try:
            rows = parse_timetable_csv(f)
            results = validate_csv_rows(rows)
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        batch = TimetableImportBatch.objects.create(
            uploaded_by=request.user, source_name="CSV Upload", file_name=getattr(f,'name',''),
            status=TimetableImportBatch.Status.PREVIEWED, total_rows=len(results),
            valid_rows=sum(1 for r in results if r["valid"] and not r["duplicate"]),
            error_rows=sum(1 for r in results if not r["valid"]),
            duplicate_rows=sum(1 for r in results if r["valid"] and r["duplicate"]),
            notes="Preview only; not committed."
        )
        return Response({"batch_id": batch.id, "summary": {"total": len(results), "valid": batch.valid_rows, "errors": batch.error_rows, "duplicates": batch.duplicate_rows}, "rows": results})

    @action(detail=False, methods=["post"], url_path="import-csv-commit")
    def import_csv_commit(self, request):
        if not is_admin_or_officer(request.user):
            return Response({"detail":"Admin/officer only."}, status=403)
        f = request.FILES.get("file")
        if not f:
            return Response({"detail":"CSV file required (field name: file)."}, status=400)
        try:
            rows = parse_timetable_csv(f)
            results = validate_csv_rows(rows)
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        created = 0
        with transaction.atomic():
            batch = TimetableImportBatch.objects.create(
                uploaded_by=request.user, source_name="CSV Upload", file_name=getattr(f,'name',''),
                status=TimetableImportBatch.Status.COMMITTED, total_rows=len(results),
                valid_rows=sum(1 for r in results if r["valid"] and not r["duplicate"]),
                error_rows=sum(1 for r in results if not r["valid"]),
                duplicate_rows=sum(1 for r in results if r["valid"] and r["duplicate"]),
            )
            for r in results:
                if not r["valid"] or r["duplicate"]:
                    continue
                row = r["data"]
                from academics.models import Course, AcademicPeriod, ClassGroup
                from accounts.models import User
                from datetime import time
                entry = TimetableEntry(
                    course=Course.objects.get(code=row["course_code"]),
                    academic_period=AcademicPeriod.objects.get(pk=row["academic_period_id"]),
                    class_group=ClassGroup.objects.get(group_code=row["class_group_code"]),
                    lecturer=User.objects.get(username=row["lecturer_username"]),
                    day_of_week=int(row["day_of_week"]),
                    start_time=time.fromisoformat(row["start_time"]),
                    end_time=time.fromisoformat(row["end_time"]),
                    venue=row.get("venue",""),
                    session_type=row.get("session_type","LECTURE") or "LECTURE",
                    status=TimetableEntry.Status.DRAFT,
                    source="CSV_IMPORT",
                    created_by=request.user,
                )
                validate_entry(entry)
                entry.save()
                record_history(entry, request.user, "IMPORTED", "", entry.status, f"Imported via batch {batch.id}")
                created += 1
            batch.created_rows = created
            batch.save(update_fields=["created_rows"])
        return Response({"batch_id": batch.id, "created": created, "errors": sum(1 for r in results if not r['valid']), "duplicates": sum(1 for r in results if r['valid'] and r['duplicate'])})
