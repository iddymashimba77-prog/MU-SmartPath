import os
from django.core.exceptions import ValidationError, PermissionDenied
from django.db import transaction
from django.utils import timezone
from accounts.permissions import has_role
from notifications.services import safe_notify
from .models import RegulationDocument, RegulationDocumentHistory, RegulationCategory

ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx"}
ALLOWED_MIME_TYPES = {
    "application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/octet-stream"
}
MAX_FILE_SIZE = 20 * 1024 * 1024

DEFAULT_CATEGORIES = [
    "University By-laws","Academic Regulations","Examination Regulations","Student Conduct and Discipline",
    "Admission Regulations","Registration Guidelines","Research Guidelines","Accommodation Regulations","Financial and Fee Guidelines","Other Official Policies"
]


def is_admin(user): return has_role(user, {"ADMIN"}) or getattr(user, "is_superuser", False)
def is_officer(user): return has_role(user, {"OFFICER"})
def can_manage_regs(user): return is_admin(user) or is_officer(user)
def can_review_regs(user): return is_admin(user) or is_officer(user)


def ensure_default_categories():
    for name in DEFAULT_CATEGORIES:
        RegulationCategory.objects.get_or_create(name=name)


def validate_regulation_file(f):
    name = getattr(f, "name", "")
    ext = os.path.splitext(name)[1].lower()
    size = getattr(f, "size", 0)
    ctype = getattr(f, "content_type", "") or "application/octet-stream"
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError("Unsupported file extension.")
    if ctype not in ALLOWED_MIME_TYPES:
        raise ValidationError("Unsupported file type.")
    if size <= 0 or size > MAX_FILE_SIZE:
        raise ValidationError("Invalid file size.")
    pos = f.tell(); head = f.read(8); f.seek(pos)
    if ext == ".pdf" and not head.startswith(b"%PDF"):
        raise ValidationError("Invalid PDF content.")
    if ext == ".docx" and not head.startswith(b"PK"):
        raise ValidationError("Invalid DOCX content.")
    return ext.lstrip('.'), ctype, size


def record_history(doc, actor, action, prev, new, reason=""):
    RegulationDocumentHistory.objects.create(regulation_document=doc, actor=actor, action=action, previous_status=prev or "", new_status=new or "", reason=reason or "")


def _transition(doc, actor, action, to_status, reason="", **updates):
    allowed = {
        "SUBMIT": {RegulationDocument.Status.DRAFT},
        "APPROVE": {RegulationDocument.Status.PENDING_APPROVAL},
        "REJECT": {RegulationDocument.Status.PENDING_APPROVAL},
        "PUBLISH": {RegulationDocument.Status.APPROVED},
        "WITHDRAW": {RegulationDocument.Status.PUBLISHED},
        "ARCHIVE": {RegulationDocument.Status.DRAFT, RegulationDocument.Status.WITHDRAWN, RegulationDocument.Status.PUBLISHED, RegulationDocument.Status.APPROVED},
    }
    if doc.publication_status not in allowed.get(action, set()):
        raise ValidationError(f"Cannot {action.lower()} from status {doc.publication_status}.")
    prev = doc.publication_status
    doc.publication_status = to_status
    for k,v in updates.items(): setattr(doc,k,v)
    doc.save()
    record_history(doc, actor, action, prev, to_status, reason)
    return doc


@transaction.atomic
def submit_doc(doc, actor):
    if not can_manage_regs(actor): raise PermissionDenied("Not allowed.")
    return _transition(doc, actor, "SUBMIT", RegulationDocument.Status.PENDING_APPROVAL)

@transaction.atomic
def review_doc(doc, actor, approve, reason=""):
    if not can_review_regs(actor): raise PermissionDenied("Not allowed.")
    if approve:
        return _transition(doc, actor, "APPROVE", RegulationDocument.Status.APPROVED, reason, approved_by=actor, approved_at=timezone.now())
    if not reason: raise ValidationError("Rejection reason is required.")
    return _transition(doc, actor, "REJECT", RegulationDocument.Status.DRAFT, reason)

@transaction.atomic
def publish_doc(doc, actor):
    if not can_review_regs(actor): raise PermissionDenied("Not allowed.")
    return _transition(doc, actor, "PUBLISH", RegulationDocument.Status.PUBLISHED, "", published_at=timezone.now())

@transaction.atomic
def withdraw_doc(doc, actor, reason=""):
    if not can_review_regs(actor): raise PermissionDenied("Not allowed.")
    if not reason: raise ValidationError("Reason is required.")
    return _transition(doc, actor, "WITHDRAW", RegulationDocument.Status.WITHDRAWN, reason)
