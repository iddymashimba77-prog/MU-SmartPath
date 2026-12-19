# Batch 9 Analytics & Centralized Administration (backend only)

## Scope
- Added `analytics_admin` app (no frontend, no Batch 10).
- Reused existing models/services: accounts/roles/profiles, academics, attendance (Batch 6 rules/service), appointments/queue, timetable, library, notifications, requests, forum, office_hours, events, announcements, study_planner.
- No duplicate auth/notification/audit systems; no Celery/Redis assumed.

## Endpoints
Analytics (Admin/Officer): `/api/v1/analytics/`
- `overview/`, `users/`, `academics/`, `attendance/`, `appointments/`, `timetable/`, `library/`, `communications/`, `events/`, `study-planner/`
- `reports/?type=...` (JSON), `reports/export/?type=...&format=csv` (CSV)

Administration (Admin only unless noted): `/api/v1/administration/`
- `users/` (list/search/filter), `users/<id>/` (detail), `users/<id>/activation/`, `users/<id>/roles/`, `users/<id>/roles/<role_id>/`
- `roles/` (role summaries/counts)
- `activity/` (recent admin actions + pending items/failed notification logs)
- `academic-overview/`
- `health/` (minimal operational, unauthenticated), `health/details/` (admin-only detailed, no secrets)

## Metrics/definitions (key)
- Attendance uses existing Batch 6 definition: eligible = COMPLETED/LOCKED sessions only; % = ((Present+Late)/Eligible)*100, 2dp; CANCELLED excluded; EXCUSED separate; low-attendance threshold 75% (internal warning constant, not official MU policy).
- Appointment queue avg wait = avg(called_at - checked_in_at) minutes only where timestamps exist; otherwise reported unavailable.
- Study planner analytics are aggregate-only (counts by status); no individual student plan details exposed.
- Events/communications include Batch 7/8 data only when those models exist (they do in this codebase).

## Admin safety/audit
- `AdminActionLog` records activation/deactivation/role assign/remove.
- Blocks deactivation/self-deactivation/removal that would leave no active admin access (superuser/admin-role safeguard).
- No password hashes/tokens/secrets exposed.

## Known limitations
- Analytics are query-time (no materialized cache/worker).
- CSV export only (no PDF/Excel).
- MariaDB default test DB creation blocked for `mu_admin`; automated tests run on SQLite `config.test_settings` (not MariaDB integration proof).
