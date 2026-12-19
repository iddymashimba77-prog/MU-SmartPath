from django.urls import path
from .views import (
    AdminUserListView, AdminUserDetailView, AdminUserActivationView, AdminUserRolesView, AdminUserRoleRemoveView,
    AdminRoleListView, AdminActivityView, AdminAcademicOverviewView, HealthView, AdminHealthView
)

urlpatterns = [
    path("users/", AdminUserListView.as_view()),
    path("users/<int:pk>/", AdminUserDetailView.as_view()),
    path("users/<int:pk>/activation/", AdminUserActivationView.as_view()),
    path("users/<int:pk>/roles/", AdminUserRolesView.as_view()),
    path("users/<int:pk>/roles/<int:role_id>/", AdminUserRoleRemoveView.as_view()),
    path("roles/", AdminRoleListView.as_view()),
    path("activity/", AdminActivityView.as_view()),
    path("academic-overview/", AdminAcademicOverviewView.as_view()),
    path("health/", HealthView.as_view()),
    path("health/details/", AdminHealthView.as_view()),
]
