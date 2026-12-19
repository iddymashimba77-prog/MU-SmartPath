import csv
import os
from io import StringIO
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import connection
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.renderers import JSONRenderer, BaseRenderer

class PassThroughRenderer(BaseRenderer):
    media_type='text/csv'
    format='csv'
    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data

from accounts.models import Role, UserRole
from accounts.serializers import UserSerializer
from .models import AdminActionLog
from .permissions import IsAdminOnly, IsAnalyticsViewer
from .serializers import AdminUserListSerializer, AdminActionLogSerializer, RoleSummarySerializer
from . import services

User=get_user_model()

def _log(actor, action_type, summary, target_user=None, metadata=None):
    AdminActionLog.objects.create(actor=actor, target_user=target_user, action_type=action_type, summary=summary[:255], metadata=metadata or {})


class OverviewAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.overview_analytics(request.query_params))

class UsersAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.user_analytics(request.query_params))

class AcademicsAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.academic_analytics(request.query_params))

class AttendanceAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.attendance_analytics(request.query_params))

class AppointmentsAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.appointment_analytics(request.query_params))

class TimetableAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.timetable_analytics(request.query_params))

class LibraryAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.library_analytics(request.query_params))

class CommunicationsAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.communications_analytics(request.query_params))

class EventsAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.events_analytics(request.query_params))

class StudyPlannerAnalyticsView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request): return Response(services.study_planner_analytics(request.query_params))


REPORT_MAP={
    "users": services.user_analytics,
    "academics": services.academic_analytics,
    "attendance": services.attendance_analytics,
    "appointments": services.appointment_analytics,
    "timetable": services.timetable_analytics,
    "library": services.library_analytics,
    "communications": services.communications_analytics,
    "events": services.events_analytics,
    "study-planner": services.study_planner_analytics,
    "overview": services.overview_analytics,
}

class ReportView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    def get(self, request):
        report_type=request.query_params.get("type","overview")
        fn=REPORT_MAP.get(report_type)
        if not fn: return Response({"detail":"Invalid report type.","allowed":sorted(REPORT_MAP.keys())}, status=400)
        return Response({"type":report_type,"filters":{k:v for k,v in request.query_params.items() if k not in ['type']}, "data":fn(request.query_params), "generated_at":timezone.now().isoformat()})


def _flatten_rows(prefix, obj, rows):
    if isinstance(obj, dict):
        # if dict of scalar metrics, emit one row
        scalar={k:v for k,v in obj.items() if not isinstance(v,(dict,list))}
        if scalar:
            row={"section":prefix}; row.update(scalar); rows.append(row)
        for k,v in obj.items():
            if isinstance(v,(dict,list)):
                _flatten_rows(f"{prefix}.{k}" if prefix else k, v, rows)
    elif isinstance(obj, list):
        for item in obj:
            if isinstance(item, dict):
                row={"section":prefix}; row.update({k:v for k,v in item.items() if not isinstance(v,(dict,list))})
                rows.append(row)
            else:
                rows.append({"section":prefix,"value":item})
    else:
        rows.append({"section":prefix,"value":obj})


class ReportExportView(APIView):
    permission_classes=[IsAuthenticated, IsAnalyticsViewer]
    renderer_classes=[JSONRenderer, PassThroughRenderer]
    def get(self, request):
        report_type=request.query_params.get("type","overview")
        fmt=request.query_params.get("format","csv").lower()
        fn=REPORT_MAP.get(report_type)
        if not fn: return Response({"detail":"Invalid report type.","allowed":sorted(REPORT_MAP.keys())}, status=400)
        if fmt != "csv": return Response({"detail":"Only csv export is supported in this batch."}, status=400)
        data=fn(request.query_params)
        rows=[]; _flatten_rows(report_type, data, rows)
        # collect columns
        cols=[]
        for r in rows:
            for k in r.keys():
                if k not in cols: cols.append(k)
        buf=StringIO(); w=csv.DictWriter(buf, fieldnames=cols or ["section","value"]); w.writeheader()
        for r in rows: w.writerow(r)
        resp=HttpResponse(buf.getvalue(), content_type='text/csv')
        resp['Content-Disposition']=f'attachment; filename="{report_type}-report.csv"'
        return resp

class AdminUserListView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request):
        qs=User.objects.all().order_by("id").prefetch_related("user_roles__role")
        p=request.query_params
        if p.get("search"):
            s=p["search"]
            qs=qs.filter(Q(username__icontains=s)|Q(email__icontains=s)|Q(first_name__icontains=s)|Q(last_name__icontains=s)|Q(student_profile__registration_number__icontains=s)|Q(staff_profile__staff_number__icontains=s)).distinct()
        if p.get("is_active") is not None:
            qs=qs.filter(is_active=str(p.get("is_active")).lower()=="true")
        if p.get("role"):
            qs=qs.filter(user_roles__role__code=p.get("role").upper(), user_roles__role__is_active=True).distinct()
        data=AdminUserListSerializer(qs[:200], many=True).data
        return Response({"count":qs.count(),"results":data})

class AdminUserDetailView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request, pk):
        user=User.objects.prefetch_related("user_roles__role").select_related("student_profile","staff_profile").filter(pk=pk).first()
        if not user: return Response({"detail":"Not found."}, status=404)
        data=UserSerializer(user).data
        # safe profile inspection
        sp=getattr(user,'student_profile',None); st=getattr(user,'staff_profile',None)
        data["student_profile_detail"] = {"registration_number":sp.registration_number,"programme_id":sp.programme_id,"class_group_id":sp.class_group_id,"status":sp.status} if sp else None
        data["staff_profile_detail"] = {"staff_number":st.staff_number,"department_id":st.department_id,"status":st.status} if st else None
        data["date_joined"]=user.date_joined; data["last_login"]=user.last_login
        return Response(data)

class AdminUserActivationView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def post(self, request, pk):
        user=User.objects.filter(pk=pk).first()
        if not user: return Response({"detail":"Not found."}, status=404)
        is_active=request.data.get("is_active")
        if is_active is None: return Response({"detail":"is_active is required."}, status=400)
        is_active=bool(is_active)
        # prevent deactivating last active admin/superuser
        if user.is_active and not is_active:
            if user.is_superuser or UserRole.objects.filter(user=user, role__code="ADMIN", role__is_active=True).exists():
                other_admins=User.objects.filter(is_active=True).filter(Q(is_superuser=True)|Q(user_roles__role__code="ADMIN", user_roles__role__is_active=True)).exclude(pk=user.pk).distinct().count()
                if other_admins == 0:
                    return Response({"detail":"Cannot deactivate the last active administrator account."}, status=400)
        if user.pk == request.user.pk and not is_active:
            return Response({"detail":"Cannot deactivate your own account."}, status=400)
        old=user.is_active
        user.is_active=is_active
        user.save(update_fields=["is_active"])
        _log(request.user, AdminActionLog.ActionType.USER_ACTIVATED if is_active else AdminActionLog.ActionType.USER_DEACTIVATED,
             f"{'Activated' if is_active else 'Deactivated'} user {user.username}", target_user=user, metadata={"previous":old,"new":is_active})
        return Response({"id":user.id,"username":user.username,"is_active":user.is_active})

class AdminUserRolesView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request, pk):
        user=User.objects.filter(pk=pk).first()
        if not user: return Response({"detail":"Not found."}, status=404)
        roles=UserRole.objects.filter(user=user).select_related("role")
        return Response([{"id":ur.id,"role_id":ur.role_id,"code":ur.role.code,"name":ur.role.name,"assigned_at":ur.assigned_at} for ur in roles])
    def post(self, request, pk):
        user=User.objects.filter(pk=pk).first()
        if not user: return Response({"detail":"Not found."}, status=404)
        role_id=request.data.get("role_id")
        if not role_id: return Response({"detail":"role_id required."}, status=400)
        role=Role.objects.filter(pk=role_id, is_active=True).first()
        if not role: return Response({"detail":"Role not found."}, status=404)
        obj, created = UserRole.objects.get_or_create(user=user, role=role)
        if created:
            _log(request.user, AdminActionLog.ActionType.ROLE_ASSIGNED, f"Assigned role {role.code} to {user.username}", target_user=user, metadata={"role":role.code})
        return Response({"id":obj.id,"role":role.code,"created":created}, status=201 if created else 200)

class AdminUserRoleRemoveView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def delete(self, request, pk, role_id):
        user=User.objects.filter(pk=pk).first()
        if not user: return Response({"detail":"Not found."}, status=404)
        ur=UserRole.objects.filter(user=user, role_id=role_id).select_related("role").first()
        if not ur: return Response(status=204)
        # prevent removing last admin role
        if ur.role.code == "ADMIN":
            other_admins=User.objects.filter(is_active=True).filter(Q(is_superuser=True)|Q(user_roles__role__code="ADMIN", user_roles__role__is_active=True)).exclude(pk=user.pk).distinct().count()
            if other_admins == 0 and not User.objects.filter(is_active=True,is_superuser=True).exclude(pk=user.pk).exists():
                # if this user is only admin (no other superuser/admin)
                # also consider if user itself is superuser; removing ADMIN role may still leave superuser, but be conservative
                if not (user.is_superuser and User.objects.filter(is_active=True,is_superuser=True).exclude(pk=user.pk).exists()):
                    # check if any other admin exists at all
                    pass
            other_admins_total=User.objects.filter(is_active=True).filter(Q(is_superuser=True)|Q(user_roles__role__code="ADMIN", user_roles__role__is_active=True)).exclude(pk=user.pk).distinct().count()
            if other_admins_total == 0:
                return Response({"detail":"Cannot remove the last administrator role."}, status=400)
        code=ur.role.code
        ur.delete()
        _log(request.user, AdminActionLog.ActionType.ROLE_REMOVED, f"Removed role {code} from {user.username}", target_user=user, metadata={"role":code})
        return Response(status=204)

class AdminRoleListView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request):
        qs=Role.objects.all().annotate(user_count=Count("user_assignments", distinct=True)).order_by("name")
        return Response(RoleSummarySerializer(qs, many=True).data)

class AdminActivityView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request):
        logs=AdminActionLog.objects.select_related("actor","target_user").all()[:200]
        pending={
            "pending_requests": services._get_model('requests_management','Request').objects.filter(status__in=['SUBMITTED_TO_CR','SUBMITTED','CR_REVIEW','FORWARDED_TO_OFFICER','FORWARDED']).count() if services._get_model('requests_management','Request') else 0,
            "pending_library_approvals": services._get_model('library','LearningMaterial').objects.filter(status='PENDING_APPROVAL').count() if services._get_model('library','LearningMaterial') else 0,
            "pending_regulation_reviews": services._get_model('regulations','RegulationDocument').objects.filter(publication_status='PENDING_APPROVAL').count() if services._get_model('regulations','RegulationDocument') else 0,
            "failed_notifications": services._get_model('notifications','NotificationDeliveryLog').objects.filter(status='FAILED').count() if services._get_model('notifications','NotificationDeliveryLog') else 0,
        }
        recent_notifications=[]
        N=services._get_model('notifications','Notification')
        if N:
            recent_notifications=list(N.objects.order_by('-created_at').values('id','category','delivery_channel','delivery_status','created_at')[:10])
        return Response({"recent_admin_actions":AdminActionLogSerializer(logs,many=True).data, "pending_items":pending, "recent_notifications":recent_notifications})

class AdminAcademicOverviewView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request):
        return Response(services.academic_analytics(request.query_params))

class HealthView(APIView):
    permission_classes=[AllowAny]
    authentication_classes=[]
    def get(self, request):
        # minimal, no secrets
        ok=True
        db_ok=False
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ok=True
        except Exception:
            ok=False
        return Response({"status":"ok" if ok and db_ok else "degraded","database": "ok" if db_ok else "error"}, status=200 if ok and db_ok else 503)

class AdminHealthView(APIView):
    permission_classes=[IsAuthenticated, IsAdminOnly]
    def get(self, request):
        db_ok=False
        db_vendor=connection.vendor
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            db_ok=True
        except Exception:
            db_ok=False
        # migration status
        migration_ok=False
        pending_migrations=None
        try:
            from django.db.migrations.executor import MigrationExecutor
            executor=MigrationExecutor(connection)
            plan=executor.migration_plan(executor.loader.graph.leaf_nodes())
            pending_migrations=len(plan)
            migration_ok = pending_migrations == 0
        except Exception:
            pending_migrations=None
        # storage/media
        media_ok=False
        try:
            media_root=getattr(settings,'MEDIA_ROOT',None)
            media_ok=bool(media_root) and os.path.exists(media_root)
        except Exception:
            media_ok=False
        # notification provider config status (no secrets)
        email_backend=getattr(settings,'EMAIL_BACKEND','')
        return Response({
            "status":"ok" if db_ok else "degraded",
            "application": {"debug": bool(getattr(settings,'DEBUG',False)), "timezone": str(getattr(settings,'TIME_ZONE',''))},
            "database": {"ok": db_ok, "vendor": db_vendor},
            "migrations": {"ok": migration_ok, "pending": pending_migrations},
            "media": {"media_root_exists": media_ok},
            "notifications": {
                "email_backend_configured": bool(email_backend) and ('console' not in email_backend.lower() and 'locmem' not in email_backend.lower()),
                "web_push_configured": bool(getattr(settings,'WEB_PUSH_VAPID_PUBLIC_KEY','')),
                "sms_configured": bool(getattr(settings,'SMS_PROVIDER','')),
            },
            "background_worker": {"configured": False, "detail":"No Celery/Redis worker configured; async jobs not claimed."},
            "checked_at": timezone.now().isoformat(),
        })
