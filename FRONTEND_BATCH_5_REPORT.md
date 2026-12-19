# FRONTEND BATCH 5 REPORT

## Scope

Batch 5 implemented the Leadership & Class Representative (CR) Management frontend module on top of the existing MU SmartPath frontend (Batches 0-4 preserved). No backend or database files were changed.

## Backend inspection / verified contracts

### Leadership (`/api/v1/leadership/`)

Verified router resources (`backend/leadership/urls.py`):
- `positions` -> `LeadershipPositionViewSet`
- `assignments` -> `LeadershipAssignmentViewSet`
- `class-representatives` -> `ClassRepresentativeAssignmentViewSet`

Permissions/behavior (`backend/leadership/views.py`, `accounts/permissions.py`):
- All three viewsets: `IsAuthenticated` + `IsAdminOrReadOnly` (authenticated read, admin/superuser write).
- Leadership assignments queryset supports filters: `user`, `position`, `is_active`.
- CR assignments queryset supports filters: `user`, `class_group`, `academic_period`, `is_active`.
- No role-scoped queryset narrowing for leadership/CR read endpoints (authenticated users can read records returned by endpoint; frontend applies conservative UI scoping where appropriate).

Verified model/serializer fields:
- LeadershipPosition (`leadership/models.py`, `serializers.py`): `id, code, name, description, is_active, created_at, updated_at`.
- LeadershipAssignment: `id, user, position, start_date, end_date, is_active, assigned_at`. Validation: `end_date >= start_date`.
- ClassRepresentativeAssignment: `id, user, class_group, academic_period, start_date, end_date, is_active, assigned_at`.
  - Serializer/business rules: `end_date >= start_date`; assignee must be student/CR-role user (or superuser); `class_group` must belong to `academic_period`; student profile class_group/programme must match assignment when profile exists; active uniqueness enforced for same class_group+academic_period (transaction lock + validation); on create assigns CR role (`Role.code=CR`) to user when present.

No verified backend support found for:
- leadership assignment scoping by faculty/department/organizational unit (position/assignment models have no such fields)
- CR search by name/registration number at API level (no search filter on leadership viewsets)
- CR/leadership assignment history endpoint (history represented by existing assignment records/status/dates only)
- dedicated “my assigned CR” endpoint
- lecturer/officer-to-class CR scoping endpoint
- CR contact/private profile endpoint

## Frontend implementation

### New module/files

- `frontend/src/features/leadership/types.ts` - verified leadership/CR types.
- `frontend/src/features/leadership/services/leadershipApi.ts` - real API service for positions/leadership assignments/CR assignments.
- `frontend/src/features/leadership/hooks/useLeadership.ts` - TanStack Query hooks + mutations/invalidation.
- `frontend/src/features/leadership/schemas.ts` - Zod schemas matching verified writable fields.
- `frontend/src/features/leadership/pages/LeadershipPage.tsx` - leadership & CR management UI (tabs, filters, tables, detail dialogs, admin create/edit dialogs).

### Routing/navigation integration

- Updated `frontend/src/routes/paths.ts` with `leadership`.
- Updated `frontend/src/app/router/AppRouter.tsx` with protected `/leadership` route for authenticated roles (`ADMIN, CR, LECTURER, OFFICER, STUDENT`); mutations remain admin-only in UI and backend-enforced.
- Updated `frontend/src/routes/navigation.ts`: Leadership moved from planned to available.

### Dashboard integration (Batch 3 preserved)

- Updated `frontend/src/features/dashboards/cr/CRDashboard.tsx`: added “My CR assignment” panel using verified `/leadership/class-representatives/` records filtered to current user; existing CR request workflow actions preserved.
- Updated `frontend/src/features/dashboards/student/StudentDashboard.tsx`: added “My class representative” panel using verified `/leadership/class-representatives/?class_group=<profile.class_group>&is_active=true` when student profile has class group.

### UX/behavior notes

- Admin can create/edit leadership positions, leadership assignments, and CR assignments.
- CR assignment form fields (verified): student user ID, class group, academic period, start/end dates, active status.
- Confirmations shown before deactivating active CR assignment and before creating active CR assignment (backend still enforces uniqueness/conflicts).
- Backend validation/conflict errors surfaced via normalized API errors.
- Detail dialogs show verified record fields; CR details include workflow reminder.
- Search is client-side on currently loaded records (backend has no name/reg search filters for these endpoints); status/position/class-group/period filters use backend query params where supported.
- “History” is represented by listing active/inactive records and assignment dates (no separate history endpoint).

## Request workflow integration

Preserved CR-mediated workflow: `Student → Assigned CR → Responsible Lecturer/Officer → Assigned CR → Student`.

- No Requests module rebuild/duplication.
- CR dashboard request actions remain unchanged (review/forward/return; original request text not edited).
- Leadership/CR module only provides CR-to-class assignment visibility and admin management.
- UI notes warn that deactivation/replacement must not transfer/expose confidential request history; frontend does not alter request records.

## Role/permission behavior

- ADMIN: manage positions/assignments/CR assignments; view all records.
- CR: read leadership/CR pages; UI scopes CR list to own assignment and same class group; sees own CR assignment on dashboard.
- STUDENT: read-only; UI scopes CR list to active CR for own class group; dashboard shows assigned CR for own class group (if profile has class_group).
- LECTURER/OFFICER: read-only; UI shows active CR assignments only to limit exposure. Backend does not provide lecturer/officer class-responsibility scoping for CR records - documented limitation.
- Backend remains final authorization authority.

## Tests / verification

Run in `frontend/`:

- `npm run typecheck` - PASS
- `npm run lint` - PASS (warnings only: existing `react-hook-form` incompatible-library warnings in AcademicsPage and same pattern in LeadershipPage; no errors)
- `npm run build` - PASS

Build output:
- `dist/assets/index-CsOZ4-zA.css` 35.16 kB (gzip 7.08 kB)
- `dist/assets/index-D8jsguM6.js` 648.47 kB (gzip 190.27 kB)
- non-blocking Vite chunk-size warning (>500 kB)

No new automated frontend test files were added because the project currently has no configured frontend test runner/scripts beyond typecheck/lint/build (per package.json). Existing backend leadership tests were not modified.

## Backend limitations / missing capabilities

- No backend endpoint/fields for leadership organizational unit (faculty/department) association or filtering.
- No backend search by leader/CR name or registration number on leadership endpoints; UI search is current-page only.
- No dedicated CR/leadership assignment history endpoint; history is inferred from stored records/dates/status.
- No dedicated “my assigned CR” endpoint; student view uses class-group filtered CR assignment query.
- No lecturer/officer-to-assigned-class scoping for CR assignments; backend returns readable records to authenticated users and frontend limits to active records for these roles.
- `/api/v1/users/` is admin-only, so non-admin UIs cannot resolve user names/reg numbers reliably; IDs are shown.
- No verified contact channel fields for CR beyond assignment record.
- Live backend not running during this batch; no live authenticated end-to-end CRUD verification.

## Files created/modified

Created:
- `frontend/src/features/leadership/types.ts`
- `frontend/src/features/leadership/services/leadershipApi.ts`
- `frontend/src/features/leadership/hooks/useLeadership.ts`
- `frontend/src/features/leadership/schemas.ts`
- `frontend/src/features/leadership/pages/LeadershipPage.tsx`
- `FRONTEND_BATCH_5_REPORT.md`

Modified:
- `frontend/src/routes/paths.ts`
- `frontend/src/app/router/AppRouter.tsx`
- `frontend/src/routes/navigation.ts`
- `frontend/src/features/dashboards/cr/CRDashboard.tsx`
- `frontend/src/features/dashboards/student/StudentDashboard.tsx`

## Exact commands

```bash
cd /home/golden-eagle/development/MU-SmartPath/frontend
npm install
npm run dev

# verification
npm run typecheck
npm run lint
npm run build
```
