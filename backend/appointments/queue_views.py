from django.utils import timezone
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import has_role
from .models import Appointment, QueueEntry
from .serializers import QueueEntrySerializer
from .services import is_admin, is_staff_user, next_queue_number, transition_queue


class QueueEntryViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = QueueEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = QueueEntry.objects.select_related("appointment","staff","appointment__student").all()
        staff = self.request.query_params.get("staff")
        service_date = self.request.query_params.get("service_date")
        if staff: qs = qs.filter(staff_id=staff)
        if service_date: qs = qs.filter(service_date=service_date)
        if is_admin(user):
            return qs
        if has_role(user, {"LECTURER","OFFICER"}):
            return qs.filter(staff=user)
        if has_role(user, {"STUDENT"}):
            return qs.filter(appointment__student=user)
        return qs.none()

    @action(detail=False, methods=["post"], url_path="check-in")
    def check_in(self, request):
        appointment_id = request.data.get("appointment_id")
        if not appointment_id:
            return Response({"detail":"appointment_id required."}, status=400)
        try:
            with transaction.atomic():
                appt = Appointment.objects.select_for_update().get(pk=appointment_id)
                if not (is_admin(request.user) or appt.staff_id == request.user.id or appt.student_id == request.user.id):
                    return Response({"detail":"Not allowed."}, status=403)
                if appt.status not in (Appointment.Status.CONFIRMED, Appointment.Status.ASSIGNED):
                    return Response({"detail":"Appointment must be confirmed before check-in."}, status=400)
                if QueueEntry.objects.filter(appointment=appt).exists():
                    return Response({"detail":"Appointment already checked in."}, status=400)
                service_date = appt.appointment_date
                if not service_date:
                    return Response({"detail":"Appointment has no date."}, status=400)
                # lock existing queue rows for staff/date
                list(QueueEntry.objects.select_for_update().filter(staff=appt.staff, service_date=service_date))
                number = next_queue_number(appt.staff, service_date)
                entry = QueueEntry.objects.create(
                    appointment=appt, staff=appt.staff, service_date=service_date,
                    queue_number=number, status=QueueEntry.Status.WAITING,
                    note="Checked in."
                )
        except Appointment.DoesNotExist:
            return Response({"detail":"Appointment not found."}, status=404)
        except Exception as e:
            return Response({"detail": str(e)}, status=400)
        # notify student and staff
        try:
            from notifications.services import safe_notify
            from notifications.models import Notification
            from django.db import transaction as _tx
            def send():
                safe_notify(
                    recipient_ids=[entry.appointment.student_id, entry.staff_id],
                    title="Queue check-in confirmed",
                    message=f"You are checked in. Queue number: {entry.queue_number} for {entry.service_date}.",
                    category=Notification.Category.QUEUE,
                    notification_type="QUEUE_CHECKIN",
                    related_object_type="queue_entry",
                    related_object_id=entry.id,
                    event_key_prefix=f"queue:{entry.id}:checked_in",
                )
            _tx.on_commit(send)
        except Exception:
            pass
        return Response(QueueEntrySerializer(entry).data, status=201)

    @action(detail=False, methods=["post"], url_path="call-next")
    def call_next(self, request):
        staff_id = request.data.get("staff_id")
        service_date = request.data.get("service_date")
        user = request.user
        if not is_staff_user(user):
            return Response({"detail":"Not allowed."}, status=403)
        if is_admin(user):
            if not staff_id:
                return Response({"detail":"staff_id required for admin."}, status=400)
            target_staff_id = int(staff_id)
        else:
            target_staff_id = user.id
        if not service_date:
            service_date = timezone.localdate().isoformat()
        with transaction.atomic():
            # ensure no one else is currently CALLED/SERVING for this staff/date (simple policy)
            current = QueueEntry.objects.select_for_update().filter(
                staff_id=target_staff_id, service_date=service_date, status__in=[QueueEntry.Status.CALLED, QueueEntry.Status.SERVING]
            ).first()
            if current:
                return Response({"detail":"Current queue entry must be completed/no-show before calling next.", "current_entry": QueueEntrySerializer(current).data}, status=400)
            entry = QueueEntry.objects.select_for_update().filter(
                staff_id=target_staff_id, service_date=service_date, status=QueueEntry.Status.WAITING
            ).order_by("queue_number").first()
            if not entry:
                return Response({"detail":"No waiting entries."}, status=404)
            transition_queue(entry, user, QueueEntry.Status.CALLED, "Called by staff.")
        return Response(QueueEntrySerializer(entry).data)

    @action(detail=True, methods=["post"], url_path="start-serving")
    def start_serving(self, request, pk=None):
        entry = get_object_or_404(QueueEntry, pk=pk)
        if not (is_admin(request.user) or entry.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                entry = QueueEntry.objects.select_for_update().get(pk=pk)
                transition_queue(entry, request.user, QueueEntry.Status.SERVING, request.data.get("note","Service started."))
        except Exception as e:
            return Response({"detail":str(e)}, status=400)
        return Response(QueueEntrySerializer(entry).data)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        entry = get_object_or_404(QueueEntry, pk=pk)
        if not (is_admin(request.user) or entry.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                entry = QueueEntry.objects.select_for_update().get(pk=pk)
                transition_queue(entry, request.user, QueueEntry.Status.COMPLETED, request.data.get("note","Completed."))
        except Exception as e:
            return Response({"detail":str(e)}, status=400)
        return Response(QueueEntrySerializer(entry).data)

    @action(detail=True, methods=["post"], url_path="skip")
    def skip(self, request, pk=None):
        entry = get_object_or_404(QueueEntry, pk=pk)
        if not (is_admin(request.user) or entry.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                entry = QueueEntry.objects.select_for_update().get(pk=pk)
                transition_queue(entry, request.user, QueueEntry.Status.SKIPPED, request.data.get("note","Skipped."))
        except Exception as e:
            return Response({"detail":str(e)}, status=400)
        return Response(QueueEntrySerializer(entry).data)

    @action(detail=True, methods=["post"], url_path="no-show")
    def no_show(self, request, pk=None):
        entry = get_object_or_404(QueueEntry, pk=pk)
        if not (is_admin(request.user) or entry.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                entry = QueueEntry.objects.select_for_update().get(pk=pk)
                transition_queue(entry, request.user, QueueEntry.Status.NO_SHOW, request.data.get("note","No show."))
        except Exception as e:
            return Response({"detail":str(e)}, status=400)
        return Response(QueueEntrySerializer(entry).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        entry = get_object_or_404(QueueEntry, pk=pk)
        if not (is_admin(request.user) or entry.staff_id == request.user.id):
            return Response({"detail":"Not allowed."}, status=403)
        try:
            with transaction.atomic():
                entry = QueueEntry.objects.select_for_update().get(pk=pk)
                transition_queue(entry, request.user, QueueEntry.Status.CANCELLED, request.data.get("note","Cancelled."))
        except Exception as e:
            return Response({"detail":str(e)}, status=400)
        return Response(QueueEntrySerializer(entry).data)
