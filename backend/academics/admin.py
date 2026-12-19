from django.contrib import admin
from .models import (
    Campus, Faculty, Department, Programme, AcademicPeriod,
    Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment
)

for m in [Campus, Faculty, Department, Programme, AcademicPeriod, Course, ClassGroup, StudentCourseEnrolment, LecturerCourseAssignment]:
    admin.site.register(m)
