from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

from .models import Role, UserRole, StudentProfile, StaffProfile
from .serializers import (
    RoleSerializer, UserSerializer, UserCreateSerializer, MeSerializer,
    UserRoleSerializer, StudentProfileSerializer, StaffProfileSerializer
)
from .permissions import IsAdminRole

User = get_user_model()


def set_refresh_cookie(response, refresh_token):
    conf = settings.SIMPLE_JWT
    response.set_cookie(
        key=conf.get("AUTH_COOKIE", "refresh_token"),
        value=str(refresh_token),
        httponly=conf.get("AUTH_COOKIE_HTTP_ONLY", True),
        secure=conf.get("AUTH_COOKIE_SECURE", False),
        samesite=conf.get("AUTH_COOKIE_SAMESITE", "Lax"),
        path=conf.get("AUTH_COOKIE_PATH", "/api/v1/auth/"),
        max_age=int(conf["REFRESH_TOKEN_LIFETIME"].total_seconds()),
    )


def clear_refresh_cookie(response):
    conf = settings.SIMPLE_JWT
    response.delete_cookie(conf.get("AUTH_COOKIE", "refresh_token"), path=conf.get("AUTH_COOKIE_PATH", "/api/v1/auth/"))


class LoginSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["roles"] = list(user.user_roles.filter(role__is_active=True).values_list("role__code", flat=True))
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = MeSerializer(self.user).data
        return data


class LoginView(TokenObtainPairView):
    permission_classes = [AllowAny]
    serializer_class = LoginSerializer
    throttle_scope = "auth"

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as e:
            raise InvalidToken(e.args[0])
        data = serializer.validated_data
        refresh = data.pop("refresh")
        resp = Response(data, status=status.HTTP_200_OK)
        set_refresh_cookie(resp, refresh)
        return resp


class CookieTokenRefreshView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        refresh_token = request.data.get("refresh") or request.COOKIES.get(settings.SIMPLE_JWT.get("AUTH_COOKIE", "refresh_token"))
        if not refresh_token:
            return Response({"detail": "Refresh token required."}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            token = RefreshToken(refresh_token)
            data = {"access": str(token.access_token)}
            # rotation is handled by SIMPLE_JWT settings when using TokenRefreshSerializer; do manual rotation here
            if settings.SIMPLE_JWT.get("ROTATE_REFRESH_TOKENS", False):
                token.blacklist()
                user_id = token.get("user_id")
                user = User.objects.get(id=user_id)
                new_refresh = RefreshToken.for_user(user)
                # copy roles claim
                new_refresh["username"] = user.username
                new_refresh["roles"] = list(user.user_roles.filter(role__is_active=True).values_list("role__code", flat=True))
                resp = Response(data, status=status.HTTP_200_OK)
                set_refresh_cookie(resp, new_refresh)
                return resp
            return Response(data, status=status.HTTP_200_OK)
        except Exception:
            return Response({"detail": "Invalid or expired refresh token."}, status=status.HTTP_401_UNAUTHORIZED)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "auth"

    def post(self, request):
        refresh_token = request.data.get("refresh") or request.COOKIES.get(settings.SIMPLE_JWT.get("AUTH_COOKIE", "refresh_token"))
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass
        resp = Response({"detail": "Logged out."}, status=status.HTTP_200_OK)
        clear_refresh_cookie(resp)
        return resp


class MeView(generics.RetrieveAPIView):
    serializer_class = MeSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class RoleViewSet(viewsets.ModelViewSet):
    queryset = Role.objects.all().order_by("name")
    serializer_class = RoleSerializer
    permission_classes = [IsAuthenticated, IsAdminRole]


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("id")
    permission_classes = [IsAuthenticated, IsAdminRole]

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        return UserSerializer

    @action(detail=True, methods=["get", "post"], url_path="roles")
    def roles(self, request, pk=None):
        user = self.get_object()
        if request.method == "GET":
            qs = user.user_roles.select_related("role").all()
            return Response(UserRoleSerializer(qs, many=True).data)
        role_id = request.data.get("role_id")
        if not role_id:
            return Response({"detail": "role_id required."}, status=400)
        role = Role.objects.get(pk=role_id)
        obj, _ = UserRole.objects.get_or_create(user=user, role=role)
        return Response(UserRoleSerializer(obj).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path="roles/(?P<role_id>[^/.]+)")
    def remove_role(self, request, pk=None, role_id=None):
        user = self.get_object()
        ur = UserRole.objects.filter(user=user, role_id=role_id).select_related("role").first()
        if not ur:
            return Response(status=status.HTTP_204_NO_CONTENT)
        if ur.role.code == "ADMIN":
            other_admins = User.objects.filter(is_active=True).filter(Q(is_superuser=True) | Q(user_roles__role__code="ADMIN", user_roles__role__is_active=True)).exclude(pk=user.pk).distinct().count()
            if other_admins == 0:
                return Response({"detail": "Cannot remove the last administrator role."}, status=status.HTTP_400_BAD_REQUEST)
        ur.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
