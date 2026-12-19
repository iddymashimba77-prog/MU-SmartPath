from django.db.models import Q
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from accounts.permissions import IsAdminOrReadOnly, has_role
from .models import (
    Campus, Faculty, Department, Programme, AcademicPeriod,
    Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
)
from .serializers import (
    CampusSerializer, FacultySerializer, DepartmentSerializer, ProgrammeSerializer,
    AcademicPeriodSerializer, CourseSerializer, ClassGroupSerializer,
    StudentCourseEnrolmentSerializer, LecturerCourseAssignmentSerializer
)


def _bool(v):
    if v is None: return None
    return str(v).lower() in ("1","true","yes")


class BaseAcademicViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]


class CampusViewSet(BaseAcademicViewSet):
    queryset = Campus.objects.all()
    serializer_class = CampusSerializer


class FacultyViewSet(BaseAcademicViewSet):
    serializer_class = FacultySerializer
    def get_queryset(self):
        qs = Faculty.objects.select_related("campus").all()
        campus = self.request.query_params.get("campus")
        is_active = _bool(self.request.query_params.get("is_active"))
        search = self.request.query_params.get("search")
        if campus: qs = qs.filter(campus_id=campus)
        if is_active is not None: qs = qs.filter(is_active=is_active)
        if search: qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs


class DepartmentViewSet(BaseAcademicViewSet):
    serializer_class = DepartmentSerializer
    def get_queryset(self):
        qs = Department.objects.select_related("faculty", "faculty__campus").all()
        faculty = self.request.query_params.get("faculty")
        is_active = _bool(self.request.query_params.get("is_active"))
        search = self.request.query_params.get("search")
        if faculty: qs = qs.filter(faculty_id=faculty)
        if is_active is not None: qs = qs.filter(is_active=is_active)
        if search: qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs


class ProgrammeViewSet(BaseAcademicViewSet):
    serializer_class = ProgrammeSerializer
    def get_queryset(self):
        qs = Programme.objects.select_related("department").all()
        department = self.request.query_params.get("department")
        is_active = _bool(self.request.query_params.get("is_active"))
        search = self.request.query_params.get("search")
        if department: qs = qs.filter(department_id=department)
        if is_active is not None: qs = qs.filter(is_active=is_active)
        if search: qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs


class AcademicPeriodViewSet(BaseAcademicViewSet):
    serializer_class = AcademicPeriodSerializer
    def get_queryset(self):
        qs = AcademicPeriod.objects.all()
        for f in ["is_current","is_active","academic_year","period_type"]:
            v = self.request.query_params.get(f)
            if v is None: continue
            if f in ("is_current","is_active"): qs = qs.filter(**{f: _bool(v)})
            else: qs = qs.filter(**{f: v})
        return qs


class CourseViewSet(BaseAcademicViewSet):
    serializer_class = CourseSerializer
    def get_queryset(self):
        qs = Course.objects.select_related("department").all()
        department = self.request.query_params.get("department")
        is_active = _bool(self.request.query_params.get("is_active"))
        search = self.request.query_params.get("search")
        if department: qs = qs.filter(department_id=department)
        if is_active is not None: qs = qs.filter(is_active=is_active)
        if search: qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs


class ClassGroupViewSet(BaseAcademicViewSet):
    serializer_class = ClassGroupSerializer
    def get_queryset(self):
        qs = ClassGroup.objects.select_related("programme", "academic_period").all()
        for f in ["programme","academic_period","year_of_study"]:
            v = self.request.query_params.get(f)
            if v: qs = qs.filter(**{f + "_id" if f!="year_of_study" else f: v})
        is_active = _bool(self.request.query_params.get("is_active"))
        if is_active is not None: qs = qs.filter(is_active=is_active)
        search = self.request.query_params.get("search")
        if search: qs = qs.filter(Q(name__icontains=search) | Q(group_code__icontains=search))
        return qs


class StudentCourseEnrolmentViewSet(BaseAcademicViewSet):
    serializer_class = StudentCourseEnrolmentSerializer
    def get_queryset(self):
        qs = StudentCourseEnrolment.objects.select_related("student", "course", "academic_period", "class_group").all()
        user = self.request.user
        if not has_role(user, {"ADMIN", "LECTURER", "OFFICER"}):
            qs = qs.filter(student=user)
        for f in ["student","course","academic_period","class_group"]:
            v = self.request.query_params.get(f)
            if v: qs = qs.filter(**{f+"_id": v})
        is_active = _bool(self.request.query_params.get("is_active"))
        if is_active is not None: qs = qs.filter(is_active=is_active)
        return qs


class LecturerCourseAssignmentViewSet(BaseAcademicViewSet):
    serializer_class = LecturerCourseAssignmentSerializer
    def get_queryset(self):
        qs = LecturerCourseAssignment.objects.select_related("lecturer", "course", "academic_period", "class_group").all()
        user = self.request.user
        if has_role(user, {"ADMIN", "OFFICER"}):
            pass
        elif has_role(user, {"LECTURER"}):
            qs = qs.filter(lecturer=user)
        else:
            return qs.none()
        for f in ["lecturer","course","academic_period","class_group"]:
            v = self.request.query_params.get(f)
            if v: qs = qs.filter(**{f+"_id": v})
        is_active = _bool(self.request.query_params.get("is_active"))
        if is_active is not None: qs = qs.filter(is_active=is_active)
        return qs
