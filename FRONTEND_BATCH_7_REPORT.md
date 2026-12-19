# FRONTEND BATCH 7 REPORT — Appointments & Queue Management

## Scope
- Implemented Batch 7 frontend module on verified `/api/v1/` appointment/queue/availability contracts.
- No backend or database changes. No fake/mock data. No commits/push.

## Backend Contract Inspection (verified before coding)
- Apps inspected: `backend/appointments/` (`models.py`, `serializers.py`, `views.py`, `services.py`, `queue_views.py`, `urls.py`) and `backend/office_hours/` (`models.py`, `urls.py`) for boundary.
- Mounted routes (`backend/config/urls.py`): `path("api/v1/", include("appointments.urls"))`, `path("api/v1/office-hours/", include("office_hours.urls"))`.
- Appointment resources (DRF router): `availability`, `availability-exceptions`, `slots`/`appointment-slots`, `appointments`, `queues`/`queue-management`.
- Appointment actions (verified): `POST /appointments/{id}/cr-review/`, `forward/`, `approve/`, `assign-slot/`, `select-slot/`, `reschedule/`, `cancel/`, `complete/`, `no-show/`, `reject/`; `POST /availability/{id}/generate-slots/`; `POST /slots/{id}/mark-unavailable/`.
- Queue actions (verified): `POST /queues/check-in/` (`appointment_id`), `POST /queues/call-next/` (`staff_id` required for admin, optional `service_date`), `POST /queues/{id}/start-serving|complete|skip|no-show|cancel/`.
- Statuses (verified):
  - Appointment: `REQUESTED, CR_REVIEW, FORWARDED_TO_STAFF, APPROVED, ASSIGNED, CONFIRMED, COMPLETED, CANCELLED, REJECTED, NO_SHOW`.
  - Slot: `AVAILABLE, RESERVED, BOOKED, CANCELLED, UNAVAILABLE`.
  - Queue: `WAITING, CALLED, SERVING, COMPLETED, CANCELLED, NO_SHOW, SKIPPED`.
- Booking modes: `STUDENT_SELECT`, `STAFF_ASSIGN`.

## Business Rules Preserved (backend-enforced, reflected in UI)
- CR-mediated appointment workflow preserved: student submits request -> backend routes to active CR for class group/academic period (`routed_through_cr`); CR reviews/forwards; staff approves/assigns/rejects/completes. No direct student-to-lecturer booking bypass.
- Student create serializer accepts only student role; rejects non-lecturer/officer staff target; validates active CR exists; strips slot/date/time on initial submission.
- Slot selection/assignment is backend-validated (`ensure_slot_bookable`, capacity/booked_count, exceptions, past-slot check, atomic locking). UI only sends `slot_id`.
- Queue check-in requires appointment `CONFIRMED` or `ASSIGNED`; queue number is backend-calculated per staff/date with locking (`next_queue_number`); duplicates rejected.
- Queue transitions and appointment transitions are backend-validated; direct appointment PATCH/PUT returns 405.
- Office Hours module is separate (`/api/v1/office-hours/*`, schedules/bookings) and was not duplicated/merged into Appointments.

## Files Added
- `frontend/src/features/appointments/types.ts`
- `frontend/src/features/appointments/services/appointmentsApi.ts`
- `frontend/src/features/appointments/hooks/useAppointments.ts`
- `frontend/src/features/appointments/schemas.ts`
- `frontend/src/features/appointments/pages/AppointmentsPage.tsx`

## Files Updated (integration only)
- `frontend/src/routes/paths.ts` (added `/appointments` path)
- `frontend/src/routes/navigation.ts` (Appointments nav item moved from planned to available)
- `frontend/src/app/router/AppRouter.tsx` (protected route for `AppointmentsPage`)

## UI/Role Behavior
- `/appointments` (all authenticated roles, role-aware actions):
  - Students: submit appointment request (staff user ID, booking mode, purpose, optional class group/academic period); view own appointments; select slot only when status is `APPROVED` and booking mode is `STUDENT_SELECT`; cancel own eligible appointment; check in own eligible appointment.
  - CR: view routed appointments; CR review/forward actions only when routed to current CR (and backend enforces).
  - Lecturer/Officer: view assigned appointments; approve/assign/reschedule/reject/complete/no-show/cancel actions for assigned appointments; manage own availability; generate slots; mark available empty slots unavailable; queue call-next/start/complete/skip/no-show/cancel.
  - Admin: same management visibility/actions permitted by backend.
- Availability tab: staff/admin only; lists availability records; generates slots for a selected date range; loads slots by date filter; marks empty available slot unavailable.
- Queue tab: lists visible queue entries; check-in by appointment ID; staff/admin queue controls. No frontend queue-number calculation.

## Validation / Checks
- `cd frontend && npm run typecheck` — PASS
- `cd frontend && npm run lint` — PASS (0 errors; existing `react-hook-form` incompatible-library warnings in Academics/Leadership pages only)
- `cd frontend && npm run build` — PASS (chunk-size warning pre-existing/non-blocking)

## Limitations / Blockers (explicit)
- Backend not running locally during batch: no live authenticated E2E appointment/queue workflow was executed.
- No verified staff directory endpoint for students/CRs to pick lecturer/officer by name; appointment request uses numeric staff user ID (backend validates role/target).
- No verified CR-accessible class/staff scoping endpoint beyond appointment queryset behavior; UI exposes safe ID inputs where backend requires IDs.
- Availability creation uses simple date/day_of_week inputs; backend overlap/validation errors are surfaced.
- Queue UI does not compute ETA/waiting-time (no verified backend field/formula); shows backend queue number/status/timestamps only.
- Existing dashboard appointment summaries remain as previously implemented (analytics/read models); new detailed workflow is on `/appointments`.
- Frontend has no configured automated test runner/scripts beyond typecheck/lint/build.
