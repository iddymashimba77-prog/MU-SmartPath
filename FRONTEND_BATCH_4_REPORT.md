# FRONTEND BATCH 4 REPORT

## Scope

Batch 4 implemented the Academic Management and Student Profiles module on top of the existing MU SmartPath frontend (Batches 0-3 preserved). No backend or database files were changed.

## Backend inspection / verified contracts

### Academics (`/api/v1/academics/`)

Verified router resources (`backend/academics/urls.py`): `campuses`, `faculties`, `departments`, `programmes`, `academic-periods`, `courses`, `class-groups`, `enrolments`, `lecturer-assignments`.

Permissions/behavior (`backend/academics/views.py`):
- Base permission: `IsAuthenticated` + `IsAdminOrReadOnly` (authenticated users can read; admin/superuser can create/update/delete).
- `StudentCourseEnrolmentViewSet`: admin sees all; lecturer sees enrolments for own assignments; student sees own enrolments.
- `LecturerCourseAssignmentViewSet`: admin sees all; lecturer sees own assignments; student sees assignments for own active enrolments.
- Search/ordering filters exist on viewsets (e.g. campus/faculty/department/programme/course/class-group/period fields; enrolment/assignment ids and related codes).

Verified model/serializer fields (backend `academics/models.py`, `academics/serializers.py`):
- Campus: `id, name, code, address, is_active, created_at, updated_at`
- Faculty: `id, campus, name, code, description, is_active, created_at, updated_at`
- Department: `id, faculty, name, code, description, is_active, created_at, updated_at`
- Programme: `id, department, name, code, description, duration_years, is_active, created_at, updated_at`
- AcademicPeriod: `id, name, academic_year, period_type, start_date, end_date, is_current, is_active, created_at, updated_at`
- Course: `id, department, name, code, description, credit_units, is_active, created_at, updated_at`
- ClassGroup: `id, programme, academic_period, name, year_of_study, group_code, is_active, created_at, updated_at`
- StudentCourseEnrolment: `id, student, course, academic_period, class_group, enrolled_at, is_active` (`student`/`enrolled_at` read-only on serializer)
- LecturerCourseAssignment: `id, lecturer, course, academic_period, class_group, assigned_at, is_active` (`assigned_at` read-only)

### Accounts / profiles (`/api/v1/auth/*`, `/api/v1/users/`, `/api/v1/roles/`)

Verified (`backend/accounts/*`):
- Auth endpoints used by frontend remain: login/refresh/logout/me.
- `UserViewSet` is admin-only (`IsAuthenticated + IsAdminRole`) with list/create/retrieve and role assignment actions.
- `MeSerializer` returns user + `roles` + `student_profile` + `staff_profile`.
- StudentProfile fields: `id, registration_number, programme, class_group, status, created_at, updated_at`.
- StaffProfile fields: `id, staff_number, department, status, created_at, updated_at`.
- User create supports nested `student_profile`/`staff_profile` and role assignment; role-specific profile requirements enforced for STUDENT/LECTURER/OFFICER creation.

### Registration/verification/profile-edit support check

No verified backend endpoint found for:
- public/student self-registration workflow
- registration verification workflow
- student self-profile edit endpoint
- staff directory endpoint for CR/lecturer use

The frontend therefore does not simulate those workflows.

## Frontend implementation

### New module/files

- `frontend/src/features/academics/types.ts` - typed academic entities/pagination params.
- `frontend/src/features/academics/services/academicsApi.ts` - real API service for all verified academics resources.
- `frontend/src/features/academics/hooks/useAcademics.ts` - TanStack Query hooks + invalidation.
- `frontend/src/features/academics/schemas.ts` - Zod form schemas matching verified writable fields.
- `frontend/src/features/academics/components/AcademicDataTable.tsx` - reusable table/list block with loading/error/empty/action states.
- `frontend/src/features/academics/pages/AcademicsPage.tsx` - academic structure/period/course/class-group/enrolment/assignment UI with admin-managed create/edit dialogs.
- `frontend/src/features/students/types.ts` - user/student profile types for verified account records.
- `frontend/src/features/students/services/studentsApi.ts` - users list/detail API service.
- `frontend/src/features/students/hooks/useStudents.ts` - user query hooks.
- `frontend/src/features/students/pages/StudentsPage.tsx` - admin-only student profile record visibility (read-only).
- `frontend/src/features/students/pages/MyProfilePage.tsx` - authenticated user profile view from `/auth/me`.
- `frontend/src/components/ui/Select.tsx`, `frontend/src/components/ui/Textarea.tsx` - reusable form controls used by academics forms.

### Routing/navigation integration

- Updated `frontend/src/routes/paths.ts` with `academics`, `students`, `profile`.
- Updated `frontend/src/app/router/AppRouter.tsx`:
  - `/academics` protected for all authenticated roles (`ADMIN, CR, LECTURER, OFFICER, STUDENT`) for read access; admin-only mutations enforced in UI and by backend.
  - `/students` protected for `ADMIN` (matches backend users endpoint permission).
  - `/profile` protected for all authenticated roles.
- Updated `frontend/src/routes/navigation.ts`: Academics, Students, My Profile moved from planned to available with role-aware visibility.
- Updated `frontend/src/lib/api/endpoints.ts` with `users.list/detail` aliases (kept existing accounts endpoints intact).

### Behavior/UX notes

- Academic pages use real API-backed lists and forms (no mock data).
- Admin can create/edit academic structures/periods/courses/class groups/enrolments/assignments through verified endpoints.
- Non-admin users can view academic data where backend allows; mutation controls are hidden.
- Enrolment/assignment create/edit uses IDs for student/staff profile because backend accepts IDs and no verified directory endpoint exists for name lookup; UI labels this clearly.
- Students page is read-only and explicitly documents missing registration/verification workflow endpoint.
- My Profile is read-only and explicitly documents missing self-profile edit endpoint.
- Existing CR-mediated request workflow was not changed.

## Verification

Run in `frontend/`:

- `npm run typecheck` - PASS
- `npm run lint` - PASS (9 warnings: existing `react(incompatible-library)` warnings for `react-hook-form` `watch`/resolver usage in `AcademicsPage.tsx`; no errors)
- `npm run build` - PASS

Build output:
- `dist/assets/index-BT-4985H.css` 35.06 kB (gzip 7.05 kB)
- `dist/assets/index-BSoJswDV.js` 629.40 kB (gzip 186.82 kB)
- non-blocking Vite chunk-size warning (>500 kB)

## Limitations / blocked items

- Backend not running at `127.0.0.1:8000`; live authenticated API CRUD flows were not exercised end-to-end.
- No verified student self-registration or registration-verification workflow endpoint; not implemented/simulated.
- No verified student self-profile edit endpoint; profile pages are read-only.
- No verified staff/student directory endpoint for friendly name selection in enrolment/assignment forms; ID inputs used.
- `/students` is admin-only because backend `/api/v1/users/` is admin-only; cannot provide CR/lecturer student-directory view without backend support.
- Existing Vite large-chunk warning remains (no code-splitting changes made in this batch).

## Batch 5+ not implemented

No timetable, requests, appointments, attendance, notifications, forum, office-hours, regulations, events, study planner, announcements, analytics, or administration CRUD work beyond existing Batch 3 dashboard reads was added.
