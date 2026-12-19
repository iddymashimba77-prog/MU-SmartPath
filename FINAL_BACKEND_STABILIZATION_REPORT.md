# MU-SmartPath Final Backend Stabilization Report

**Date:** 2026-12-16  
**Scope:** Post-Batch 10 stabilization pass (no frontend, no rebuild of completed modules).  
**Constraint compliance:** No existing DB credentials/privileges changed; no DB reset/drop; no data deletion; no destructive ops against `mu_smartpath_db`; no new migrations.

## 1. Initial Audit Findings (from Batch 7–10 audit)

- Batch 7 (Forum/Office Hours): Complete backend MVP.
- Batch 8 (Regulations/Events/Study Planner/Announcements): Complete backend MVP.
- Batch 9 (Analytics/Admin): Complete backend MVP.
- Batch 10 (Hardening/Docs/Handover): Partially complete.
- Key gaps: MariaDB automated test DB creation blocked for `mu_admin`; no generated OpenAPI schema package; office-hours/appointments linkage not fully integration-proven; production deployment/security not runtime-proven; notifications synchronous/no worker/no real external providers; frontend API contract not formally frozen.

## 2. Work Completed During Stabilization

**Preserved:** All existing apps/modules, routes, models, migrations, data, and workflows unchanged in architecture. No new migrations.

**Code/config changes (minimal):**
- `config/settings.py`: added `drf_spectacular` + `DEFAULT_SCHEMA_CLASS`; added JWT auth fallback for OpenAPI/auth flexibility; added `ScopedRateThrottle` + `auth` throttle rate; tightened CORS defaults (`CORS_ALLOW_ALL_ORIGINS=False`, trimmed origins).
- `config/urls.py`: added admin-only schema/docs endpoints (`/api/v1/schema/`, `/api/v1/docs/`, `/api/v1/redoc/`).
- `config/api_docs.py` (new): admin-only Spectacular views + OpenAPI auth extension for `accounts.authentication.CookieJWTAuthentication`.
- `config/test_settings_mariadb.py` (new): safe optional MariaDB test settings using dedicated `DB_TEST_NAME` (default `test_mu_smartpath_db`), refuses to point at `DB_NAME`; disables throttles for tests; no DB creation/privilege changes.
- `accounts/views.py`: added `throttle_scope="auth"` to login/refresh/logout; added last-admin protection to legacy `DELETE /api/v1/users/{id}/roles/{role_id}/` endpoint (matches existing admin API protection).
- `accounts/tests.py`: added regression test for last-admin role-removal protection.
- `office_hours/tests.py`: added regression test proving a shared booked `AppointmentSlot` (normal appointment) blocks office-hour booking.
- `.env.example`: added `DRF_THROTTLE_AUTH`; added commented `DB_TEST_NAME` guidance.
- `requirements.txt`: added `drf-spectacular==0.29.0` (installed in venv).

## 3. MariaDB Testing Strategy

**Current state (verified):**
- Dev DB: MariaDB `mu_smartpath_db` via `.env` (default settings). 
- Automated tests currently run on SQLite via `config.test_settings.py` (`test_db.sqlite3`).
- Prior known blocker remains: `mu_admin` cannot `CREATE/DROP` test DB (`test_mu_smartpath_db`) — not bypassed.

**Safest available solution (recommended):** pre-created dedicated MariaDB test database + `--keepdb`.
- Django supports this pattern: configure `DATABASES['default']['TEST']['NAME']` to an existing DB and run tests with `--keepdb` so Django does not create/drop databases.
- Implemented config: `config/test_settings_mariadb.py` (uses env `DB_TEST_NAME`, default `test_mu_smartpath_db`; fails fast if same as `DB_NAME`).

**Minimum DBA action required (manual, outside this task):**
- Create dedicated empty DB (e.g. `test_mu_smartpath_db`) with utf8mb4.
- Grant minimum privileges to a dedicated test user (preferred) or approved user on that test DB only: `SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES, CREATE TEMPORARY TABLES` on `test_mu_smartpath_db.*` (DROP needed only if Django drops test tables; `--keepdb` avoids DB drop but table management may still occur). Do not grant on `mu_smartpath_db`.
- No credential/privilege changes were made by this task.

**CI alternative:** run an isolated ephemeral MariaDB service in CI (container) with a disposable DB/user; point CI env vars to it; use `--keepdb` or allow create/drop only inside that isolated service. No production/dev DB access required.

**Not executed (blocked by policy/privileges):** MariaDB test DB creation, privilege grants, and MariaDB test run against real MariaDB.

## 4. OpenAPI Documentation Status

**Status: Implemented (admin-protected), with schema warnings.**

- Added `drf-spectacular==0.29.0` and configured `AutoSchema`.
- Endpoints (versioned, admin-only via `IsAdminOnly`): 
  - `GET /api/v1/schema/` (OpenAPI schema)
  - `GET /api/v1/docs/` (Swagger UI)
  - `GET /api/v1/redoc/` (Redoc)
- Auth documented in schema extension: JWT Bearer access token; refresh via HttpOnly cookie on `/api/v1/auth/*`.
- Schema generation command succeeded (`python manage.py spectacular --file /tmp/schema.yml`, exit 0; file generated).
- **Limitation:** Spectacular reported warnings/errors during generation (452 warnings / 135 errors reported by tool; many are type-hint/serializer inference issues on existing endpoints). Schema file is generated but not fully clean; endpoint coverage should be treated as "generated with warnings" until serializer/typing annotations are improved. No existing API routes were renamed/changed.

## 5. Office Hours / Appointments Integration Findings

**Evidence inspected:** `office_hours/services.py` + models, `appointments/models.py` + `appointments/services.py` + views.

**Findings:**
- Office hours reuse `appointments.StaffAvailability` and `appointments.AppointmentSlot` and call `generate_slots_for_availability` / `ensure_slot_bookable`.
- Office-hour booking (`book_office_hour`) uses `select_for_update()` on schedule and slot, checks slot availability/capacity, enforces schedule window + lecturer ownership + student enrolment eligibility, prevents duplicate active student booking for same schedule/slot, increments `slot.booked_count`, and marks slot `BOOKED` when full.
- Cancellation/rejection path releases slot count under lock and restores `AVAILABLE` when capacity allows.
- Existing normal appointment booking also locks slot (`book_slot_for_appointment`) and enforces slot bookability/capacity.
- **Cross-module double-booking:** protected at shared-slot level because both flows mutate the same `AppointmentSlot` row with locking/capacity checks. Regression test added: existing booked appointment slot blocks office-hour booking (`office_hours.tests.OfficeHoursApiTests.test_office_hour_booking_respects_existing_appointment_slot_booking`) — passes.
- **Not implemented (by design, unchanged):** automatic creation/linking of Batch 3 `Appointment` records for office-hour bookings; optional FK exists. This remains an integration/product decision, not a detected overbooking defect.

**Conclusion:** No confirmed shared-slot double-booking defect fixed; shared-slot protection is evidenced. No booking architecture redesign performed.

## 6. Security Findings and Fixes

**Validated (inspection + existing tests):** JWT login/refresh/logout/cookie flow, role-based permissions on admin/analytics/staff/student endpoints, CR-mediated request workflow preserved (requests remain CR-routed; student cannot bypass CR), protected downloads (regulation/announcement/forum attachments), object scoping in view querysets/services, file validation for regulations/announcements/forum attachments.

**Confirmed issue fixed (low/medium):**
- **Vulnerability:** Legacy admin role-removal endpoint `DELETE /api/v1/users/{id}/roles/{role_id}/` (`accounts.views.UserViewSet.remove_role`) removed roles without last-admin safeguard (while newer admin API had protection).
- **Affected module:** `accounts`.
- **Fix:** Added last-active-admin/superuser check before removing `ADMIN` role; returns 400 when removal would leave no active admin.
- **Regression test:** `accounts.tests.AccountsAuthTests.test_cannot_remove_last_admin_role_via_user_role_endpoint` (passes).

**Hardening adjustments:**
- Added auth throttle scope on login/refresh/logout (`throttle_scope="auth"`, rate configurable by `DRF_THROTTLE_AUTH`).
- CORS explicitly locked to configured origins (`CORS_ALLOW_ALL_ORIGINS=False`).

**Not claimed/fixed:** no penetration test, no SAST/dependency audit, no runtime HTTPS/proxy validation, no load test. No security certification claimed.

## 7. Production Configuration Review

- **DEBUG/SECRET_KEY/ALLOWED_HOSTS:** env-driven; non-DEBUG guard rejects insecure default secret/empty hosts.
- **DB:** env-driven MariaDB settings; no credentials changed.
- **CORS/CSRF:** explicit allowed origins/trusted origins from env; no wildcard CORS.
- **Cookies/HTTPS/HSTS:** secure cookie flags env-driven; HSTS/SSL redirect enabled only when `DEBUG=False`.
- **Static/media:** `STATIC_ROOT`/WhiteNoise-ready settings present; media served by Django in dev only (production needs web server/S3-equivalent).
- **Logging:** console logging configured.
- **API docs exposure:** schema/docs/redoc restricted to admin-only.
- **.env.example:** placeholders only; includes throttle/auth cookie/test DB guidance.

## 8. Notification & Background Processing Review

**Actual behavior (verified by code):**
- In-app notifications: persisted in DB (`notifications.Notification`) and delivered as in-app records.
- Transaction-aware dispatch: `safe_notify()` used; appointment/queue/request/office-hours/announcement/study reminder paths call notify (some use `transaction.on_commit` in services).
- Delivery logs: `NotificationDeliveryLog` records attempts/status.
- Email: only real send when email backend configured for real delivery; console/locmem/default treated as not configured.
- SMS/Web push: adapter/provider abstractions exist but not operational without configured provider/keys.
- Offline retrieval: unread/persistent in-app notifications can be fetched after reconnect via notifications API.
- Study planner reminders: user-triggered (`dashboard`/`send-due`) only; no scheduler/cron/celery beat.

**Background worker assessment:** Not introduced. For current MVP scope, synchronous in-app + best-effort logging is workable; a worker (Celery/Redis/RQ) would become justified for real email/SMS/push volume, retries/backoff, scheduled reminders, and long-running exports. No worker added.

**Consequence of no worker:** reminder delivery is not automatic; external channel delivery/retries are limited; request latency includes synchronous notification work.

## 9. API Contract Consistency / Frontend Readiness

- Existing route prefix remains `/api/v1/`.
- Auth contract preserved: login returns tokens + sets refresh cookie; refresh reads cookie/body refresh token; logout blacklists/clears cookie; `/auth/me/` returns user+roles/profile info.
- Core role codes preserved: `STUDENT`, `CR`, `LECTURER`, `OFFICER`, `ADMIN`.
- CR-mediated confidential request workflow preserved (no direct student-to-officer bypass introduced).
- Pagination/filtering patterns remain DRF-standard where already used.
- Error responses normalized partially by custom exception handler (`detail`/field errors).
- OpenAPI schema available (admin-only, generated with warnings) for frontend contract inspection.
- **Backward-compatibility note:** no intentional field renames; added endpoints are additive (`/schema`, `/docs`, `/redoc`). Auth throttling and CORS strictness may affect misconfigured clients.

## 10. Test Results

Commands run (backend venv activated):
- `python manage.py check` — PASS (`System check identified no issues`).
- `python manage.py makemigrations --check --dry-run` — PASS (`No changes detected`).
- `python manage.py spectacular --file /tmp/schema.yml` — PASS (exit 0; schema generated; warnings present).
- `DJANGO_SETTINGS_MODULE=config.test_settings python manage.py test accounts office_hours` — PASS (8 tests).
- `DJANGO_SETTINGS_MODULE=config.test_settings python manage.py test` — PASS.

**Result summary:**
- Tests passed: **47**
- Tests failed: **0**
- Tests skipped: **0** (Django reported `OK`, no skips shown)
- Database engine used for automated tests: **SQLite** (`config.test_settings`, `test_db.sqlite3`)
- MariaDB verification status: **NOT VERIFIED by automated tests** (blocked by missing pre-created/granted test DB privileges for `mu_admin`; no unauthorized DB actions taken). MariaDB dev DB remains configured and migrations are applied.

## 11. Remaining Blockers

1. DBA action needed for MariaDB test DB (`test_mu_smartpath_db`) + minimum grants on that DB only.
2. OpenAPI schema has Spectacular inference warnings/errors on existing views/serializers (schema generates but needs cleanup for strict contract confidence).
3. No production runtime validation (HTTPS/proxy/HSTS/cookie secure/CORS real origins).
4. No background worker; reminders/external notifications not asynchronous/scheduled.
5. No real email/SMS/web-push provider credentials/config verification.

## 12. Technical Debt

- Add type hints/`@extend_schema`/serializer response annotations to reduce OpenAPI warnings.
- Consider dedicated auth throttling tests and API contract tests.
- Standardize error envelope across all custom views.
- Review legacy `/api/v1/users/*` admin endpoints vs `/api/v1/administration/*` for duplication.
- Add MariaDB CI job using isolated service.
- Decide/document office-hour booking to Appointment linkage policy.

## 13. Frontend Integration Readiness

**Readiness: CONDITIONAL (suitable for controlled frontend prototype/start), not fully production-ready.**

Ready now:
- Stable `/api/v1/` backend, JWT+cookie auth, RBAC, core workflows, admin-only OpenAPI docs, 47 passing regression tests.

Before production frontend rollout:
- Complete MariaDB test strategy (DBA/CI), clean OpenAPI warnings for consumed endpoints, validate production env/CORS/HTTPS, and confirm notification/reminder expectations.

## 14. Recommended Next Steps

1. DBA creates `test_mu_smartpath_db` and grants minimum privileges on test DB only; run `python manage.py test --settings=config.test_settings_mariadb --keepdb`.
2. Clean Spectacular warnings for frontend-critical endpoints (auth, academics, requests, appointments, attendance, notifications, forum, office hours).
3. Add small API smoke tests for login/refresh/role-scoped access and CR request workflow.
4. Validate production env with real `DEBUG=False`, HTTPS proxy, secure cookies, and frontend CORS origins.
5. Decide whether office-hour bookings must create linked `Appointment` records for unified staff calendars.
6. Only after above: start React + TypeScript frontend integration.
