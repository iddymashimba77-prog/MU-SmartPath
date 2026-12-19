from django.contrib import admin
from .models import RequestCategory, Request, RequestAssignment, RequestHistory, RequestAttachment, RequestResponse

for m in [RequestCategory, Request, RequestAssignment, RequestHistory, RequestAttachment, RequestResponse]:
    admin.site.register(m)
