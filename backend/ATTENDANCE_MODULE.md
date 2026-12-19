# Batch 6 — Attendance Management (Backend)

## Scope
Backend-only attendance module for MU SmartPath (`/api/v1/attendance/`). No frontend, no Batch 7, no biometric/GPS/facial recognition.

## Models
- `AttendanceSession` (`attendance_sessions`): course, academic_period, class_group, lecturer, optional timetable_entry, session_date/start/end, session_type, topic_or_description, status, notes, audit timestamps/actors.
- `AttendanceRecord` (`attendance_records`): session + student + status + check_in_time + remarks + marked_by/marked_at. Unique constraint `(attendance_session, student)`.
- `AttendanceHistory` (`attendance_history`): record change audit (action, previous/new status, changed_by, reason, changed_at).

## Workflow / Statuses
Session statuses: `DRAFT -> OPEN -> COMPLETED -> LOCKED`, or `CANCELLED` (reason required).  
Attendance statuses: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`.

Rules:
- Lecturer must be assigned to course/class group/period (admin/officer override).
- If linked to timetable entry, course/period/class/lecturer/day must match.
- Open requires enrolled students. Complete requires at least one attendance record.
- Locked/cancelled sessions cannot be silently modified; marking blocked when locked/cancelled.
- Corrections after COMPLETED require reason; history records MARKED/UPDATED/CORRECTED.

## Attendance Calculation
`attendance_percentage = ((Present + Late) / Eligible recorded sessions) * 100` (rounded 2 dp).  
Eligible sessions = finalized sessions only (`COMPLETED`, `LOCKED`) and not `CANCELLED`; per-student eligible records = Present+Absent+Late+Excused for those sessions. Excused is reported separately (not counted as Present). Empty/zero eligible => 0.0.  
Warning threshold is configurable in code (`WARNING_THRESHOLD_PERCENT=75`) as an internal warning only, **not** an official Mzumbe University policy.

## API Endpoints (`/api/v1/attendance/`)
- `GET/POST /sessions/`, `GET/PATCH/DELETE /sessions/{id}/`
- `POST /sessions/{id}/open/`, `POST /sessions/{id}/complete/`, `POST /sessions/{id}/lock/`, `POST /sessions/{id}/cancel/`
- `GET /sessions/{id}/eligible-students/`
- `POST /sessions/{id}/mark/` (bulk mark/correct; body: `records[]`, optional `correction_reason`)
- `GET /records/`, `GET /records/{id}/` (scoped)
- `GET /my-attendance/` (student own finalized history; filters: course, academic_period, date_from, date_to)
- `GET /my-attendance/summary/?course=...` (student own stats)
- `GET /reports/?type=course|class-group|student&...` (authorized staff; student type returns own report for students)

## Security
- Auth required (existing JWT cookie/header auth).
- Students: own attendance only; cannot create/mark/modify/delete attendance.
- Lecturers: only own assigned sessions/courses; cannot mark/manage others' sessions.
- Admin/Officer: oversight/manage.
- Bulk marking validates student IDs against actual enrolments; duplicate record prevented by DB unique constraint; transactions used for bulk mark/session transitions.

## Notifications
Uses existing `notifications.services.safe_notify` (transaction-aware on completion). No SMS/email/web-push provider claimed configured.

## Tests / Commands
```bash
cd ~/development/MU-SmartPath/backend
.venv/bin/python manage.py check
.venv/bin/python manage.py makemigrations --check --dry-run
.venv/bin/python manage.py migrate
DJANGO_SETTINGS_MODULE=config.test_settings .venv/bin/python manage.py test
```
MariaDB test DB creation is blocked for `mu_admin` (`test_mu_smartpath_db` CREATE denied); automated tests use existing SQLite `config.test_settings`.
