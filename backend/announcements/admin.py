from django.contrib import admin
from .models import AnnouncementCategory, Announcement, AnnouncementAttachment, AnnouncementHistory, AnnouncementReadReceipt
admin.site.register(AnnouncementCategory)
admin.site.register(Announcement)
admin.site.register(AnnouncementAttachment)
admin.site.register(AnnouncementHistory)
admin.site.register(AnnouncementReadReceipt)
