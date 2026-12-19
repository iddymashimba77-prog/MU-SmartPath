import os
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AnnouncementCategory, Announcement, AnnouncementAttachment
from .serializers import AnnouncementCategorySerializer, AnnouncementSerializer, AnnouncementAttachmentSerializer
from .services import ensure_default_categories, visible_announcements_qs, can_manage, submit_announcement, approve_announcement, publish_announcement, archive_announcement, validate_attachment, mark_read


class AnnouncementCategoryViewSet(viewsets.ModelViewSet):
    serializer_class=AnnouncementCategorySerializer
    permission_classes=[IsAuthenticated]
    def get_queryset(self):
        ensure_default_categories(); qs=AnnouncementCategory.objects.all();
        if not can_manage(self.request.user): qs=qs.filter(is_active=True)
        return qs
    def create(self, request,*a,**k):
        if not can_manage(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*a,**k)

class AnnouncementViewSet(viewsets.ModelViewSet):
    serializer_class=AnnouncementSerializer
    permission_classes=[IsAuthenticated]
    def get_queryset(self):
        qs=visible_announcements_qs(self.request.user)
        p=self.request.query_params
        if p.get("category"): qs=qs.filter(category_id=p["category"])
        if p.get("status") and can_manage(self.request.user): qs=qs.filter(publication_status=p["status"])
        if p.get("priority"): qs=qs.filter(priority=p["priority"])
        if p.get("search"): s=p["search"]; qs=qs.filter(title__icontains=s)
        return qs
    def create(self, request,*a,**k):
        if not can_manage(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*a,**k)
    def update(self, request,*a,**k):
        if not can_manage(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().update(request,*a,**k)

    def _act(self, fn, request):
        obj=self.get_object()
        try: fn(obj, request.user)
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"]) 
    def submit(self, request, pk=None): return self._act(submit_announcement, request)
    @action(detail=True, methods=["post"]) 
    def review(self, request, pk=None):
        obj=self.get_object(); approve=str(request.data.get("approve")).lower() in ("1","true","yes")
        try: approve_announcement(obj, request.user, approve=approve, reason=request.data.get("reason",""))
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(obj).data)
    @action(detail=True, methods=["post"]) 
    def publish(self, request, pk=None): return self._act(publish_announcement, request)
    @action(detail=True, methods=["post"]) 
    def archive(self, request, pk=None):
        obj=self.get_object()
        try: archive_announcement(obj, request.user, reason=request.data.get("reason",""))
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"], url_path="read")
    def read(self, request, pk=None):
        ann=self.get_object(); mark_read(ann, request.user); return Response({"status":"ok"})

    @action(detail=True, methods=["post"], url_path="attachments")
    def upload_attachment(self, request, pk=None):
        ann=self.get_object()
        if not can_manage(request.user): return Response({"detail":"Not allowed."}, status=403)
        f=request.FILES.get("file")
        if not f: return Response({"detail":"No file."}, status=400)
        try: ext=validate_attachment(f)
        except Exception as e: return Response({"detail":str(e)}, status=400)
        att=AnnouncementAttachment.objects.create(announcement=ann, file=f, original_filename=f.name, file_type=getattr(f,'content_type','') or 'application/octet-stream', file_size=f.size, uploaded_by=request.user)
        return Response(AnnouncementAttachmentSerializer(att).data, status=201)


class AnnouncementAttachmentDownloadView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self, request, pk):
        att=get_object_or_404(AnnouncementAttachment.objects.select_related("announcement"), pk=pk)
        ann=att.announcement
        # visibility: managers or visible published
        if not can_manage(request.user):
            if not visible_announcements_qs(request.user).filter(pk=ann.pk).exists():
                return Response({"detail":"Not allowed."}, status=403)
        if not att.file: raise Http404
        return FileResponse(att.file.open("rb"), as_attachment=True, filename=att.original_filename or os.path.basename(att.file.name))
