# FRONTEND BATCH 6 REPORT

## Scope

Batch 6 implemented the Requests & Communication Management frontend module on top of the existing MU SmartPath frontend (Batches 0-5 preserved). No backend or database files were changed.

## Backend inspection / verified contracts

### Requests (`/api/v1/requests/`)

Verified resources (`backend/requests_management/urls.py`, `views.py`, `serializers.py`, `models.py`):
- `GET/POST /requests/categories/` (admin write; authenticated read/list per view)
- `GET/POST /requests/` (list/create; scoped by role in `get_queryset`)
- `GET /requests/{id}/` (scoped detail)
- `PATCH/PUT` direct update blocked (`405`): workflow actions only
- Workflow actions:
  - `POST /requests/{id}/cr-review/` `{note?}`
  - `POST /requests/{id}/forward/` `{responsible_officer_id, note?}`
  - `POST /requests/{id}/start-review/` `{note?}`
  - `POST /requests/{id}/respond/` `{response_text}`
  - `POST /requests/{id}/return-to-student/` `{note?}`
  - `POST /requests/{id}/resolve/` `{note?}`
  - `POST /requests/{id}/reject/` `{note?}`
- Attachments: `GET/POST /requests/{id}/attachments/` (multipart `file`)
  - Allowed extensions: `.pdf,.doc,.docx,.png,.jpg,.jpeg,.txt`; max 5MB.

Verified model/statuses:
- Statuses: `SUBMITTED_TO_CR, CR_REVIEW, FORWARDED_TO_OFFICER, IN_PROGRESS, RESPONDED, RETURNED_TO_STUDENT, RESOLVED, REJECTED` (+ legacy `SUBMITTED, UNDER_REVIEW, FORWARDED`).
- Priority: `LOW, NORMAL, HIGH, URGENT`.
- Request fields: `id, student, submitted_through_cr, responsible_officer, category, class_group, academic_period, subject, description, original_subject, original_description, priority, status, submitted_at, updated_at, resolved_at, attachments, history, responses`.
- History: `id, actor, actor_name, previous_status, new_status, action, note, created_at`.
- Response: `id, request, responder, responder_name, response_text, is_visible_to_student, returned_to_student_by, created_at, returned_at`.
- Attachment: `id, request, uploaded_by, file, original_filename, uploaded_at`.

Verified workflow rules:
- Only students create requests (`POST /requests/`).
- Student must belong to selected class group/profile context; active CR assignment required for class group+period; request auto-routed to active CR.
- CR actions require request CR ownership/admin (`cr-review`, `forward`, `return-to-student`).
- Forward target must be lecturer/officer/admin user; forward auto-moves SUBMITTED_TO_CR to CR_REVIEW then FORWARDED_TO_OFFICER.
- Responsible officer/lecturer/admin handles `start-review`/`respond`; `respond` stores response (not visible to student until CR returns it) and moves to RESPONDED.
- `return-to-student` marks latest unseen responses visible and moves to RETURNED_TO_STUDENT.
- `resolve` allowed for student owner, CR, or admin (after valid transition); `reject` allowed for CR/responsible officer/admin.
- Original subject/description protected; serializer rejects changes.
- Response visibility is scoped (student sees only `is_visible_to_student=true`).
- Notifications are emitted by backend on transitions (`notifications.services.safe_notify`) where configured.

## Frontend implementation

### New module/files

- `frontend/src/features/requests/types.ts` - verified request/category/attachment/history/response types.
- `frontend/src/features/requests/services/requestsApi.ts` - real API service (list/create/detail/actions/attachments upload).
- `frontend/src/features/requests/hooks/useRequests.ts` - TanStack Query hooks/mutations + invalidation.
- `frontend/src/features/requests/schemas.ts` - Zod schemas for create/forward/respond.
- `frontend/src/features/requests/components/RequestStatusBadge.tsx` - status badge.
- `frontend/src/features/requests/components/RequestTimeline.tsx` - chronological history timeline from backend history records.
- `frontend/src/features/requests/pages/RequestsPage.tsx` - role-aware requests workspace (list/filter/detail/create/actions/attachments).

### Routing/navigation integration

- Updated `frontend/src/routes/paths.ts` with `requests`.
- Updated `frontend/src/app/router/AppRouter.tsx` with protected `/requests` route for `ADMIN, CR, LECTURER, OFFICER, STUDENT`.
- Updated `frontend/src/routes/navigation.ts`: Requests moved from planned to available.

### Role-aware behavior

- STUDENT: can submit request (category/class group/period/subject/description/priority + optional attachment), sees own scoped requests, sees assigned CR routing hint (from verified CR assignment query), sees only responses returned by CR, can resolve when RETURNED_TO_STUDENT.
- CR: sees scoped requests (backend queryset), can mark reviewed, forward original request to responsible officer/lecturer user ID, return official response to student, reject (where allowed). Cannot edit original request/response text.
- LECTURER/OFFICER: sees requests routed to them (backend queryset), can start review, submit official response, reject where allowed.
- ADMIN: sees all requests; UI allows admin to perform role-gated actions where backend permits.

### Request details / communication timeline

- Shows original subject/description (immutable), status/priority, IDs, category/class/period, attachments, official responses, and backend history timeline.
- Distinguishes internal response visibility (`Internal until CR returns it to student`) vs student-visible returned response.
- Actions shown conditionally by role + request status; backend remains final authority.

### Attachments

- Upload uses real multipart `POST /requests/{id}/attachments/` with client-side type/size checks matching backend rules (pdf/doc/docx/png/jpg/jpeg/txt, max 5MB).
- Attachment links use backend-returned file URL; protected-media access depends on backend/media serving config.

## Dashboard/notification integration

- Existing Batch 3 dashboards already display request counts/lists and CR request actions using verified request endpoints; preserved.
- Batch 6 requests module uses its own verified services/hooks; dashboard logic was not duplicated or removed.
- Backend emits request notifications on workflow transitions; existing notifications dashboard/query remains the display surface (no fake SMS/push/email claims).

## CR-mediated workflow verification

Preserved and enforced in UI:
- Student submission only; routed to assigned CR by backend.
- No direct student-to-lecturer/officer submission route.
- CR forwards original request (no original content edit controls).
- Officer/lecturer submits official response; student sees it only after CR `return-to-student`.
- Timeline/history rendered from backend `history` records.

Live end-to-end workflow was not executed because backend was not running during this batch.

## Verification

Run in `frontend/`:
- `npm run typecheck` - PASS
- `npm run lint` - PASS (warnings only: existing `react-hook-form` incompatible-library warnings in Academics/Leadership pages; no errors)
- `npm run build` - PASS

Build output:
- `dist/assets/index-CqmZCMC-.css` 35.47 kB (gzip 7.13 kB)
- `dist/assets/index-CFjTEMFP.js` 669.87 kB (gzip 194.62 kB)
- non-blocking Vite chunk-size warning (>500 kB)

## Limitations / known issues

- Backend not running at `127.0.0.1:8000`; no live authenticated end-to-end request workflow/attachment upload verification.
- No verified user/staff directory endpoint for friendly names; responsible officer/lecturer selection uses numeric user ID (as backend requires).
- Request categories are loaded from backend; if none exist, students cannot select a category (no fake categories added).
- Student request submission requires active CR assignment and matching class group/period per backend rules.
- Attachment "Open" uses backend file URL; if media is protected by auth/session rules, direct link behavior depends on backend deployment.
- No frontend automated test runner configured in package.json; no new test files added.
- Dashboard request panels still use shared dashboard API helpers (existing Batch 3 pattern) rather than importing Batch 6 request hooks; both use verified endpoints.

## Files created/modified

Created:
- `frontend/src/features/requests/types.ts`
- `frontend/src/features/requests/services/requestsApi.ts`
- `frontend/src/features/requests/hooks/useRequests.ts`
- `frontend/src/features/requests/schemas.ts`
- `frontend/src/features/requests/components/RequestStatusBadge.tsx`
- `frontend/src/features/requests/components/RequestTimeline.tsx`
- `frontend/src/features/requests/pages/RequestsPage.tsx`
- `FRONTEND_BATCH_6_REPORT.md`

Modified:
- `frontend/src/routes/paths.ts`
- `frontend/src/app/router/AppRouter.tsx`
- `frontend/src/routes/navigation.ts`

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
