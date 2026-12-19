from rest_framework import serializers
from .models import EventCategory, UniversityEvent, EventRegistration, EventAttendance
from .services import can_manage

class EventCategorySerializer(serializers.ModelSerializer):
    class Meta: model=EventCategory; fields=["id","name","description","is_active"]

class UniversityEventSerializer(serializers.ModelSerializer):
    category_name=serializers.CharField(source="category.name", read_only=True)
    organizer_username=serializers.CharField(source="organizer.username", read_only=True)
    registration_count=serializers.SerializerMethodField()
    is_registered=serializers.SerializerMethodField()
    class Meta:
        model=UniversityEvent
        fields=["id","title","description","category","category_name","organizer","organizer_username","campus","venue","start_datetime","end_datetime","registration_deadline","capacity","registration_required","publication_status","visibility","target_class_group","contact_information","poster","created_by","approved_by","approved_at","created_at","updated_at","registration_count","is_registered"]
        read_only_fields=["organizer","created_by","approved_by","approved_at","publication_status","created_at","updated_at","registration_count","is_registered"]
    def get_registration_count(self,obj):
        return obj.registrations.filter(registration_status=EventRegistration.Status.REGISTERED).count()
    def get_is_registered(self,obj):
        req=self.context.get("request")
        if not req or not req.user.is_authenticated: return False
        return obj.registrations.filter(user=req.user, registration_status=EventRegistration.Status.REGISTERED).exists()
    def create(self, validated_data):
        req=self.context["request"]
        if not can_manage(req.user) and not getattr(req.user,"is_authenticated",False):
            raise serializers.ValidationError("Not allowed.")
        validated_data["created_by"]=req.user
        validated_data.setdefault("organizer", req.user)
        # only admin/officer can set organizer to others
        if not can_manage(req.user):
            validated_data["organizer"]=req.user
        return super().create(validated_data)

class EventRegistrationSerializer(serializers.ModelSerializer):
    user_username=serializers.CharField(source="user.username", read_only=True)
    class Meta: model=EventRegistration; fields=["id","event","user","user_username","registration_status","registered_at","cancelled_at"]; read_only_fields=["user","registration_status","registered_at","cancelled_at"]

class EventAttendanceSerializer(serializers.ModelSerializer):
    user_username=serializers.CharField(source="user.username", read_only=True)
    class Meta: model=EventAttendance; fields=["id","event","user","user_username","status","marked_by","marked_at"]; read_only_fields=["marked_by","marked_at"]
