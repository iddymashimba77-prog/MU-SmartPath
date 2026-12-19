# FRONTEND_BATCH_12_REPORT

## 1. Files created
- `frontend/src/features/forum/types.ts` — verified forum TS types for categories, topics, posts, replies, attachments, reactions, reports, moderation payloads, pagination, and list params.
- `frontend/src/features/forum/schemas/forumSchemas.ts` — Zod schemas for topic create/edit, post create/edit, and report create; includes backend-matching rule that course-based topics require a course and university-wide topics cannot have a course.
- `frontend/src/features/forum/utils.ts` — role/permission UI helpers, status tones/labels, date/byte formatting, attachment extension/size validation, protected-download filename helper, and API error normalization.
- `frontend/src/features/forum/services/forumApi.ts` — Axios service using verified `/api/v1/forum/` endpoints only, including multipart attachment upload and protected blob download.
- `frontend/src/features/forum/hooks/useForum.ts` — React Query keys, queries, and mutations for categories, topics, posts, reports, topic moderation, post edit/hide, reactions, reporting, uploads, and report review; invalidates forum/dashboard/notification caches after mutations.
- `frontend/src/features/forum/components/ForumPagination.tsx` — shared backend pagination control for topics/reports.
- `frontend/src/features/forum/components/ForumSkeleton.tsx` — loading state for forum lists.
- `frontend/src/features/forum/components/ForumTopicCard.tsx` — topic list card with title/status/type/course/author/post count and conditional edit/archive controls.
- `frontend/src/features/forum/components/ForumTopicForm.tsx` — topic create/edit form with category/course/period/type/status/university-wide fields and Zod validation.
- `frontend/src/features/forum/components/ForumPostCard.tsx` — post/reply card with one-level replies, reactions, edit, report, hide, and nested attachments.
- `frontend/src/features/forum/components/ForumAttachmentList.tsx` — attachment list, client-side validation, protected blob download, and authorized upload control.
- `frontend/src/features/forum/components/ForumModerationQueue.tsx` — backend-scoped report queue with DISMISS/HIDE/REMOVE/RESTORE review dialog.
- `frontend/src/features/forum/pages/ForumPage.tsx` — forum landing page with backend filtering/search/pagination, topic create/edit/archive, and moderation queue.
- `frontend/src/features/forum/pages/ForumDetailPage.tsx` — topic detail, posts/replies, reply composer, reactions, reports, attachments, edit, close, lock, pin/unpin, and archive.
- `frontend/src/features/forum/pages/ForumPostRedirectPage.tsx` — notification destination helper route that resolves a post to its topic and anchors to the post.

## 2. Files modified
- `frontend/src/lib/api/endpoints.ts` — added verified forum detail/action endpoint builders; no fake endpoints added.
- `frontend/src/routes/paths.ts` — added `forum` (`/forum`) and `forumPost` (`/forum/post/{id}`) paths.
- `frontend/src/routes/navigation.ts` — changed Forum from planned to available for all authenticated roles and noted separation from the CR-mediated request/appointment workflows.
- `frontend/src/app/router/AppRouter.tsx` — added protected `/forum`, `/forum/:discussionId`, and `/forum/post/:postId` routes.
- `frontend/src/features/notifications/utils/navigation.ts` — mapped `discussion_topic` / `discussion_post` related objects and forum metadata to forum detail/post routes.
- `frontend/src/features/dashboards/student/StudentDashboard.tsx` — added a real Discussion Forum shortcut card linking to `/forum`; no fake forum stats were added.

## 3. Forum endpoints used
- `GET /api/v1/forum/categories/`
- `GET /api/v1/forum/topics/`
- `POST /api/v1/forum/topics/`
- `GET /api/v1/forum/topics/{id}/`
- `PATCH /api/v1/forum/topics/{id}/`
- `DELETE /api/v1/forum/topics/{id}/` (backend archives topic)
- `POST /api/v1/forum/topics/{id}/close/`
- `POST /api/v1/forum/topics/{id}/lock/`
- `POST /api/v1/forum/topics/{id}/pin/`
- `GET /api/v1/forum/topics/{id}/posts/`
- `POST /api/v1/forum/topics/{id}/posts/`
- `GET /api/v1/forum/posts/{id}/`
- `PATCH /api/v1/forum/posts/{id}/`
- `DELETE /api/v1/forum/posts/{id}/` (backend hides post)
- `POST /api/v1/forum/posts/{id}/reactions/`
- `POST /api/v1/forum/posts/{id}/report/`
- `POST /api/v1/forum/posts/{id}/attachments/` (multipart `file`)
- `GET /api/v1/forum/reports/`
- `POST /api/v1/forum/reports/{id}/review/`
- `GET /api/v1/forum/attachments/{id}/download/`
- Supporting verified endpoint for course options: `GET /api/v1/library/materials/my-courses/`

## 4. Frontend structure for forum
- `features/forum/types.ts`: matches backend serializer fields and keeps request payloads separate from response records.
- `features/forum/services/forumApi.ts`: single Axios service layer; pages/components do not construct API URLs.
- `features/forum/hooks/useForum.ts`: query keys and mutation hooks with centralized invalidation.
- `features/forum/pages/ForumPage.tsx` and `ForumDetailPage.tsx`: route-level pages following the existing single-page-with-dialogs pattern.
- `features/forum/pages/ForumPostRedirectPage.tsx`: handles notification links to posts without inventing a new backend endpoint.
- Components are split by responsibility (topic card/form, post card, attachments, moderation queue, pagination, skeleton) and reuse existing UI primitives.
- No fake records, fake statistics, or unsupported routes were added.

## 5. Role access supported
- `ADMIN` / `OFFICER`: can create topics (including university-wide), browse all topics/reports, edit/archive/close/lock/pin topics, hide posts, and review reports per backend rules.
- `LECTURER`: can create course topics/announcements for assigned courses, moderate assigned-course topics, post in unlocked/active topics, see reports scoped to assigned courses, and review those reports.
- `STUDENT`: can create course topics for enrolled courses, browse visible topics, post/reply, edit own posts when the topic is unlocked, react, report, and upload attachments to own posts.
- `CR`: routed as an authenticated role, but cannot create topics; sees topics made visible by backend (university-wide/course-none topics) and can react/report/post where backend allows. No CR-specific forum permission was fabricated.
- Backend remains final authority; frontend role/state helpers only hide/disable unauthorized UI actions.

## 6. Filtering, search, and pagination
- Topic list uses backend-supported `page`, `search`, `category`, `course`, `topic_type`, `academic_period`, and `status` filters; `status` is shown only to admins/officers because backend ignores it for other roles.
- Search is debounced (350ms) and resets to page 1 when the debounced value changes.
- Categories come from backend `GET /forum/categories/`; course options come from verified `GET /library/materials/my-courses/`; academic periods come from the existing academics endpoint.
- Topic and report lists consume DRF paginated responses (`count`, `next`, `previous`, `results`) and render shared pagination controls.
- Topic posts are consumed as the plain array returned by `GET /topics/{id}/posts/`; no invented pagination was added there.

## 7. Category support
- Uses backend categories returned by `GET /forum/categories/` (backend seeds defaults on access).
- No hardcoded fake category IDs; UI renders backend-returned category IDs/names.
- Topic type and status labels are rendered from backend enum values.

## 8. Protected download behavior
- Downloads go through `GET /api/v1/forum/attachments/{id}/download/` with Axios `responseType: 'blob'` and the existing auth interceptor.
- No direct `/media/` URL, serializer `download_url`, or storage path is used for browser download.
- Filename is extracted from `Content-Disposition` when present; otherwise a stable fallback is used.
- Upload accept hint and client validation enforce backend-allowed extensions (`.pdf,.txt,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg`) and 10MB maximum; backend validates extension, MIME, and size authoritatively.

## 9. Workflow actions implemented
- Create/edit/archive topic; close/lock/pin/unpin topic with moderation reason.
- Create root post; create one-level reply only (backend thread-depth rule prevents a second nested reply).
- Edit own post or moderator edit; hide post (backend DELETE behavior); archive topic (backend DELETE behavior).
- Toggle LIKE/HELPFUL reactions; UI reflects mutation response counts and acknowledges that the post serializer does not expose per-user reaction state.
- Report post and review reports with DISMISS/HIDE/REMOVE/RESTORE.
- Upload/download forum attachments through protected endpoints.
- Notification destination mapping for `discussion_topic` and `discussion_post` related objects.

## 10. Verification results
- `cd frontend && npm run typecheck` — PASS.
- `cd frontend && npm run lint` — PASS with existing warnings only (0 errors). Warnings remain in `src/features/academics/pages/AcademicsPage.tsx` and `src/features/leadership/pages/LeadershipPage.tsx`; no new Batch 12 warnings remain.
- `cd frontend && npm run build` — PASS. Existing non-blocking chunk-size warning remains (`dist/assets/index-CIoXyqDp.js` ~838 kB minified; >500 kB warning).

## 11. Backend blockers
- Backend was not started in this session and live authenticated forum E2E was not executed.
- No backend/forum code changes were made.
- MariaDB automated-test DB limitation from earlier context remains (`test_mu_smartpath_db` access denied), so backend tests were not used for this frontend-only batch.
- Forum category reads seed defaults as backend behavior; frontend does not duplicate that seeding.
- No verified forum-specific course-list endpoint exists; course options are sourced from the verified library `my-courses` endpoint.

## 12. Assumptions / limitations
- No fake stats/widgets, no invented endpoints, no localStorage persistence, and no direct public file URLs.
- Topic list/category/report responses are paginated; topic posts are plain arrays; both shapes are handled per backend.
- The backend post serializer returns reaction counts but not the current user's reaction selection; UI derives a local toggle state from mutation responses only.
- Locked topics allow assigned lecturers/admin/officer posting per backend; closed/archived topics allow only admin/officer posting. UI mirrors that rule.
- No topic reopen/unlock/pin-history endpoint exists; UI only shows actions that have verified backend actions.
- No real-time notifications, PDF/Office preview, or upload progress percentage was added.
- Existing lint warnings and bundle-size warning were not introduced by Batch 12.
- Implemented as two main forum routes plus one redirect route, matching existing frontend conventions; Batch 13 was not started.

## 13. Files that should NOT be committed yet
- Entire uncommitted working tree is still user-managed; this batch did not commit anything.
- Batch 12 frontend changes are ready for user review but should be committed only when explicitly requested.
- Do not commit unrelated/parallel local changes outside Batch 12 scope without user instruction.
