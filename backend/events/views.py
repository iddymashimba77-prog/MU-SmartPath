from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from .models import EventCategory, UniversityEvent, EventRegistration, EventAttendance
from .serializers import EventCategorySerializer, UniversityEventSerializer, EventRegistrationSerializer, EventAttendanceSerializer
from .services import ensure_default_event_categories, visible_events_qs, can_manage, submit_event, review_event, publish_event, cancel_event, complete_event, register_for_event, cancel_registration


class EventCategoryViewSet(viewsets.ModelViewSet):
    serializer_class=EventCategorySerializer
    permission_classes=[IsAuthenticated]
    def get_queryset(self):
        ensure_default_event_categories(); qs=EventCategory.objects.all();
        if not can_manage(self.request.user): qs=qs.filter(is_active=True)
        return qs
    def create(self, request,*a,**k):
        if not can_manage(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*a,**k)


class UniversityEventViewSet(viewsets.ModelViewSet):
    serializer_class=UniversityEventSerializer
    permission_classes=[IsAuthenticated]
    def get_queryset(self):
        ensure_default_event_categories()
        qs=visible_events_qs(self.request.user)
        p=self.request.query_params
        if p.get("category"): qs=qs.filter(category_id=p["category"])
        if p.get("campus"): qs=qs.filter(campus_id=p["campus"])
        if p.get("status") and can_manage(self.request.user): qs=qs.filter(publication_status=p["status"])
        if p.get("search"): s=p["search"]; qs=qs.filter(title__icontains=s)
        if p.get("from"): qs=qs.filter(start_datetime__gte=p["from"])
        if p.get("to"): qs=qs.filter(start_datetime__lte=p["to"])
        if p.get("upcoming")=="true": qs=qs.filter(end_datetime__gte=timezone.now())
        return qs.order_by("start_datetime")
    def create(self, request,*a,**k):
        if not (can_manage(request.user) or request.user.is_authenticated): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*a,**k)
    def update(self, request,*a,**k):
        obj=self.get_object()
        if not (can_manage(request.user) or obj.created_by_id==request.user.id): return Response({"detail":"Not allowed."}, status=403)
        return super().update(request,*a,**k)
    def partial_update(self, request,*a,**k):
        obj=self.get_object()
        if not (can_manage(request.user) or obj.created_by_id==request.user.id): return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request,*a,**k)

    def _act(self, request, pk, fn, **kw):
        obj=self.get_object()
        try: fn(obj, request.user, **kw)
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"]) 
    def submit(self, request, pk=None): return self._act(request,pk,submit_event)
    @action(detail=True, methods=["post"]) 
    def review(self, request, pk=None): return self._act(request,pk,review_event, approve=str(request.data.get("approve")).lower() in ("1","true","yes"), reason=request.data.get("reason",""))
    @action(detail=True, methods=["post"]) 
    def publish(self, request, pk=None): return self._act(request,pk,publish_event)
    @action(detail=True, methods=["post"]) 
    def cancel(self, request, pk=None): return self._act(request,pk,cancel_event, reason=request.data.get("reason",""))
    @action(detail=True, methods=["post"]) 
    def complete(self, request, pk=None): return self._act(request,pk,complete_event)

    @action(detail=True, methods=["post"], url_path="register")
    def register(self, request, pk=None):
        event=self.get_object()
        try: reg=register_for_event(event, request.user)
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(EventRegistrationSerializer(reg).data, status=201)

    @action(detail=True, methods=["post"], url_path="cancel-registration")
    def cancel_registration_action(self, request, pk=None):
        event=self.get_object()
        try: reg=cancel_registration(event, request.user)
        except Exception as e: return Response({"detail":str(e)}, status=400)
        return Response(EventRegistrationSerializer(reg).data)

    @action(detail=True, methods=["get"], url_path="registrations")
    def registrations(self, request, pk=None):
        event=self.get_object()
        if not (can_manage(request.user) or event.organizer_id==request.user.id): return Response({"detail":"Not allowed."}, status=403)
        qs=event.registrations.select_related("user").all(); return Response(EventRegistrationSerializer(qs,many=True).data)

    @action(detail=True, methods=["post"], url_path="attendance")
    def mark_attendance(self, request, pk=None):
        event=self.get_object()
        if not (can_manage(request.user) or event.organizer_id==request.user.id): return Response({"detail":"Not allowed."}, status=403)
        items=request.data if isinstance(request.data, list) else request.data.get("items",[])
        out=[]
        for item in items:
            uid=item.get("user"); st=item.get("status", EventAttendance.Status.PRESENT)
            obj, _=EventAttendance.objects.update_or_create(event=event, user_id=uid, defaults={"status":st, "marked_by":request.user})
            out.append(obj)
        return Response(EventAttendanceSerializer(out,many=True).data)

    @action(detail=False, methods=["get"], url_path="my-registrations")
    def my_registrations(self, request):
        qs=EventRegistration.objects.filter(user=request.user).select_related("event")
        return Response(EventRegistrationSerializer(qs,many=True).data)
