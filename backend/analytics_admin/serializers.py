from django.contrib.auth import get_user_model
from rest_framework import serializers
from accounts.models import Role, UserRole, StudentProfile, StaffProfile
from .models import AdminActionLog

User=get_user_model()

class AdminUserListSerializer(serializers.ModelSerializer):
    roles = serializers.SerializerMethodField()
    class Meta:
        model=User
        fields=["id","username","email","first_name","last_name","is_active","is_superuser","date_joined","last_login","roles"]
    def get_roles(self,obj):
        return list(obj.user_roles.filter(role__is_active=True).values_list("role__code", flat=True))

class AdminActionLogSerializer(serializers.ModelSerializer):
    actor_username=serializers.CharField(source="actor.username", read_only=True)
    target_username=serializers.CharField(source="target_user.username", read_only=True)
    class Meta:
        model=AdminActionLog
        fields=["id","actor","actor_username","target_user","target_username","action_type","summary","metadata","created_at"]

class RoleSummarySerializer(serializers.ModelSerializer):
    user_count=serializers.IntegerField(read_only=True)
    class Meta:
        model=Role
        fields=["id","code","name","description","is_active","user_count"]
