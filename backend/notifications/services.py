import logging
from django.db import transaction
from django.utils import timezone
from django.conf import settings
from .models import Notification, NotificationDeliveryLog

logger = logging.getLogger(__name__)


class DeliveryProvider:
    name = "base"
    def send(self, notification):
        raise NotImplementedError


class InAppProvider(DeliveryProvider):
    name = "in_app"
    def send(self, notification):
        # already persisted; in-app is available on fetch
        return True, "Stored for in-app delivery"


class EmailProvider(DeliveryProvider):
    name = "email"
    def send(self, notification):
        backend = getattr(settings, "EMAIL_BACKEND", "")
        # only attempt if explicitly configured to non-console? still safe to try; but report honestly
        if "console" in backend.lower() or "locmem" in backend.lower() or not backend:
            return False, f"Email provider not configured for real delivery (backend={backend})."
        from django.core.mail import send_mail
        recipient = getattr(notification.recipient, "email", "")
        if not recipient:
            return False, "Recipient has no email address."
        send_mail(notification.title, notification.message, getattr(settings, "DEFAULT_FROM_EMAIL", None), [recipient], fail_silently=False)
        return True, "Email sent"


class SMSProvider(DeliveryProvider):
    name = "sms"
    def send(self, notification):
        # No provider configured in project; abstraction only
        provider = getattr(settings, "SMS_PROVIDER", "")
        if not provider:
            return False, "SMS provider not configured."
        return False, "SMS provider adapter not implemented."


class WebPushProvider(DeliveryProvider):
    name = "web_push"
    def send(self, notification):
        # Requires browser subscription + push keys; store-ready but no external push without config
        vapid = getattr(settings, "WEB_PUSH_VAPID_PUBLIC_KEY", "")
        if not vapid:
            return False, "Web push not configured (missing VAPID keys)."
        return False, "Web push sending not configured in this environment."


PROVIDERS = {
    Notification.Channel.IN_APP: InAppProvider(),
    Notification.Channel.EMAIL: EmailProvider(),
    Notification.Channel.SMS: SMSProvider(),
    Notification.Channel.WEB_PUSH: WebPushProvider(),
}


def _deliver(notification):
    provider = PROVIDERS.get(notification.delivery_channel, InAppProvider())
    try:
        ok, detail = provider.send(notification)
    except Exception as e:
        ok, detail = False, str(e)
    status = Notification.DeliveryStatus.SENT if ok else (Notification.DeliveryStatus.FAILED if notification.delivery_channel != Notification.Channel.IN_APP else Notification.DeliveryStatus.SENT)
    # in-app failures should not happen; keep SENT for stored in-app
    if notification.delivery_channel == Notification.Channel.IN_APP:
        status = Notification.DeliveryStatus.SENT
        ok = True
    notification.delivery_status = status
    if not ok:
        notification.retry_count = (notification.retry_count or 0) + 1
    notification.save(update_fields=["delivery_status", "retry_count"])
    NotificationDeliveryLog.objects.create(
        notification=notification, channel=notification.delivery_channel, status=notification.delivery_status,
        provider=provider.name, detail=detail[:1000]
    )
    return ok


def create_notification(*, recipient, title, message, category=Notification.Category.SYSTEM, notification_type="GENERAL",
                        related_object_type="", related_object_id="", event_key="", delivery_channel=Notification.Channel.IN_APP, metadata=None):
    if not recipient or not getattr(recipient, "id", None):
        return None
    metadata = metadata or {}
    if event_key:
        existing = Notification.objects.filter(recipient=recipient, event_key=event_key, delivery_channel=delivery_channel).first()
        if existing:
            return existing
    n = Notification.objects.create(
        recipient=recipient, title=title[:200], message=message, category=category, notification_type=notification_type,
        related_object_type=related_object_type, related_object_id=str(related_object_id) if related_object_id else "",
        event_key=event_key or "", delivery_channel=delivery_channel, delivery_status=Notification.DeliveryStatus.PENDING,
        metadata=metadata
    )
    _deliver(n)
    return n


def notify_users(*, recipient_ids, title, message, category=Notification.Category.SYSTEM, notification_type="GENERAL",
                 related_object_type="", related_object_id="", event_key_prefix="", delivery_channel=Notification.Channel.IN_APP, metadata=None):
    from accounts.models import User
    users = User.objects.filter(id__in=list(set(recipient_ids)))
    created = []
    for u in users:
        event_key = f"{event_key_prefix}:{u.id}" if event_key_prefix else ""
        n = create_notification(
            recipient=u, title=title, message=message, category=category, notification_type=notification_type,
            related_object_type=related_object_type, related_object_id=related_object_id, event_key=event_key,
            delivery_channel=delivery_channel, metadata=metadata
        )
        if n:
            created.append(n)
    return created


def safe_notify(*, recipient_ids, title, message, category=Notification.Category.SYSTEM, notification_type="GENERAL",
                related_object_type="", related_object_id="", event_key_prefix="", delivery_channel=Notification.Channel.IN_APP, metadata=None):
    try:
        return notify_users(
            recipient_ids=recipient_ids, title=title, message=message, category=category, notification_type=notification_type,
            related_object_type=related_object_type, related_object_id=related_object_id, event_key_prefix=event_key_prefix,
            delivery_channel=delivery_channel, metadata=metadata
        )
    except Exception:
        logger.exception("Notification dispatch failed")
        return []
