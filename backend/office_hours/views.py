from django.utils import timezone
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from academics.models import StudentCourseEnrolment
from appointments.models import AppointmentSlot
from .models import OfficeHourSchedule, OfficeHourBooking, OfficeHourHistory
from .serializers import OfficeHourScheduleSerializer, OfficeHourBookingSerializer, OfficeHourBookRequestSerializer, OfficeHourHistorySerializer
from .services import (
    is_admin, is_officer, is_lecturer, is_student, can_manage_schedule,
    generate_schedule_slots, get_available_slots, book_office_hour, transition_booking
)


class OfficeHourScheduleViewSet(viewsets.ModelViewSet):
    serializer_class = OfficeHourScheduleSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = OfficeHourSchedule.objects.select_related("lecturer","course","academic_period","availability").all()
        user = self.request.user
        p = self.request.query_params
        if p.get("course"): qs = qs.filter(course_id=p.get("course"))
        if p.get("lecturer"): qs = qs.filter(lecturer_id=p.get("lecturer"))
        if p.get("academic_period"): qs = qs.filter(academic_period_id=p.get("academic_period"))
        if p.get("status"): qs = qs.filter(status=p.get("status"))
        if is_admin(user) or is_officer(user):
            return qs
        if is_lecturer(user):
            return qs.filter(lecturer=user) | qs.filter(status=OfficeHourSchedule.Status.PUBLISHED)
        if is_student(user):
            enrolled = StudentCourseEnrolment.objects.filter(student=user, is_active=True)
            # eligible schedules for enrolled course+period
            from django.db.models import Q
            q = Q()
            for e in enrolled:
                q |= Q(course_id=e.course_id, academic_period_id=e.academic_period_id)
            if not q:
                return qs.none()
            return qs.filter(q, status=OfficeHourSchedule.Status.PUBLISHED).distinct()
        return qs.filter(status=OfficeHourSchedule.Status.PUBLISHED)

    def create(self, request, *args, **kwargs):
        if not (is_admin(request.user) or is_officer(request.user) or is_lecturer(request.user)):
            return Response({"detail":"Not allowed."}, status=403)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        obj = self.get_object()
        if not can_manage_schedule(request.user, obj):
            return Response({"detail":"Not allowed."}, status=403)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        obj = self.get_object()
        if not can_manage_schedule(request.user, obj):
            return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if not can_manage_schedule(request.user, obj):
            return Response({"detail":"Not allowed."}, status=403)
        if obj.bookings.exclude(status__in=[OfficeHourBooking.Status.CANCELLED, OfficeHourBooking.Status.REJECTED]).exists():
            return Response({"detail":"Cannot delete schedule with active bookings; cancel it instead."}, status=400)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"], url_path="publish")
    def publish(self, request, pk=None):
        schedule = self.get_object()
        if not can_manage_schedule(request.user, schedule):
            return Response({"detail":"Not allowed."}, status=403)
        if schedule.status not in {OfficeHourSchedule.Status.DRAFT, OfficeHourSchedule.Status.PUBLISHED}:
            return Response({"detail":"Cannot publish from current status."}, status=400)
        generate_schedule_slots(schedule)
        schedule.status = OfficeHourSchedule.Status.PUBLISHED
        schedule.save(update_fields=["status","updated_at"])
        OfficeHourHistory.objects.create(schedule=schedule, actor=request.user, action="PUBLISHED", previous_status="DRAFT", new_status=schedule.status)
        return Response(self.get_serializer(schedule).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        schedule = self.get_object()
        if not can_manage_schedule(request.user, schedule):
            return Response({"detail":"Not allowed."}, status=403)
        reason = request.data.get("reason","")
        if not reason:
            return Response({"detail":"reason is required."}, status=400)
        schedule.status = OfficeHourSchedule.Status.CANCELLED
        schedule.save(update_fields=["status","updated_at"])
        OfficeHourHistory.objects.create(schedule=schedule, actor=request.user, action="CANCELLED", previous_status="", new_status=schedule.status, reason=reason)
        # cancel active bookings
        for b in schedule.bookings.filter(status__in=[OfficeHourBooking.Status.REQUESTED, OfficeHourBooking.Status.CONFIRMED]):
            try:
                transition_booking(booking=b, actor=request.user, action="CANCEL", reason=f"Schedule cancelled: {reason}")
            except Exception:
                pass
        return Response(self.get_serializer(schedule).data)

    @action(detail=True, methods=["get"], url_path="available-slots")
    def available_slots(self, request, pk=None):
        schedule = self.get_object()
        # access already scoped by queryset
        slots = get_available_slots(schedule)
        data = [{"id":s.id,"date":s.date,"start_time":s.start_time,"end_time":s.end_time,"remaining_capacity": max(s.capacity - s.booked_count,0)} for s in slots]
        return Response(data)


class OfficeHourBookingViewSet(viewsets.ModelViewSet):
    serializer_class = OfficeHourBookingSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get","post","head","options"]

    def get_queryset(self):
        qs = OfficeHourBooking.objects.select_related("office_hour_schedule","office_hour_schedule__course","student","slot","appointment","cancelled_by").all()
        user = self.request.user
        p = self.request.query_params
        if p.get("schedule"): qs = qs.filter(office_hour_schedule_id=p.get("schedule"))
        if p.get("status"): qs = qs.filter(status=p.get("status"))
        if is_admin(user) or is_officer(user):
            return qs
        if is_lecturer(user):
            return qs.filter(office_hour_schedule__lecturer=user)
        if is_student(user):
            return qs.filter(student=user)
        return qs.none()

    def create(self, request, *args, **kwargs):
        if not is_student(request.user):
            return Response({"detail":"Only students can book office hours."}, status=403)
        ser = OfficeHourBookRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        schedule = get_object_or_404(OfficeHourSchedule, pk=ser.validated_data["office_hour_schedule"])
        # eligibility: must be published and enrolled
        if schedule.status != OfficeHourSchedule.Status.PUBLISHED:
            return Response({"detail":"Schedule is not published."}, status=400)
        if not StudentCourseEnrolment.objects.filter(student=request.user, course=schedule.course, academic_period=schedule.academic_period, is_active=True).exists():
            return Response({"detail":"Not eligible for this course."}, status=403)
        try:
            booking = book_office_hour(schedule=schedule, student=request.user, slot_id=ser.validated_data["slot"], student_question=ser.validated_data.get("student_question",""))
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(OfficeHourBookingSerializer(booking, context={"request":request}).data, status=201)

    @action(detail=True, methods=["post"], url_path="confirm")
    def confirm(self, request, pk=None):
        booking = get_object_or_404(OfficeHourBooking, pk=pk)
        try:
            booking = transition_booking(booking=booking, actor=request.user, action="CONFIRM")
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(booking).data)

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        booking = get_object_or_404(OfficeHourBooking, pk=pk)
        try:
            booking = transition_booking(booking=booking, actor=request.user, action="REJECT", reason=request.data.get("reason",""))
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(booking).data)

    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        booking = get_object_or_404(OfficeHourBooking, pk=pk)
        try:
            booking = transition_booking(booking=booking, actor=request.user, action="CANCEL", reason=request.data.get("reason",""))
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(booking).data)

    @action(detail=True, methods=["post"], url_path="complete")
    def complete(self, request, pk=None):
        booking = get_object_or_404(OfficeHourBooking, pk=pk)
        try:
            booking = transition_booking(booking=booking, actor=request.user, action="COMPLETE")
        except Exception as e:
            code = 403 if e.__class__.__name__ == "PermissionDenied" else 400
            return Response({"detail": str(e)}, status=code)
        return Response(self.get_serializer(booking).data)


class MyOfficeHourBookingsView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        if is_student(request.user):
            qs = OfficeHourBooking.objects.filter(student=request.user)
        elif is_lecturer(request.user):
            qs = OfficeHourBooking.objects.filter(office_hour_schedule__lecturer=request.user)
        elif is_admin(request.user) or is_officer(request.user):
            qs = OfficeHourBooking.objects.all()
        else:
            return Response({"detail":"Not allowed."}, status=403)
        qs = qs.select_related("office_hour_schedule","office_hour_schedule__course","student","slot").order_by("-created_at")
        return Response(OfficeHourBookingSerializer(qs, many=True, context={"request":request}).data)
