from datetime import datetime, timedelta
from django.utils import timezone
from django.db import transaction, models
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import has_role
from .models import StaffAvailability, AvailabilityException, AppointmentSlot, Appointment, QueueEntry
from .serializers import (
    StaffAvailabilitySerializer, AvailabilityExceptionSerializer, AppointmentSlotSerializer,
    AppointmentSerializer, AppointmentActionSerializer, ApproveAppointmentSerializer,
    AssignSlotSerializer, RescheduleSerializer, QueueEntrySerializer
)
from .services import (
    is_admin, is_staff_user, generate_slots_for_availability, transition_appointment,
    record_appointment_history, book_slot_for_appointment, release_slot, ensure_slot_bookable,
    next_queue_number, transition_queue
)


class StaffAvailabilityViewSet(viewsets.ModelViewSet):
    serializer_class = StaffAvailabilitySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = StaffAvailability.objects.select_related("staff").all()
        staff = self.request.query_params.get("staff")
        if staff:
            qs = qs.filter(staff_id=staff)
        if self.request.query_params.get("is_active") is not None:
            qs = qs.filter(is_active=str(self.request.query_params.get("is_active")).lower()=="true")
        user = self.request.user
        if is_admin(user):
            return qs
        if is_staff_user(user):
            return qs.filter(staff=user) | qs.filter(is_active=True)
        # students see active availability (for viewing options)
        return qs.filter(is_active=True)

    def perform_create(self, serializer):
        user = self.request.user
        staff = serializer.validated_data.get("staff")
        if not is_staff_user(user):
            raise PermissionError("Not allowed")
        if not is_admin(user) and staff != user:
            raise PermissionError("Cannot manage another staff member's availability.")
        serializer.save()

    def create(self, request, *args, **kwargs):
        if not is_staff_user(request.user):
            return Response({"detail":"Only staff/admin can create availability."}, status=403)
        # force staff to self unless admin
        data = request.data.copy()
        if not is_admin(request.user):
            data["staff"] = request.user.id
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        return Response(serializer.data, status=201)

    def update(self, request, *args, **kwargs):
        obj = self.get_object()
        if not is_admin(request.user) and obj.staff_id != request.user.id:
            return Response({"detail":"Not allowed."}, status=403)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        obj = self.get_object()
        if not is_admin(request.user) and obj.staff_id != request.user.id:
            return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if not is_admin(request.user) and obj.staff_id != request.user.id:
            return Response({"detail":"Not allowed."}, status=403)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"], url_path="generate-slots")
    def generate_slots(self, request, pk=None):
        avail = self.get_object()
        if not is_admin(request.user) and avail.staff_id != request.user.id:
            return Response({"detail":"Not allowed."}, status=403)
        start = request.data.get("start_date")
        end = request.data.get("end_date")
        if not start or not end:
            return Response({"detail":"start_date and end_date required (YYYY-MM-DD)."}, status=400)
        try:
            start_date = datetime.strptime(start, "%Y-%m-%d").date()
            end_date = datetime.strptime(end, "%Y-%m-%d").date()
        except ValueError:
            return Response({"detail":"Invalid date format."}, status=400)
        if (end_date - start_date).days > 60:
            return Response({"detail":"Date range too large (max 60 days)."}, status=400)
        slots = generate_slots_for_availability(avail, start_date, end_date)
        return Response({"created": len(slots)})


class AvailabilityExceptionViewSet(viewsets.ModelViewSet):
    serializer_class = AvailabilityExceptionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = AvailabilityException.objects.select_related("staff").all()
        if is_admin(self.request.user):
            return qs
        if is_staff_user(self.request.user):
            return qs.filter(staff=self.request.user)
        return qs.none()

    def create(self, request, *args, **kwargs):
        if not is_staff_user(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        data = request.data.copy()
        if not is_admin(request.user):
            data["staff"] = request.user.id
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=201)


class AppointmentSlotViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AppointmentSlotSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = AppointmentSlot.objects.select_related("staff","availability").all()
        staff = self.request.query_params.get("staff")
        date = self.request.query_params.get("date")
        status_q = self.request.query_params.get("status")
        available_only = str(self.request.query_params.get("available_only","")).lower()=="true"
        if staff: qs = qs.filter(staff_id=staff)
        if date: qs = qs.filter(date=date)
        if status_q: qs = qs.filter(status=status_q)
        if available_only:
            qs = qs.filter(status=AppointmentSlot.Status.AVAILABLE, booked_count__lt=models.F("capacity"))
        return qs

    @action(detail=True, methods=["post"], url_path="mark-unavailable")
    def mark_unavailable(self, request, pk=None):
        slot = self.get_object()
        if not is_admin(request.user) and slot.staff_id != request.user.id:
            return Response({"detail":"Not allowed."}, status=403)
        if slot.booked_count > 0:
            return Response({"detail":"Cannot mark a booked slot unavailable."}, status=400)
        slot.status = AppointmentSlot.Status.UNAVAILABLE
        slot.save(update_fields=["status","updated_at"])
        return Response(AppointmentSlotSerializer(slot).data)



class AppointmentViewSet(viewsets.ModelViewSet):
    serializer_class = AppointmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Appointment.objects.select_related("student","staff","routed_through_cr","slot","class_group","academic_period").prefetch_related("history").all()
        if is_admin(user):
            return qs
        q = Appointment.objects.none()
        if has_role(user, {"STUDENT"}):
            q = q | qs.filter(student=user)
        if has_role(user, {"CR"}):
            q = q | qs.filter(routed_through_cr=user)
        if has_role(user, {"LECTURER","OFFICER"}):
            q = q | qs.filter(staff=user)
        return q.distinct()

    def update(self, request, *args, **kwargs):
        return Response({"detail":"Direct update not allowed. Use workflow actions."}, status=405)
    def partial_update(self, request, *args, **kwargs):
        return Response({"detail":"Direct update not allowed. Use workflow actions."}, status=405)

    def _get_obj_for_user(self, pk, request):
        obj = get_object_or_404(Appointment, pk=pk)
        # ensure in queryset scope
        if not self.get_queryset().filter(pk=pk).exists():
            return None, Response({"detail":"Not found."}, status=404)
        return obj, None

    @action(detail=True, methods=["post"], url_path="cr-review")
    def cr_review(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.routed_through_cr_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.CR_REVIEW, "CR_REVIEW", request.data.get("note","CR reviewed."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="forward")
    def forward(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.routed_through_cr_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if obj.status == Appointment.Status.REQUESTED:
                    transition_appointment(obj, request.user, Appointment.Status.CR_REVIEW, "CR_REVIEW", "Auto moved to CR review.")
                    obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.FORWARDED_TO_STAFF, "FORWARDED_TO_STAFF", request.data.get("note","Forwarded to staff by CR."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        ser = ApproveAppointmentSerializer(data=request.data); ser.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if ser.validated_data.get("booking_mode"):
                    obj.booking_mode = ser.validated_data["booking_mode"]
                    obj.save(update_fields=["booking_mode","updated_at"])
                transition_appointment(obj, request.user, Appointment.Status.APPROVED, "APPROVED", ser.validated_data.get("note","Approved by staff."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="assign-slot")
    def assign_slot(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        ser = AssignSlotSerializer(data=request.data); ser.is_valid(raise_exception=True)
        slot = get_object_or_404(AppointmentSlot, pk=ser.validated_data["slot_id"], staff=obj.staff)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if obj.status == Appointment.Status.FORWARDED_TO_STAFF:
                    transition_appointment(obj, request.user, Appointment.Status.APPROVED, "APPROVED", "Auto-approved on assignment.")
                    obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if obj.status not in (Appointment.Status.APPROVED, Appointment.Status.ASSIGNED):
                    return Response({"detail": f"Cannot assign slot in status {obj.status}."}, status=400)
                if obj.slot_id:
                    release_slot(obj, request.user, "Released previous slot before reassignment.")
                    obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                obj.booking_mode = Appointment.BookingMode.STAFF_ASSIGN
                obj.save(update_fields=["booking_mode","updated_at"])
                book_slot_for_appointment(obj, slot, request.user)
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.ASSIGNED, "ASSIGNED", ser.validated_data.get("note","Assigned by staff."))
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.CONFIRMED, "CONFIRMED", "Auto-confirmed after staff assignment.")
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        obj.refresh_from_db()
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="select-slot")
    def select_slot(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.student_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        if obj.booking_mode != Appointment.BookingMode.STUDENT_SELECT:
            return Response({"detail":"Appointment is not in STUDENT_SELECT mode."}, status=400)
        ser = AssignSlotSerializer(data=request.data); ser.is_valid(raise_exception=True)
        slot = get_object_or_404(AppointmentSlot, pk=ser.validated_data["slot_id"], staff=obj.staff)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if obj.status != Appointment.Status.APPROVED:
                    return Response({"detail": f"Cannot select slot in status {obj.status}. Must be APPROVED."}, status=400)
                if obj.slot_id:
                    release_slot(obj, request.user, "Released previous slot before new selection.")
                    obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                book_slot_for_appointment(obj, slot, request.user)
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.CONFIRMED, "CONFIRMED", ser.validated_data.get("note","Slot selected by student and confirmed."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        obj.refresh_from_db()
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="reschedule")
    def reschedule(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        ser = RescheduleSerializer(data=request.data); ser.is_valid(raise_exception=True)
        slot = get_object_or_404(AppointmentSlot, pk=ser.validated_data["slot_id"], staff=obj.staff)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if obj.status not in (Appointment.Status.ASSIGNED, Appointment.Status.CONFIRMED, Appointment.Status.APPROVED):
                    return Response({"detail": f"Cannot reschedule in status {obj.status}."}, status=400)
                if obj.slot_id:
                    release_slot(obj, request.user, "Released slot for reschedule.")
                    obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                # move to APPROVED equivalent for reassignment then confirm
                old = obj.status
                obj.status = Appointment.Status.APPROVED
                obj.save(update_fields=["status","updated_at"])
                record_appointment_history(obj, request.user, "RESCHEDULE_RESET", old, obj.status, "Reset for reschedule.")
                book_slot_for_appointment(obj, slot, request.user)
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                obj.booking_mode = Appointment.BookingMode.STAFF_ASSIGN
                obj.save(update_fields=["booking_mode","updated_at"])
                transition_appointment(obj, request.user, Appointment.Status.ASSIGNED, "RESCHEDULE_ASSIGNED", ser.validated_data.get("note","Rescheduled."))
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.CONFIRMED, "CONFIRMED", "Confirmed after reschedule.")
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        obj.refresh_from_db()
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id or obj.student_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                if obj.status in (Appointment.Status.COMPLETED, Appointment.Status.CANCELLED):
                    return Response({"detail":"Cannot cancel this appointment."}, status=400)
                release_slot(obj, request.user, "Slot released on cancellation.")
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                obj.cancel_reason = request.data.get("note","")
                transition_appointment(obj, request.user, Appointment.Status.CANCELLED, "CANCELLED", request.data.get("note","Cancelled."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        obj.refresh_from_db()
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.COMPLETED, "COMPLETED", request.data.get("note","Completed."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="no-show")
    def no_show(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.NO_SHOW, "NO_SHOW", request.data.get("note","No show."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        return Response(AppointmentSerializer(obj, context={"request":request}).data)

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        obj = get_object_or_404(Appointment, pk=pk)
        if not (is_admin(request.user) or obj.staff_id == request.user.id or obj.routed_through_cr_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                obj = Appointment.objects.select_for_update().get(pk=obj.pk)
                transition_appointment(obj, request.user, Appointment.Status.REJECTED, "REJECTED", request.data.get("note","Rejected."))
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        return Response(AppointmentSerializer(obj, context={"request":request}).data)
