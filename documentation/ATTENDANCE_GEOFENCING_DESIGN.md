# MU SmartPath Attendance Geofencing Design (Batch 10)

## Status
Implemented in backend/frontend code for Batch 10 scope; **not live E2E verified** because local backend was not running during this pass. Backend automated attendance tests pass under `config.test_settings` (SQLite). MariaDB migration/test execution was not completed here.

## Objective
Move attendance from lecturer-only manual marking to student self-check-in with backend-verified GPS geofencing, while preserving manual/authorized correction workflows and auditability.

Core rule: only an authenticated, eligible, active student physically inside the configured classroom geofence during an active attendance session may create their own accepted attendance check-in.

## Workflow
1. Admin/Officer configures classroom geofence (coordinates + rectangle size + GPS accuracy threshold).
2. Lecturer/Admin/Officer creates attendance session and selects classroom.
3. Authorized lecturer/Admin/Officer opens session (backend validates geofence readiness when geofence is required).
4. Student opens active session in frontend and grants browser location permission.
5. Frontend captures one GPS reading (lat/lon/accuracy) and submits check-in request.
6. Backend validates identity, role, enrollment, session state/time window, coordinates, accuracy, and rectangular geofence.
7. Backend creates attendance record + attempt/audit records on success; creates rejection attempt on failure.
8. Lecturer/CR/Admin views progress/records/audit attempts (role-limited).

## Data Model (attendance app)
### Classroom (`attendance_classrooms`)
- `name`, `code` (unique), `campus` (optional FK)
- `latitude`, `longitude` (nullable, must be both set or both null)
- `geofence_width_m` default 50 (east-west)
- `geofence_length_m` default 50 (north-south)
- `max_gps_accuracy_m` default 50
- `geofence_enabled`, `is_active`, `notes`
- audit fields: `created_by`, `updated_by`, timestamps

### AttendanceSession extensions
- `classroom` FK (nullable)
- `check_in_opens_at`, `check_in_closes_at` (nullable)
- `geofence_required` (default `False` for backward compatibility; must be explicitly enabled for GPS self-check-in sessions)

### AttendanceRecord extensions
- `source` (`MANUAL`, `GPS_SELF_CHECK_IN`, `ADMIN_CORRECTION`)
- `check_in_latitude`, `check_in_longitude`
- `gps_accuracy_m`, `distance_from_center_m`, `is_within_geofence`

### AttendanceCheckInAttempt (new)
Stores accepted/rejected self-check-in attempts:
- session, student, attempted_at
- submitted lat/lon/accuracy
- distance from center, within-geofence flag
- result (`ACCEPTED`/`REJECTED`), failure reason/detail
- `client_metadata` (small JSON; no continuous tracking)

### AttendanceHistory extension
- `metadata` JSON for structured audit details (source/accuracy/distance).

## Geofence Design
- Shape: rectangle centered on classroom coordinates.
- Default: 50m width x 50m length (2,500 sqm). This is **not** a 50m radius.
- Validation:
  - latitude delta limit = `(length_m / 2) / 111320`
  - longitude delta limit = `(width_m / 2) / (111320 * cos(latitude))`
  - point accepted only when both lat and lon deltas are within limits.
- Distance reported is approximate Euclidean distance in meters from center using lat/lon meter conversion (for audit/UI feedback), not the acceptance criterion.
- Longitude meters-per-degree adjusted by latitude; guarded against near-pole division.

## GPS Accuracy Policy
- Student must submit `accuracy_m` from browser geolocation.
- Backend rejects invalid/negative/unrealistic accuracy values.
- Backend rejects when `accuracy_m > classroom.max_gps_accuracy_m` (default 50m).
- Frontend warns when accuracy is poor but backend remains authoritative.
- Student can retry location capture while session is open.

## Session Lifecycle / Rules
Statuses remain existing: `DRAFT`, `OPEN`, `COMPLETED`, `LOCKED`, `CANCELLED`.
- Open requires enrolled students. If `geofence_required=true`, also requires active classroom with geofence enabled and coordinates configured.
- `open` sets `check_in_opens_at` if missing; sets `check_in_closes_at` to session end datetime if missing (best effort).
- `close`/`complete` mark session completed and set close/completed timestamps.
- Cancelled/locked sessions cannot accept check-ins.
- Reopen is possible only through existing authorized transition (`COMPLETED -> OPEN`) and is audited via normal record/history flows; no silent override.

## Security Controls
- Auth required for all endpoints (`IsAuthenticated`).
- Student identity derived from authenticated request; student ID is never trusted from payload.
- Self check-in endpoint rejects non-student users.
- Enrollment checked against session course/class group/academic period.
- Session status and check-in window checked server-side.
- Classroom geofence checked server-side when required.
- Duplicate check-ins prevented by DB unique constraint (`attendance_session`, `student`) and transactional row locking.
- Rejection/acceptance attempts recorded in `AttendanceCheckInAttempt`.
- Accepted GPS check-in creates `AttendanceRecord` + `AttendanceHistory` (`SELF_CHECKED_IN`).
- Manual marking retained for authorized staff; completed-session corrections require reason (existing rule).
- Classroom geofence configuration endpoints restricted to Admin/Officer.
- No continuous location tracking; frontend captures location only on user action.

## Known Limitations / Spoofing
- Browser GPS cannot prove physical presence against mock-location apps, rooted devices, emulators, or manipulated location APIs.
- This implementation provides backend geofence/accuracy/time/enrollment/duplicate controls but **does not claim spoofing is impossible**.
- No device attestation, no native mobile trusted location API, no IP/Wi-Fi/BLE corroboration.
- Coordinate capture for real classrooms must be performed physically by authorized staff; no MU coordinates are invented.

## Privacy
- Store only location/accuracy/distance needed for attendance verification/audit (check-in attempt + accepted record fields).
- No background tracking, no continuous location history.
- Client metadata is minimal and optional.

## API Changes/Additions
Existing endpoints preserved. Added/extended:
- `GET/POST /api/v1/attendance/classrooms/` (Admin/Officer write; privileged read)
- `GET/PATCH/DELETE /api/v1/attendance/classrooms/{id}/`
- `POST /api/v1/attendance/sessions/{id}/check-in/` (student self check-in; payload: `latitude`, `longitude`, `accuracy_m`, optional `client_metadata`)
- `POST /api/v1/attendance/sessions/{id}/close/` (alias to close/complete action)
- `GET /api/v1/attendance/sessions/{id}/progress/`
- `GET /api/v1/attendance/sessions/{id}/check-in-attempts/` (authorized managers/admin/officer)
- `GET /api/v1/attendance/my-attendance/active-sessions/`
- Session payload extended with classroom/geofence window fields; record payload extended with source/GPS audit fields.

## Deployment / Operational Notes
- Browser geolocation requires secure context (HTTPS) in production; localhost allowed for development.
- Run migrations before use: `python manage.py migrate attendance`.
- Configure real classroom coordinates on-site before enabling `geofence_required` sessions.
- Keep server time accurate (NTP) because backend time window is authoritative.
- MariaDB is production target; SQLite tests do not prove MariaDB runtime/migration behavior.

## Classroom Configuration Instructions
1. Admin/Officer opens Attendance page -> Manage classrooms.
2. Create classroom with unique code/name.
3. Capture latitude/longitude at actual classroom location.
4. Set width/length (default 50/50) and max GPS accuracy (default 50m).
5. Enable geofence and mark active.
6. Select classroom on attendance session and set `Geofence required = Yes` for GPS self-check-in.
