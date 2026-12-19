# Batch 7 — Discussion Forum & Online Office Hours (Backend)

## Scope
Backend-only. No frontend, no Batch 8, no Git commit/push. Reuses existing accounts/academics/appointments/notifications models and services.

## Part A — Forum (`/api/v1/forum/`)
### Models
- `ForumCategory` (`forum_categories`)
- `DiscussionTopic` (`forum_topics`): course-linked or university-wide flag, category, academic period, type (QUESTION/DISCUSSION/ANNOUNCEMENT), status, pin/lock.
- `DiscussionPost` (`forum_posts`): threaded replies via `parent_post` (max reply depth 2 levels), status (VISIBLE/HIDDEN/REMOVED), edit timestamp.
- `DiscussionAttachment` (`forum_attachments`): protected download endpoint, extension/MIME/size validation; executables blocked.
- `DiscussionReaction` (`forum_reactions`): unique `(post,user,reaction_type)`.
- `DiscussionReport` (`forum_reports`): report/review workflow.
- `DiscussionModerationHistory` (`forum_moderation_history`): actor/action/reason/timestamp audit.

### Access/moderation
- Students: enrolled-course topics only (plus university-wide visible topics); can create course topics/posts, edit own posts (if not locked), report.
- Lecturers: manage/moderate assigned-course topics (pin/lock/close/hide/remove/restore/report review), can post/answer.
- Admin/Officer: full moderation/category visibility.
- Search/filter: `search`, `course`, `category`, `topic_type`, `academic_period`, `status` (staff). Queryset scoping prevents private/enrolled-course discovery.

### Endpoints
- `GET /categories/`
- `GET/POST /topics/`, `GET/PATCH/DELETE /topics/{id}/`
- `GET/POST /topics/{id}/posts/`
- `POST /topics/{id}/close/`, `/lock/`, `/pin/`
- `GET/PATCH/DELETE /posts/{id}/`, `POST /posts/{id}/reactions/`, `POST /posts/{id}/report/`, `POST /posts/{id}/attachments/`
- `GET/POST /reports/`, `POST /reports/{id}/review/` (DISMISS/HIDE/REMOVE/RESTORE)
- `GET /attachments/{id}/download/` (protected)

## Part B — Online Office Hours (`/api/v1/office-hours/`)
### Integration with existing appointments
- Reuses `appointments.StaffAvailability` and `appointments.AppointmentSlot` (existing slot/capacity/booking primitives) via `appointments.services.generate_slots_for_availability` and `ensure_slot_bookable`.
- `OfficeHourBooking` has optional `appointment` FK for integration with existing `appointments.Appointment` (not auto-created; avoids duplicating Batch 3 CR-mediated appointment workflow).
- No duplicate availability/slot/notification infrastructure.

### Models
- `OfficeHourSchedule` (`office_hour_schedules`): lecturer/course/academic_period/optional availability, window, duration, mode (INDIVIDUAL/GROUP), capacity, location/platform/link/instructions, status.
- `OfficeHourBooking` (`office_hour_bookings`): schedule/student/slot/optional appointment, status, student_question, lecturer_notes (staff-only), cancel info. Unique `(schedule,student,slot)`.
- `OfficeHourHistory` (`office_hour_history`): schedule/booking audit actions.

### Workflow
- Lecturer/admin creates draft schedule for assigned course/period; publish generates/reuses appointment slots within window.
- Students (enrolled in course/period) view published schedules and available slots; book slot (transaction + slot row lock/capacity checks).
- Lecturer confirms/rejects/completes/no-show; student/lecturer cancel with reason.
- Double booking/capacity/eligibility/past-slot checks enforced.

### Endpoints
- `GET/POST /schedules/`, `GET/PATCH/DELETE /schedules/{id}/`
- `POST /schedules/{id}/publish/`, `POST /schedules/{id}/cancel/`
- `GET /schedules/{id}/available-slots/`
- `GET/POST /bookings/`, `GET /bookings/{id}/`
- `POST /bookings/{id}/confirm/`, `/reject/`, `/cancel/`, `/complete/`
- `GET /my-bookings/`

## Security/Privacy
- JWT/session auth + role checks. Course enrolment/lecturer assignment enforced.
- Forum topic/post visibility scoped by enrolment/assignment; attachments protected.
- Meeting link hidden on schedule for non-owners; shown on booking only to lecturer/admin/officer or confirmed owning student. Lecturer notes hidden from students.
- No live video provider integration claimed; meeting link is stored only when provided.

## Notifications
Uses existing `notifications.services.safe_notify` (transaction-aware) for forum replies/moderation and office-hour booking state changes. No SMS/email/web-push provider claimed configured.

## Tests / Commands
```bash
cd ~/development/MU-SmartPath/backend
.venv/bin/python manage.py check
.venv/bin/python manage.py makemigrations --check --dry-run
.venv/bin/python manage.py migrate
DJANGO_SETTINGS_MODULE=config.test_settings .venv/bin/python manage.py test
```
MariaDB test DB creation is blocked for `mu_admin` (`test_mu_smartpath_db` CREATE denied); automated tests use existing SQLite `config.test_settings`.
