from rest_framework import serializers
from .models import Notification, WebPushSubscription


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id","title","message","notification_type","category","related_object_type","related_object_id",
            "is_read","read_at","delivery_channel","delivery_status","retry_count","metadata","created_at"
        ]
        read_only_fields = fields


class WebPushSubscriptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebPushSubscription
        fields = ["id","endpoint","p256dh","auth","user_agent","is_active","created_at"]
        read_only_fields = ["id","is_active","created_at"]

    def create(self, validated_data):
        user = self.context["request"].user
        obj, _ = WebPushSubscription.objects.update_or_create(
            endpoint=validated_data["endpoint"],
            defaults={**validated_data, "user": user, "is_active": True}
        )
        return obj
