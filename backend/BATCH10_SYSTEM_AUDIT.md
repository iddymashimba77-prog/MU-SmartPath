# Batch 10 - System Integration, Security & Operational Readiness Audit

## Scope
Backend-only integration/hardening pass. No frontend, no production deployment, no DB credential changes, no destructive cleanup, no git commits/pushes.

## Apps inspected
accounts, academics, leadership, requests_management, appointments, timetable, notifications, library, attendance, forum, office_hours, regulations, events, study_planner, announcements, analytics_admin, config.

## Key cross-module findings (evidence-based)
- Auth/RBAC: Custom user/roles/profiles present (`accounts/*`), JWT+cookie auth (`accounts.authentication.CookieJWTAuthentication`), role helpers used across modules. AllowAny only on login/refresh and minimal health endpoint.
- Requests workflow: CR-mediated enforced in `requests_management/views.py` (student create sets CR; forward/respond/return transitions controlled; no direct student->officer bypass endpoint). History recorded.
- Appointments/office hours: office hours reuse `appointments.StaffAvailability`/`AppointmentSlot` and slot capacity checks (`office_hours/services.py`); no duplicate auto-created Batch-3 Appointment records.
- Timetable/attendance: attendance sessions validate lecturer/course/period/class-group assignment; can reference timetable entry; cancelled sessions excluded from stats; Batch 6 calc rules preserved.
- Library/regulations/announcements/events/forum files: protected download endpoints exist (library/announcements/regulations/forum); request attachments validated by extension/size. Forum has size/MIME checks; some modules rely on extension/size + FileField storage (see risks).
- Notifications: all modules use `notifications.services.safe_notify` / provider abstraction; delivery failures logged and do not crash core flows (safe_notify catches). No external SMS/email/web push claimed/configured by default.
- Analytics/admin: admin-only/analytics-viewer RBAC; exports authorized; health minimal public + admin details (no secrets). AdminActionLog records sensitive admin actions.

## Issues fixed in this batch
- Added `.env.example` (no real secrets).
- Added baseline API hardening in settings: DRF throttling (configurable), custom exception handler normalizing Django ValidationError, security headers/cookie settings, prod-only SSL/HSTS settings guarded by `DEBUG`.
- Added `config.test_settings` DRF overrides (disable throttles for tests, use same exception handler).

## Not changed (intentional / risk-managed)
- No DB credential/secret changes, no destructive data cleanup, no migration resets.
- No public media exposure added; media remains local path (`MEDIA_ROOT`) and protected endpoints used by modules.
- No Celery/Redis/external providers added.
- No breaking API route renames.

## Remaining technical debt / risks
- API response shapes are not fully uniform across legacy modules (some return DRF defaults/paginated lists, some custom dicts) — standardizing broadly would be breaking.
- No OpenAPI/Swagger package installed; requirements unchanged (adding drf-spectacular would add dependency). API docs provided as markdown.
- File validation depth varies by module (some extension/size only). Executables not explicitly blocked everywhere beyond allowed extension lists; storage is local.
- Some list endpoints use fixed slicing (`[:200]`) instead of uniform pagination.
- Rate limits are basic DRF throttles (in-memory per-process); no distributed throttling.
- Audit logging is module-specific plus AdminActionLog; no single global audit table (by design to avoid duplication).
- MariaDB automated test DB creation blocked for `mu_admin`; SQLite tests pass but are not full MariaDB integration proof.
