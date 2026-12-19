from django.contrib import admin
from .models import Notification, NotificationDeliveryLog, WebPushSubscription

@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("id","recipient","title","category","is_read","delivery_channel","delivery_status","created_at")
    list_filter = ("category","is_read","delivery_channel","delivery_status")
    search_fields = ("recipient__username","title","message")
    readonly_fields = ("created_at","read_at")

@admin.register(NotificationDeliveryLog)
class NotificationDeliveryLogAdmin(admin.ModelAdmin):
    list_display = ("id","notification","channel","status","provider","attempted_at")
    list_filter = ("channel","status")
    readonly_fields = ("attempted_at",)

@admin.register(WebPushSubscription)
class WebPushSubscriptionAdmin(admin.ModelAdmin):
    list_display = ("id","user","is_active","created_at")
    list_filter = ("is_active",)
