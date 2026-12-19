from rest_framework.permissions import BasePermission
from accounts.permissions import has_role

class IsAdminOnly(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and (has_role(request.user, {"ADMIN"}) or request.user.is_superuser))

class IsAnalyticsViewer(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and (has_role(request.user, {"ADMIN","OFFICER"}) or request.user.is_superuser))
