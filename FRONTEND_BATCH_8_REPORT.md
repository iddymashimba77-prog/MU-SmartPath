# FRONTEND BATCH 8 REPORT — Timetable Management

## Implementation Summary
Implemented Batch 8 Timetable frontend on verified `/api/v1/timetable/` contracts (frontend-only, no backend/DB changes). Added a role-aware timetable module with week/day/list views, details/history, admin/officer/lecturer management actions (create/edit/publish/unpublish/cancel/delete), backend-conflict display, and dashboard/navigation integration.

## Files/Folders Created
- `frontend/src/features/timetable/types.ts`
- `frontend/src/features/timetable/services/timetableApi.ts`
- `frontend/src/features/timetable/hooks/useTimetable.ts`
- `frontend/src/features/timetable/schemas.ts`
- `frontend/src/features/timetable/utils.ts`
- `frontend/src/features/timetable/components/TimetableStatusBadge.tsx`
- `frontend/src/features/timetable/components/TimetableFilters.tsx`
- `frontend/src/features/timetable/components/TimetableList.tsx`
- `frontend/src/features/timetable/components/TimetableWeekView.tsx`
- `frontend/src/features/timetable/components/TimetableDayView.tsx`
- `frontend/src/features/timetable/components/TimetableForm.tsx`
- `frontend/src/features/timetable/components/TimetableDetails.tsx`
- `frontend/src/features/timetable/components/TimetableImportPanel.tsx`
- `frontend/src/features/timetable/pages/TimetablePage.tsx` (single role-aware page; details shown in dialog rather than separate route to match existing patterns)
- `FRONTEND_BATCH_8_REPORT.md`

## Existing Files Modified
- `frontend/src/lib/api/endpoints.ts` (added timetable detail/action/import endpoint constants)
- `frontend/src/routes/paths.ts` (added `/timetable`)
- `frontend/src/routes/navigation.ts` (Timetable nav item moved from planned to available)
- `frontend/src/app/router/AppRouter.tsx` (protected Timetable route)
- `frontend/src/features/dashboards/student/StudentDashboard.tsx` (added “Open full timetable” link in existing timetable panel)

## Backend Endpoints Inspected
- `backend/timetable/models.py`
- `backend/timetable/serializers.py`
- `backend/timetable/views.py`
- `backend/timetable/services.py`
- `backend/timetable/urls.py`
- `backend/config/urls.py` (mount: `api/v1/timetable/`)

## Actual Endpoints Integrated
- `GET /api/v1/timetable/` (paginated list; admin/officer scoped by backend; supports filters)
- `GET /api/v1/timetable/{id}/` (detail; includes history)
- `POST /api/v1/timetable/` (create)
- `PATCH /api/v1/timetable/{id}/` (update)
- `DELETE /api/v1/timetable/{id}/` (delete)
- `GET /api/v1/timetable/my/` (student role, backend enrolment/class-group scoped published entries)
- `GET /api/v1/timetable/lecturer/` (lecturer/admin/officer; lecturer scoped to own entries)
- `GET /api/v1/timetable/class-group/{class_group_id}/` (queryset-scoped by backend role logic)
- `POST /api/v1/timetable/{id}/publish/`
- `POST /api/v1/timetable/{id}/unpublish/`
- `POST /api/v1/timetable/{id}/cancel/`

Also integrated (admin/officer manage mode): `POST /api/v1/timetable/import-csv-preview/`, `POST /api/v1/timetable/import-csv-commit/` via CSV import panel (preview + commit).

## Timetable Features Implemented
- Role-aware page (`/timetable`) with modes: My timetable (student), Lecturer timetable, My class timetable (CR), Manage all (admin/officer).
- Week view (7-day grid on desktop; stacked day cards on mobile), day view (day selector + ordered sessions), list view (table).
- Local search and filters: day, status, session type; admin manage mode also supports academic period/class group/course/lecturer IDs and published filter (all verified backend query params).
- Session details dialog with metadata + backend history.
- Management form (create/edit) using verified fields: course, academic period, class_group, lecturer, day_of_week, start/end time, venue, session_type, status, notes.
- Publish/unpublish/cancel/delete actions for authorized users; confirmation for cancel/delete; query invalidation after mutations.
- Loading, empty, error, and retry-safe states (React Query); disabled submit while pending.

## Role-Based Functionality
- **Student**: `GET /timetable/my/` only; read-only week/day/list/details. No edit controls.
- **CR**: `GET /timetable/class-group/{id}/` using authenticated student profile class group; read-only. No edit controls.
- **Lecturer**: `GET /timetable/lecturer/`; can create/edit own entries; publish/unpublish/cancel/delete limited by UI to own entries (backend also enforces).
- **Admin/Officer**: manage-all list with backend filters; create/edit/publish/unpublish/cancel/delete as backend permits. Admin can set lecturer ID; lecturer mode auto-uses own user ID.
- Route protected by existing auth + role guard (`RequireRoles` for all app roles).

## Scheduling Conflict Handling
- Backend is authoritative (`timetable.services.validate_entry/find_conflicts`).
- Frontend displays API validation messages and parses conflict payloads (`conflicts` arrays with `CLASS_GROUP` / `LECTURER` / `VENUE` and conflicting IDs) into readable messages.
- Form values preserved on failure (React Hook Form state retained); duplicate submits prevented by pending/disabled states.
- Relevant timetable/dashboard queries invalidated on successful mutations.

## Notification Integration Status
- Backend already triggers timetable notifications on publish/cancel via `notifications.services.safe_notify` (inspected). No frontend notification engine added.
- Timetable UI does not fabricate notifications; existing Notifications module remains planned/not implemented in frontend.

## Dashboard Integration
- Student dashboard: existing “Weekly timetable” panel retained (uses `/timetable/my/`) and now includes “Open full timetable” link to `/timetable`.
- Lecturer dashboard: existing teaching timetable panel retained (uses `/timetable/lecturer/`); full timetable available via nav/route.
- CR dashboard: no fake stats added; CR can access class timetable via `/timetable` role-aware page (class-group endpoint).
- Admin/Officer: timetable management accessible via nav/route (no invented stats).
- Lecturer dashboard: existing teaching timetable panel retained (uses `/timetable/lecturer/`); full timetable available via new nav/route.
- CR dashboard: no fake stats added; CR can access class timetable via `/timetable` role-aware page (uses class-group endpoint).
- Admin dashboard: no invented timetable stats added; timetable management accessible via nav/route.

## Dependencies Added
- None.

## Tests Executed / Results
- `cd frontend && npm run typecheck` — **PASS**
- `cd frontend && npm run lint` — **PASS** (0 errors; warnings only: existing `react-hook-form` incompatible-library warnings in Academics/Leadership, pre-existing pattern)
- `cd frontend && npm run build` — **PASS** (non-blocking chunk-size warning)

## Known Limitations / Missing Backend Capabilities
- No live backend integration test run (backend not running during batch).
- Timetable backend returns arrays for `my/lecturer/class-group` (not paginated) and paginated object for root list; frontend handles both.
- No backend endpoint for “today/upcoming” timetable summary; dashboards use existing verified list endpoints.
- No backend-provided academic/course/class/lecturer name lookup endpoint scoped for management form; admin/lecturer create/edit uses numeric IDs (backend validates).
- CSV import UI added (preview/commit) but requires admin/officer auth and correct CSV headers; not live-tested.
- No backend date-range/week filter params; week/day are UI presentations over returned entries.
- Venue is free-text (no venue entity/filter endpoint).
- CR timetable depends on `student_profile.class_group`; if missing, UI shows explicit empty/blocked state.

## Integration Blockers
- Backend/API not running locally for authenticated live E2E verification.
- No verified staff/course/class selector endpoints for friendly management form lookups (IDs required).

## Commands
```bash
cd ~/development/MU-SmartPath/frontend
npm run dev
npm run typecheck
npm run lint
npm run build
```
