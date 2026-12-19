# MU SmartPath Backend Technical Handover (Batch 10)

## Architecture / module map
- Modular monolith (Django/DRF), `/api/v1/`. Apps: accounts, academics, leadership, requests_management, appointments, timetable, notifications, library, attendance, forum, office_hours, regulations, events, study_planner, announcements, analytics_admin.
- Status: Implemented (backend) for Batches 1-9 modules listed above. Frontend: not implemented. Production deployment: not performed.

## Core workflows (actual)
- Request (CR-mediated): student submits -> CR review/forward -> officer in-progress/respond -> CR returns to student -> resolved. No direct student->officer bypass.
- Appointment/queue: staff availability/exceptions/slots -> booking/request/confirm/cancel/complete + queue check-in/call/start/complete/no-show.
- Attendance: lecturer/admin creates session (enrolled-course/class/period aligned) -> mark -> complete -> lock; stats use COMPLETED/LOCKED only; cancelled excluded.
- Library: upload -> submit/review/publish; protected downloads with enrolment/publication checks.
- Timetable: create/import preview/commit/publish/cancel; notifications/audience handled by module services.
- Forum/office hours: course-scoped forum with moderation; office hours reuse appointment availability/slots (no duplicate appointment record).
- Regulations/announcements/events/study planner: approval/publication/audience rules; protected official/announcement files; personal study planner owner-only.

## AuthN/AuthZ
- Custom `accounts.User`; JWT (SimpleJWT) + cookie refresh (`CookieJWTAuthentication`), blacklist/rotation enabled.
- RBAC via `Role/UserRole` and `accounts.permissions.has_role` / role permission classes; object/queryset scoping in modules.

## Notifications
- `notifications.services.safe_notify` + provider abstraction (`IN_APP/EMAIL/SMS/WEB_PUSH` adapters). In-app stored; external providers not configured by default; failures logged, core flows not crashed.

## Files/storage
- Local `MEDIA_ROOT` (`backend/media`), not publicly exposed by custom URLs; protected download endpoints for library/announcements/regulations/forum. Upload validation present (type/size; depth varies by module).

## Environment/config
- Real secrets in `backend/.env` (not committed). Template: `backend/.env.example`.
- `config.settings` env-driven; production guards: DEBUG off behavior, secret/hosts checks when DEBUG=False, SSL/HSTS/cookie hardening flags. DRF throttles + custom exception handler.

## Commands
- Run: `cd ~/development/MU-SmartPath/backend && .venv/bin/python manage.py runserver`
- Migrate/check: `cd ~/development/MU-SmartPath/backend && .venv/bin/python manage.py migrate` ; `... manage.py check` ; `... manage.py makemigrations --check --dry-run`
- Tests (SQLite test settings): `cd ~/development/MU-SmartPath/backend && DJANGO_SETTINGS_MODULE=config.test_settings .venv/bin/python manage.py test`

## Known limitations / debt
- MariaDB test DB creation blocked for `mu_admin` (use SQLite tests; not full MariaDB integration proof).
- No OpenAPI UI dependency added; markdown API doc provided (`BATCH10_API_DOCUMENTATION.md`).
- Response/pagination shapes not fully uniform across legacy endpoints (breaking to normalize now).
- File validation depth varies; basic DRF throttling only; no distributed rate limit/cache.
- External email/SMS/web push require real provider config; no background worker configured.

## External config required (if used)
Real DB creds/host, production SECRET_KEY/ALLOWED_HOSTS/HTTPS, CORS/CSRF origins, email/SMS/web-push provider credentials, and any future university SSO/SIS integration.
