from rest_framework.permissions import BasePermission, SAFE_METHODS


def has_role(user, codes):
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    codes = {c.upper() for c in codes}
    return user.user_roles.filter(role__code__in=codes, role__is_active=True).exists()


class IsAdminRole(BasePermission):
    def has_permission(self, request, view):
        return has_role(request.user, {"ADMIN"})


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return has_role(request.user, {"ADMIN"})


class IsOwnerOrAdmin(BasePermission):
    def has_object_permission(self, request, view, obj):
        if has_role(request.user, {"ADMIN"}):
            return True
        owner = getattr(obj, "user", None) or getattr(obj, "student", None)
        return owner == request.user
