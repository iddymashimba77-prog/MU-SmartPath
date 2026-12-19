from django.db.models import Q
import os
from django.shortcuts import get_object_or_404
from django.http import FileResponse, Http404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import RegulationCategory, RegulationDocument, RegulationClause, RegulationBookmark
from .serializers import RegulationCategorySerializer, RegulationDocumentSerializer, RegulationClauseSerializer, RegulationBookmarkSerializer
from .services import ensure_default_categories, is_admin, is_officer, can_manage_regs, can_review_regs, submit_doc, review_doc, publish_doc, withdraw_doc


class RegulationCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = RegulationCategorySerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        ensure_default_categories()
        qs = RegulationCategory.objects.all()
        if not can_manage_regs(self.request.user): qs = qs.filter(is_active=True)
        return qs
    def create(self, request, *args, **kwargs):
        if not can_manage_regs(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*args,**kwargs)


class RegulationDocumentViewSet(viewsets.ModelViewSet):
    serializer_class = RegulationDocumentSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        ensure_default_categories()
        qs = RegulationDocument.objects.select_related("category","uploaded_by","approved_by").prefetch_related("history","clauses").all()
        p = self.request.query_params
        if p.get("category"): qs = qs.filter(category_id=p.get("category"))
        if p.get("status") and can_manage_regs(self.request.user): qs = qs.filter(publication_status=p.get("status"))
        if p.get("search"):
            s=p.get("search"); qs=qs.filter(Q(title__icontains=s)|Q(document_code__icontains=s)|Q(description__icontains=s)|Q(clauses__clause_number__icontains=s)|Q(clauses__heading__icontains=s)|Q(clauses__content__icontains=s)).distinct()
        if can_manage_regs(self.request.user): return qs
        return qs.filter(publication_status=RegulationDocument.Status.PUBLISHED)

    def create(self, request, *args, **kwargs):
        if not can_manage_regs(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*args,**kwargs)
    def update(self, request, *args, **kwargs):
        if not can_manage_regs(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().update(request,*args,**kwargs)
    def partial_update(self, request, *args, **kwargs):
        if not can_manage_regs(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().partial_update(request,*args,**kwargs)

    @action(detail=True, methods=["post"], url_path="submit")
    def submit(self, request, pk=None):
        doc=self.get_object()
        try: submit_doc(doc, request.user)
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(doc).data)
    @action(detail=True, methods=["post"], url_path="review")
    def review(self, request, pk=None):
        doc=self.get_object(); approve=str(request.data.get("approve")).lower() in ("1","true","yes")
        try: review_doc(doc, request.user, approve=approve, reason=request.data.get("reason",""))
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(doc).data)
    @action(detail=True, methods=["post"], url_path="publish")
    def publish(self, request, pk=None):
        doc=self.get_object()
        try: publish_doc(doc, request.user)
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(doc).data)
    @action(detail=True, methods=["post"], url_path="withdraw")
    def withdraw(self, request, pk=None):
        doc=self.get_object()
        try: withdraw_doc(doc, request.user, reason=request.data.get("reason",""))
        except Exception as e: return Response({"detail":str(e)}, status=403 if e.__class__.__name__=="PermissionDenied" else 400)
        return Response(self.get_serializer(doc).data)

    @action(detail=True, methods=["get","post"], url_path="clauses")
    def clauses(self, request, pk=None):
        doc=self.get_object()
        if request.method=="GET":
            qs = doc.clauses.all()
            return Response(RegulationClauseSerializer(qs, many=True).data)
        if not can_manage_regs(request.user): return Response({"detail":"Not allowed."}, status=403)
        ser = RegulationClauseSerializer(data={**request.data, "regulation_document": doc.id})
        ser.is_valid(raise_exception=True); ser.save(); return Response(ser.data, status=201)


class RegulationClauseViewSet(viewsets.ModelViewSet):
    serializer_class = RegulationClauseSerializer
    permission_classes = [IsAuthenticated]
    def get_queryset(self):
        qs = RegulationClause.objects.select_related("regulation_document").all()
        if not can_manage_regs(self.request.user): qs = qs.filter(regulation_document__publication_status=RegulationDocument.Status.PUBLISHED)
        doc=self.request.query_params.get("document")
        if doc: qs=qs.filter(regulation_document_id=doc)
        s=self.request.query_params.get("search")
        if s: qs=qs.filter(Q(clause_number__icontains=s)|Q(heading__icontains=s)|Q(content__icontains=s)|Q(regulation_document__title__icontains=s))
        return qs
    def create(self, request, *args, **kwargs):
        if not can_manage_regs(request.user): return Response({"detail":"Not allowed."}, status=403)
        return super().create(request,*args,**kwargs)


class RegulationBookmarkViewSet(viewsets.ModelViewSet):
    serializer_class = RegulationBookmarkSerializer
    permission_classes = [IsAuthenticated]
    http_method_names=["get","post","delete","head","options"]
    def get_queryset(self): return RegulationBookmark.objects.filter(user=self.request.user).select_related("document","clause")
    def perform_create(self, serializer):
        doc = serializer.validated_data["document"]
        if doc.publication_status != RegulationDocument.Status.PUBLISHED and not can_manage_regs(self.request.user):
            raise PermissionError("Not allowed")
        serializer.save(user=self.request.user)
    def create(self, request, *args, **kwargs):
        try: return super().create(request,*args,**kwargs)
        except Exception as e: return Response({"detail":str(e)}, status=400)


class RegulationDailyView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        qs = RegulationClause.objects.select_related("regulation_document").filter(regulation_document__publication_status=RegulationDocument.Status.PUBLISHED)
        featured = qs.filter(regulation_document__is_featured=True).order_by("display_order","id").first()
        obj = featured or qs.order_by("regulation_document_id","display_order","id").first()
        if not obj: return Response({"detail":"No published regulation clauses available."}, status=404)
        return Response({
            "document_id": obj.regulation_document_id,
            "document_title": obj.regulation_document.title,
            "document_code": obj.regulation_document.document_code,
            "clause_id": obj.id,
            "clause_number": obj.clause_number,
            "heading": obj.heading,
            "excerpt": obj.content[:400],
            "effective_date": obj.regulation_document.effective_date,
            "version_number": obj.regulation_document.version_number,
        })


class RegulationDocumentDownloadView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request, pk):
        doc = get_object_or_404(RegulationDocument, pk=pk)
        if doc.publication_status != RegulationDocument.Status.PUBLISHED and not can_manage_regs(request.user):
            return Response({"detail":"Not allowed."}, status=403)
        if not doc.document_file: raise Http404
        return FileResponse(doc.document_file.open("rb"), as_attachment=True, filename=doc.original_filename or os.path.basename(doc.document_file.name))
