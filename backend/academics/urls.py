from rest_framework.routers import DefaultRouter
from .views import (
    CampusViewSet, FacultyViewSet, DepartmentViewSet, ProgrammeViewSet,
    AcademicPeriodViewSet, CourseViewSet, ClassGroupViewSet,
    StudentCourseEnrolmentViewSet, LecturerCourseAssignmentViewSet
)

router = DefaultRouter()
router.register(r"campuses", CampusViewSet, basename="campus")
router.register(r"faculties", FacultyViewSet, basename="faculty")
router.register(r"departments", DepartmentViewSet, basename="department")
router.register(r"programmes", ProgrammeViewSet, basename="programme")
router.register(r"academic-periods", AcademicPeriodViewSet, basename="academicperiod")
router.register(r"courses", CourseViewSet, basename="course")
router.register(r"class-groups", ClassGroupViewSet, basename="classgroup")
router.register(r"enrolments", StudentCourseEnrolmentViewSet, basename="enrolment")
router.register(r"lecturer-assignments", LecturerCourseAssignmentViewSet, basename="lecturerassignment")

urlpatterns = router.urls
