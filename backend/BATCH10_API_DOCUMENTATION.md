# MU SmartPath API Documentation (Batch 10 - actual implemented endpoints)

Base prefix: `/api/v1/`  
Auth: JWT Bearer (`Authorization: Bearer <access>`) via `accounts.authentication.CookieJWTAuthentication`; refresh token also supported as HttpOnly cookie on auth refresh/logout paths. Default permission: authenticated unless noted.

## Auth / Accounts
- `POST /api/v1/auth/login/` (AllowAny): username/password -> access + refresh (cookie set) + user.
- `POST /api/v1/auth/refresh/` (AllowAny): rotates refresh (blacklist) -> new access (+ rotated cookie when applicable).
- `POST /api/v1/auth/logout/` (Auth): blacklists refresh cookie/token.
- `GET /api/v1/auth/me/` (Auth).
- `GET/POST /api/v1/users/` (AdminRole) etc; `GET/POST /api/v1/users/{id}/roles/`, `DELETE /api/v1/users/{id}/roles/{role_id}/`.
- `GET/POST/... /api/v1/roles/` (AdminRole).

## Academics (`/api/v1/academics/`)
ViewSets (router): `campuses, faculties, departments, programmes, academic-periods, courses, class-groups, student-enrolments, lecturer-assignments`. Standard DRF list/retrieve/create/update/delete with role permissions (see module permissions).

## Leadership (`/api/v1/leadership/`)
- `cr-assignments/` CRUD; workflow actions as implemented (`/my/`, `/active/`, `terminate/`, `replace/` per viewset).

## Requests (`/api/v1/requests/`)
- `categories/` CRUD (admin manage, auth read).
- `requests/` list/retrieve/create; updates via workflow actions only:
  - `POST /requests/{id}/cr-review/`
  - `POST /requests/{id}/forward/` {responsible_officer_id,note}
  - `POST /requests/{id}/start-review/`
  - `POST /requests/{id}/respond/` {response_text}
  - `POST /requests/{id}/return-to-student/` {note}
  - `POST /requests/{id}/resolve/`
  - `POST /requests/{id}/reject/` {note}
  - `GET/POST /requests/{id}/attachments/` multipart `file`

## Appointments/Queue (`/api/v1/`)
- `availabilities/`, `availability-exceptions/`, `slots/`, `appointments/`, `queue/` viewsets/actions (request/approve/confirm/cancel/complete/check-in/call/start/complete/no-show etc as implemented). Slot generation respects availability/exceptions/capacity.

## Timetable (`/api/v1/timetable/`)
- `entries/` CRUD + publish/cancel/reschedule actions; `my-timetable/`, imports (`/import/preview/`, `/import/commit/`).

## Notifications (`/api/v1/notifications/`)
- `GET /` list, `GET /{id}/`, `POST /{id}/read/`, `POST /mark-all-read/`, `GET /unread-count/`.

## Library (`/api/v1/library/`)
- `categories/` read.
- `materials/` CRUD + workflow: `submit`, `review`, `publish`, `unpublish`, `archive`, `upload-attachment`, `my-courses`, `my-library`.
- Protected download: `GET /attachments/{id}/download/?course=<id>` (auth + entitlement checks).

## Attendance (`/api/v1/attendance/`)
- `sessions/` CRUD + `open/complete/lock/cancel/eligible-students/mark`.
- `records/` read.
- `my-attendance/`, `my-attendance/summary/`, `reports/?type=student|course|class-group&...`

## Forum (`/api/v1/forum/`)
- `categories/`, `topics/` (CRUD/actions posts/close/lock/pin), `posts/` (list/retrieve/update/delete; create via topic posts action / POST to topic), reactions/report/attachments, protected attachment download, `reports/` moderation review.

## Office Hours (`/api/v1/office-hours/`)
- `schedules/` CRUD + `publish/cancel/available-slots`
- `bookings/` + `confirm/reject/cancel/complete`, `my-bookings/`

## Regulations (`/api/v1/regulations/`)
- `categories/`, `documents/` CRUD+workflow (`submit/review/publish/withdraw/clauses`), `clauses/`, `bookmarks/`, `daily/`.
- Protected download: `GET /documents/{id}/download/`.

## Events (`/api/v1/events/`)
- `categories/`, `events/` CRUD+workflow (`submit/review/publish/cancel/complete/register/cancel-registration/registrations/attendance`), `events/my-registrations/`.

## Study Planner (`/api/v1/study-planner/`) (owner-only)
- `plans/` CRUD + `dashboard/`
- `tasks/` CRUD + `complete/`
- `reminders/` CRUD + `send-due/` (user-triggered in-app reminder dispatch)

## Announcements (`/api/v1/announcements/`)
- `categories/`, `announcements/` CRUD+workflow (`submit/review/publish/archive/read/attachments`)
- Protected download: `GET /attachments/{id}/download/`

## Analytics (`/api/v1/analytics/`) (Admin/Officer)
- `overview/`, `users/`, `academics/`, `attendance/`, `appointments/`, `timetable/`, `library/`, `communications/`, `events/`, `study-planner/`
- `reports/?type=...` JSON
- `reports/export/?type=...&format=csv` CSV

## Administration (`/api/v1/administration/`)
- `users/`, `users/{id}/`, `users/{id}/activation/`, `users/{id}/roles/`, `users/{id}/roles/{role_id}/` (Admin)
- `roles/` (Admin)
- `activity/` (Admin)
- `academic-overview/` (Admin)
- `health/` (AllowAny minimal) , `health/details/` (Admin)

## Errors/pagination
- DRF standard validation errors (field keys) or `{"detail": ...}`; Django ValidationError normalized to 400 `detail` by `config.exceptions.custom_exception_handler`.
- Pagination: DRF PageNumberPagination (`?page=`) default page size 20 for paginated list endpoints.

## Notes / not implemented
- No OpenAPI/Swagger UI package added (dependency not introduced). No frontend. No external SMS/email/web push delivery configured.
