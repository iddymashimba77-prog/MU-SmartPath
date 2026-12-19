# Batch 8 Modules (backend only)

## Scope
Implemented backend modules only:
- `regulations` (University Regulations/By-laws)
- `events` (Events Management, event registrations/attendance separate from class attendance)
- `study_planner` (personal study plans/tasks/reminders)
- `announcements` (university announcements)

No frontend/UI, no background worker/scheduler claims, no official regulation/event content invented.

## Endpoints
- Regulations: `/api/v1/regulations/` (`categories`, `documents` CRUD+submit/review/publish/withdraw/clauses, `clauses`, `bookmarks`, `daily/`, protected `documents/<id>/download/`)
- Events: `/api/v1/events/` (`categories`, `events` CRUD+submit/review/publish/cancel/complete/register/cancel-registration/registrations/attendance, `events/my-registrations/`)
- Study planner (owner-only): `/api/v1/study-planner/` (`plans` + `dashboard/`, `tasks` + `complete/`, `reminders` + `send-due/`)
- Announcements: `/api/v1/announcements/` (`categories`, `announcements` CRUD+submit/review/publish/archive/read/attachments, protected `attachments/<id>/download/`)

## Security/Business Rules
- RBAC: Admin/Officer manage regulations/announcements; event management by Admin/Officer (organizer-limited update/attendance/registrations view). Students get published/visible records only.
- Regulations/announcement attachments use protected downloads (no public media URLs exposed by API).
- Study planner objects are strictly owner-scoped.
- Event registrations enforce published/visibility/deadline/capacity/duplicate checks. Event attendance is stored in `event_attendance` (separate from Batch 6 class attendance).
- Announcements support audience targeting (ALL/STUDENTS/LECTURERS/OFFICERS/SPECIFIC class group), publish/expiry window, pinning, read receipts, in-app publish notifications via existing `notifications.services.safe_notify` (best-effort).
- Study reminders are user-triggered due-reminder dispatch (`send-due/` / dashboard) creating in-app notifications; no Celery/cron claimed.

## Migrations
- `regulations.0001_initial`
- `events.0001_initial`
- `study_planner.0001_initial`
- `announcements.0001_initial`
