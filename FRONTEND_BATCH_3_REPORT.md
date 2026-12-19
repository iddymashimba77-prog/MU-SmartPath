# Frontend Batch 3 Report

## Scope
- Batch 3 only: professional role-based dashboards backed by verified Django REST API endpoints.
- Preserved Batches 0-2 (frontend scaffold/API foundation, design system/layout, auth flow/guards).
- No backend/database changes. No fake statistics, no invented endpoints, no commits/pushes.

## Shared dashboard foundation
- Added `frontend/src/features/dashboards/shared/`:
  - `types.ts`: typed contracts for verified paginated/list/dict responses used by dashboards (analytics, administration, requests, appointments, timetable, attendance, library, events, study planner, office hours, notifications, announcements, leadership, academics).
  - `api.ts`: `dashboardApi.get/getList/post` on the existing Axios client (`/api/v1` base URL) and `unwrapList()` for paginated/plain-list responses.
  - `queries.ts`: TanStack Query hooks (`useDashboardQuery`) with auth-aware enablement, 60s stale/refetch defaults, and `useRequestWorkflowMutation()` invalidating dashboard queries after request workflow actions.
  - `components.tsx`: reusable `DashboardPage`, `DashboardPanel` (loading/error/empty/render states), `MetricGrid`, `DashboardGrid`, `DashboardRecordList`, `DashboardRow`, `DashboardErrorState`, `WorkflowNotice`.
  - `format.ts` / `status.ts`: date/time/number/percent/humanize/day-name formatters and verified-status tone/label mapping.
- Extended `frontend/src/lib/api/endpoints.ts` with verified dashboard/workflow endpoints (analytics, administration, requests workflow actions, appointments workflow actions, timetable my/lecturer/class-group, attendance mine/summary, library my-courses/my-library, events my-registrations, study-planner dashboard, office-hours my-bookings, notifications, announcements, leadership CR assignments, academics enrolments/lecturer assignments).

## Implemented dashboards (verified data only)

### ADMIN (`/dashboard/admin`, ADMIN only)
- File: `frontend/src/features/dashboards/admin/AdminDashboard.tsx`
- Verified endpoints:
  - `GET /analytics/overview/` (`AnalyticsOverview`): user totals/active/inactive/roles, academics totals, attendance overall percentage, appointments pending, library pending approvals, generated_at.
  - `GET /administration/users/` (custom `{count, results}`): recent user records (name/username/email/roles/active/joined/last login).
  - `GET /administration/activity/` (`AdminActivityData`): pending items (requests, library approvals, regulation reviews, failed notifications), recent admin actions, recent notifications.
  - `GET /administration/health/details/` (`HealthDetailsData`): status, application debug/timezone, database ok/vendor, migrations ok/pending, media root, notification channel config flags.
- UI: metric overview + panels for user administration, operational activity, system health, platform notifications. Empty/error/loading states handled by shared panel components.

### STUDENT (`/dashboard/student`, STUDENT only)
- File: `frontend/src/features/dashboards/student/StudentDashboard.tsx`
- Verified endpoints:
  - `GET /timetable/my/` (plain list): weekly timetable entries.
  - `GET /library/materials/my-courses/` (plain list): enrolled/entitled courses used to select attendance summary course.
  - `GET /attendance/my-attendance/summary/?course=<id>` (dict): attendance percentage/stats; queried only when a course ID exists.
  - `GET /attendance/my-attendance/` (plain list): recent attendance records.
  - `GET /study-planner/plans/dashboard/` (dict): plan/task/reminder metrics.
  - `GET /requests/` (paginated): own requests/statuses.
  - `GET /notifications/` (paginated): notifications.
  - `GET /events/events/my-registrations/` (plain list): event registrations.
- UI: greeting from verified auth user, attendance summary (or explicit empty state when no course returned), timetable, attendance records, study planner, requests, notifications, event registrations. CR workflow notice shown near requests.

### CR (`/dashboard/cr`, CR only)
- File: `frontend/src/features/dashboards/cr/CRDashboard.tsx`
- Verified endpoints:
  - `GET /requests/` (paginated, role-scoped by backend): request queue including original subject/description and status.
  - `GET /appointments/` (paginated, role-scoped): appointment queue.
  - `GET /leadership/class-representatives/` (paginated): class representative assignments.
  - `GET /notifications/` (paginated): notifications.
  - `GET /requests/categories/` (paginated): request categories.
  - Workflow mutations (verified payloads): `POST /requests/{id}/cr-review/` `{note?}`, `POST /requests/{id}/forward/` `{responsible_officer_id, note?}`, `POST /requests/{id}/return-to-student/` `{note?}`.
- UI/actions: CR workspace metrics, actionable request queue, appointments, assignments, notifications, categories. Inline CR actions for `SUBMITTED_TO_CR`/`CR_REVIEW` (mark reviewed, forward) and `RESPONDED` (return to student). Forward requires positive numeric `responsible_officer_id`; no staff directory invented. Original student request text is displayed read-only and never edited.

### LECTURER (`/dashboard/lecturer`, LECTURER only)
- File: `frontend/src/features/dashboards/lecturer/LecturerDashboard.tsx`
- Verified endpoints:
  - `GET /timetable/lecturer/` (plain list).
  - `GET /academics/lecturer-assignments/?lecturer=<id>&is_active=true` (paginated).
  - `GET /appointments/` (paginated) filtered client-side to `staff === current user id`.
  - `GET /requests/` (paginated) filtered client-side to `responsible_officer === current user id`.
  - `GET /office-hours/my-bookings/` (plain list).
  - `GET /notifications/` (paginated).
- UI: teaching/assignment/appointment/request metrics, timetable, assignments, appointment queue, assigned requests, office-hour bookings, notifications. Workflow notice states responses become student-visible only after CR returns them.

### OFFICER (`/dashboard/officer`, OFFICER only)
- File: `frontend/src/features/dashboards/officer/OfficerDashboard.tsx`
- Verified endpoints:
  - `GET /analytics/overview/` and `GET /analytics/communications/` (analytics viewer role includes OFFICER).
  - `GET /requests/` (paginated) filtered client-side to `responsible_officer === current user id`.
  - `GET /appointments/` (paginated) filtered client-side to `staff === current user id`.
  - `GET /office-hours/my-bookings/` (plain list).
  - `GET /notifications/` (paginated).
  - Workflow mutation: `POST /requests/{id}/respond/` `{response_text}` (required).
- UI/actions: overview metrics, assigned requests with required response form, appointment queue, communication status, office-hour bookings, notifications. Workflow notice clarifies officer response is returned to student through CR.

## Routing / access control
- Updated `frontend/src/routes/paths.ts` with dashboard paths (`/dashboard`, role-specific dashboard routes).
- Updated `frontend/src/app/router/redirect.ts` default sanitized redirect target to `/dashboard`.
- Added `frontend/src/app/router/DashboardRedirect.tsx`: role-priority redirect `ADMIN > OFFICER > LECTURER > CR > STUDENT`; fallback to overview when no verified dashboard role.
- Updated `frontend/src/app/router/AppRouter.tsx`: protected dashboard routes under `RequireAuth` + `AppLayout`; each role dashboard wrapped by `RequireRoles`.
- Updated `frontend/src/routes/navigation.ts`: added available “Dashboard” nav item for authenticated roles.
- Preserved existing auth guards: `RequireAuth`, `RequireGuest`, `RequireRoles`, login redirect sanitization, `/forbidden`.

## Verification
Commands run (frontend):
- `npm run typecheck` — passed.
- `npm run lint` — passed (after memoizing CR dashboard derived lists).
- `npm run build` — passed.

Build output:
- `vite v8.4.4` production build succeeded.
- `dist/assets/index-CAsY1oVy.css` 34.20 kB (gzip 6.93 kB)
- `dist/assets/index-B77SLVzs.js` 584.74 kB (gzip 179.11 kB)
- Non-blocking warning: main chunk > 500 kB (existing code-splitting recommendation).

Headless routing/responsive checks (Playwright + local SPA static server over `dist`, Chrome 154 headless):
- `/login` rendered at 1440/1280/768/390/320 with username/password inputs present and no horizontal overflow (`scrollWidth <= viewport`).
- Unauthenticated `/dashboard` redirected to `/login`.
- Unauthenticated `/dashboard/admin` redirected to `/login?redirect=%2Fdashboard%2Fadmin`.

## Constraints / limitations
- Backend was not running at `127.0.0.1:8000` during Batch 3; live authenticated dashboard data fetches and workflow mutations were not executed against a running API.
- CR forwarding uses a verified numeric `responsible_officer_id` input because no verified CR-accessible staff directory endpoint was found.
- Officer/lecturer assignment scoping uses backend-scoped list endpoints plus client-side filtering by verified current user ID where the endpoint does not expose a dedicated “mine” filter.
- Analytics/admin dashboards are limited to verified ADMIN/OFFICER-accessible endpoints; no forbidden analytics calls are made from student/CR/lecturer dashboards.
- Existing project limitations remain: MariaDB test DB creation blocked for `mu_admin` (`test_mu_smartpath_db`), OpenAPI spectacular warnings, production HTTPS/CORS/cookie SameSite unvalidated.
