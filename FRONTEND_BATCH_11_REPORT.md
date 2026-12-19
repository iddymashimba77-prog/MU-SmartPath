# FRONTEND_BATCH_11_REPORT

## 1. Files created
- `frontend/src/features/library/types.ts` — verified library TS types (category/material/attachment/history/paginated/list params).
- `frontend/src/features/library/services/libraryApi.ts` — verified `/api/v1/library/` API calls only (categories, my-courses, materials CRUD/list, my-library, upload, submit/review/publish/unpublish/archive, protected attachment download with `course` query + blob handling).
- `frontend/src/features/library/hooks/useLibrary.ts` — React Query hooks/mutations + cache invalidation for library, dashboards, notifications.
- `frontend/src/features/library/utils.ts` — small display helpers (bytes/date/status tone/filename helper).
- `frontend/src/features/library/pages/LibraryPage.tsx` — role-aware Digital Library UI (student course-first flow + category-grouped materials + details/download; staff/admin/officer management/review/upload/publication flows).

## 2. Files modified
- `frontend/src/lib/api/endpoints.ts` — already contained verified `library` endpoints; kept as source of truth (no fake endpoints added).
- `frontend/src/routes/paths.ts` — added `library` path (`/library`).
- `frontend/src/routes/navigation.ts` — changed Library module from planned to available for all verified roles.
- `frontend/src/app/router/AppRouter.tsx` — added protected `/library` route -> `LibraryPage`.
- `frontend/src/features/dashboards/student/StudentDashboard.tsx` — added real "My library" dashboard panel using verified `GET /library/materials/my-library/` and link to `/library`.

## 3. Library endpoints used
- `GET /api/v1/library/categories/`
- `GET /api/v1/library/materials/`
- `POST /api/v1/library/materials/`
- `GET /api/v1/library/materials/{id}/`
- `PATCH /api/v1/library/materials/{id}/`
- `DELETE /api/v1/library/materials/{id}/` (admin/officer draft-only per backend rule)
- `GET /api/v1/library/materials/my-courses/`
- `GET /api/v1/library/materials/my-library/`
- `POST /api/v1/library/materials/{id}/upload-attachment/` (multipart `file`)
- `POST /api/v1/library/materials/{id}/submit/`
- `POST /api/v1/library/materials/{id}/review/` (`approve`, `reason`)
- `POST /api/v1/library/materials/{id}/publish/`
- `POST /api/v1/library/materials/{id}/unpublish/`
- `POST /api/v1/library/materials/{id}/archive/`
- `GET /api/v1/library/attachments/{id}/download/?course=<id>` (protected download; `course` required for student access)

## 4. Frontend structure for library
- `features/library/types.ts`: strict-ish types matching backend serializer fields (`LearningMaterial`, `MaterialAttachment`, `MaterialApprovalHistory`, `MaterialCategory`).
- `features/library/services/libraryApi.ts`: Axios service layer only; no direct endpoint strings in pages/components except route links.
- `features/library/hooks/useLibrary.ts`: query keys + `useQuery/useMutation` hooks.
- `features/library/pages/LibraryPage.tsx`: consolidated page-level UI (course selector, category-grouped materials, details dialog, upload/review dialogs, management actions). Implemented as one route-consistent page rather than separate Student/Course/Details/Management/Upload/Edit routes to match existing app conventions; no dead routes added.
- `features/library/utils.ts`: formatting/status helpers.
- No fake stats/widgets; only verified list/detail/action/download flows.

## 5. Role access supported
- `STUDENT`: must select a registered course first (from verified `my-courses`); sees only published materials for that entitled course via backend `my-library` filters; can view details and download attachments with course context; cannot manage/review.
- `LECTURER`: can list/create/edit own draft/rejected/unpublished materials for assigned courses (backend-enforced), upload attachments, submit, archive own materials; cannot approve/publish/unpublish/reject.
- `OFFICER` / `ADMIN`: can view/manage/review materials per backend rules; can approve/reject/publish/unpublish/archive; admin/officer can delete draft materials.
- `CR`: routed as authenticated role (nav/route allows all roles) but no management actions shown; backend library permission logic is role-specific (admin/officer/lecturer/student) so CR behavior is backend-determined (likely limited/no student-library entitlement).
- Backend remains final authority; frontend hides/disables unauthorized actions.

## 6. Course-based filtering behavior
- Student page requires selecting a registered course before fetching/browsing materials; uses verified `GET /library/materials/my-courses/` then `GET /library/materials/my-library/?course=...` with optional `search`/`category`.
- Staff/admin page uses `GET /library/materials/` with `search/category/course/status` and page params (backend pagination).
- Create/edit form loads course options from verified `GET /library/materials/my-courses/` (lecturer assignments / active courses for admin-officer).
- Download uses selected course context when a material is mapped to multiple courses; auto-selects when only one course is mapped or defaults to the student-selected course. Student download always sends `course` query (backend requires it).

## 7. Category support
- Uses backend categories from `GET /library/categories/` (backend seeds defaults on access): `Past Papers`, `Textbooks`, `Researches`, `PowerPoint presentations`, `PDF Documents`.
- No hardcoded fake category IDs; UI renders backend-returned category names/IDs.
- Status/category labels shown from backend values.

## 8. Protected download behavior
- Downloads go through `GET /api/v1/library/attachments/{id}/download/` with Axios `responseType: 'blob'` and auth interceptor.
- Student download includes required `course` query param; backend validates entitlement + published status + material-course mapping.
- Non-student users also go through protected endpoint; backend validates view/manage access.
- No direct `/media/` links, no public file URLs, no storage path bypass.
- Frontend extracts filename from `Content-Disposition` when present and triggers browser download.
- Client-side upload validation enforces allowed extensions and 20MB max before submit; backend remains authoritative.

## 9. Workflow actions implemented
- Create material (multipart not needed; JSON create).
- Edit material (PATCH) for allowed statuses/owners.
- Upload attachment (multipart `file`) with client-side accept hint (`.pdf,.ppt,.pptx,.doc,.docx,.txt`); backend validates extension/MIME/content/size.
- Submit (`POST /submit/`).
- Review approve/reject (`POST /review/` with `approve`, `reason`; rejection reason required in UI and backend).
- Publish (`POST /publish/`).
- Unpublish (`POST /unpublish/`).
- Archive (`POST /archive/`).
- Delete draft (admin/officer only, backend also restricts).
- Detail dialog shows metadata and approval history from material detail payload.

## 10. Verification results
- `cd frontend && npm run typecheck` — PASS.
- `cd frontend && npm run lint` — PASS with existing warnings only (0 errors). Warnings remain in `src/features/academics/pages/AcademicsPage.tsx` and `src/features/leadership/pages/LeadershipPage.tsx` (`react-hook-form` incompatible-library / React Compiler memoization note). Initial library lint warning (`react-hooks/exhaustive-deps` in `LibraryPage.tsx`) was fixed.
- `cd frontend && npm run build` — PASS. Existing non-blocking chunk-size warning remains (`dist/assets/index-DgjYrVOc.js` ~798 kB minified; >500 kB warning).

## 11. Backend blockers
- Backend was not started in this session and live authenticated E2E was not executed.
- No backend/library code changes were made.
- Library backend uses DRF default permissions/pagination globally; endpoints inspected are compatible with existing frontend API client.
- Download endpoint requires `course` query for students (enforced) — frontend handles this; materials mapped to multiple courses require user course selection before download.
- `MaterialCategoryViewSet` seeds defaults on access (side effect on read) — existing backend behavior, not changed.
- No verified library notification preference/read-model beyond existing notifications module; library actions use existing notification service on backend.

## 12. Assumptions / limitations
- No backend tests were run in this session (frontend-only batch). Prior known MariaDB test DB limitation remains from earlier context.
- `CR` has no dedicated backend library role rule; frontend does not fabricate CR-specific library behavior.
- Lecturer/admin list endpoint is paginated (`PaginatedResponse`); student `my-library` returns a plain array per backend view — UI handles both shapes.
- Material detail/history is shown from list payload/detail modal data already returned by serializer; no separate history endpoint was invented.
- For multi-course materials, frontend asks user to pick course context for download because backend requires/validates course context for student access and validates mapping.
- No upload progress percentage (browser/axios upload progress not wired); no PDF/Office preview (would risk exposing protected files / needs extra deps); protected download is provided.
- No fake download counts/analytics.
- Existing lint warnings and bundle-size warning were not introduced by Batch 11.
- Implemented as a single `/library` page with dialogs/sections (not separate route pages per suggested structure) to stay consistent with existing frontend patterns.

## 13. Files that should NOT be committed yet
- Entire uncommitted working tree is still user-managed; this batch did not commit anything.
- Batch 11 frontend changes are ready for user review but should be committed only when explicitly requested.
- Do not commit unrelated/parallel local changes outside Batch 11 scope without user instruction.
