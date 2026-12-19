from rest_framework import serializers
from .models import AnnouncementCategory, Announcement, AnnouncementAttachment, AnnouncementHistory, AnnouncementReadReceipt
from .services import validate_attachment, can_manage

class AnnouncementCategorySerializer(serializers.ModelSerializer):
    class Meta: model=AnnouncementCategory; fields=["id","name","description","is_active"]

class AnnouncementAttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model=AnnouncementAttachment
        fields=["id","announcement","file","original_filename","file_type","file_size","uploaded_by","uploaded_at"]
        read_only_fields=["original_filename","file_type","file_size","uploaded_by","uploaded_at","announcement"]

class AnnouncementHistorySerializer(serializers.ModelSerializer):
    actor_username=serializers.CharField(source="actor.username", read_only=True)
    class Meta: model=AnnouncementHistory; fields=["id","action","previous_status","new_status","reason","actor","actor_username","created_at"]

class AnnouncementSerializer(serializers.ModelSerializer):
    category_name=serializers.CharField(source="category.name", read_only=True)
    created_by_username=serializers.CharField(source="created_by.username", read_only=True)
    attachments=AnnouncementAttachmentSerializer(many=True, read_only=True)
    history=AnnouncementHistorySerializer(many=True, read_only=True)
    is_read=serializers.SerializerMethodField()
    class Meta:
        model=Announcement
        fields=["id","title","content","category","category_name","priority","target_audience","target_class_group","publication_status","publish_at","expiry_at","is_pinned","created_by","created_by_username","approved_by","published_at","created_at","updated_at","attachments","history","is_read"]
        read_only_fields=["created_by","approved_by","published_at","publication_status","created_at","updated_at","attachments","history","is_read"]
    def get_is_read(self,obj):
        req=self.context.get("request")
        if not req or not req.user.is_authenticated: return False
        return obj.read_receipts.filter(user=req.user).exists()
    def create(self, validated_data):
        req=self.context["request"]
        if not can_manage(req.user): raise serializers.ValidationError("Not allowed.")
        validated_data["created_by"]=req.user
        return super().create(validated_data)
