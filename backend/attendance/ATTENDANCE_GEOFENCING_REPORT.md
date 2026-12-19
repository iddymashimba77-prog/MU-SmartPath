# Backend Attendance Geofencing Report (Batch 10)

## Summary
Extended existing `attendance` app to support GPS geofenced student self-check-in without creating a second attendance app.

## Implemented
- `Classroom` model for configurable rectangular geofence (default 50m x 50m), max GPS accuracy, active/enabled flags.
- `AttendanceSession` extensions: `classroom`, `check_in_opens_at`, `check_in_closes_at`, `geofence_required` (default False for backward compatibility).
- `AttendanceRecord` extensions: source + GPS audit fields.
- `AttendanceCheckInAttempt` model for accepted/rejected attempt audit.
- `AttendanceHistory.metadata` JSON field.
- Services:
  - `evaluate_geofence()` rectangular center-based check (lat/lon meter conversion; longitude adjusted by latitude).
  - `self_check_in()` transactional, row-locked, server-side validation (auth role, enrollment, session window/status, coords/accuracy, geofence, duplicate prevention).
  - session transitions include `OPEN/CLOSE/COMPLETE/LOCK/CANCEL` with geofence readiness checks when required.
- Endpoints added/extended:
  - classrooms CRUD (`/api/v1/attendance/classrooms/`)
  - session `check-in`, `close`, `progress`, `check-in-attempts`
  - `my-attendance/active-sessions`
- Notifications: safe notify on session open/close via existing notifications service.
- Admin registrations updated.

## Tests
Command (SQLite test settings):
```bash
cd ~/development/MU-SmartPath/backend
DJANGO_SETTINGS_MODULE=config.test_settings python manage.py test attendance --verbosity 1
```
Result: `Ran 12 tests ... OK`

Added tests cover:
- geofence center/inside/outside/invalid coords
- successful self check-in
- outside geofence rejection + attempt audit
- poor accuracy, duplicate, not-enrolled rejection
- closed session rejection
- endpoint auth/role/duplicate behavior
- open-session geofence-required validation

## Checks
- `DJANGO_SETTINGS_MODULE=config.test_settings python manage.py check` PASS
- `DJANGO_SETTINGS_MODULE=config.test_settings python manage.py makemigrations --check --dry-run` PASS (no changes)
- Migration created: `attendance/migrations/0002_gps_geofence_self_checkin.py`

## Not Integration-Tested / Blockers
- Default-settings `manage.py check/migrate/test` against MariaDB not completed (default DB settings timed out in this environment earlier; no DB credentials/privileges changed).
- No live API E2E with real device GPS/browser.
- No MariaDB migration execution in this pass.

## Limitations
- Browser GPS is spoofable; backend cannot prove physical presence.
- No device attestation/native trusted location.
- `geofence_required` defaults to False to avoid breaking legacy sessions; must be set True for GPS self-check-in sessions.
- CR scoping uses existing ClassRepresentativeAssignment; should be reviewed with real data.
