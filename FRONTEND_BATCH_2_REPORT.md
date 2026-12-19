# Frontend Batch 2 Report — Authentication UI and Access Management

## Scope

This batch added sign-in UI and route-level access management to the existing MU SmartPath frontend foundation. No backend, database, seed data, or production configuration was changed. No fake accounts, mock login responses, or invented endpoints were introduced.

## Verified backend contract used

- `POST /api/v1/auth/login/`
  - Accepts `username` and `password`.
  - Returns `access` and `user`.
  - Sets HttpOnly `refresh_token` cookie.
- `POST /api/v1/auth/refresh/`
  - Reads `refresh` from the request body or `refresh_token` cookie.
  - Rotates refresh tokens and returns `access`.
- `POST /api/v1/auth/logout/`
  - Requires authentication and blacklists the refresh token when supplied.
  - Returns `detail`.
- `GET /api/v1/auth/me/`
  - Returns the authenticated user payload.
- `accounts.User` extends Django `AbstractUser`; no `USERNAME_FIELD` override exists, so the verified login identifier is `username`.
- No verified public password-reset, forgot-password, registration, or self-service activation endpoint exists. The admin-only `/api/v1/administration/users/<id>/activation/` endpoint was not wired into a public UI.
- No remember-me contract exists in the backend, so no remember-me control was added.

## Implemented

### Route guards

Added in `src/app/router`:

- `RequireAuth`
  - Shows a loading screen while the session is being checked.
  - Redirects unauthenticated users to `/login` with a sanitized `redirect` query parameter.
  - Preserves the intended protected path.
- `RequireGuest`
  - Shows a loading screen while the session is being checked.
  - Redirects already authenticated users away from `/login`.
  - Uses the same sanitized redirect target.
- `RequireRoles`
  - Applies role checks from centralized navigation config to planned module routes.
  - Redirects unauthorized authenticated users to `/forbidden`.
  - Does not load module content for unauthorized roles.
- `redirect.ts`
  - Accepts only same-site paths beginning with `/`.
  - Rejects protocol-relative paths, backslashes, and redirect loops back to `/login`.
- `useLoginRedirect`
  - Reads the sanitized redirect target for the login page.

### Routes

Updated `src/app/router/AppRouter.tsx`:

- `/login` is guest-only.
- `/`, `/planned/:moduleId`, `/forbidden`, and the 404 route are protected by `RequireAuth`.
- Planned module routes are additionally guarded by the role list declared in `src/routes/navigation.ts`.
- Unknown planned module IDs render the existing not-found page.

Added route constants in `src/routes/paths.ts`:

- `login: '/login'`
- `forbidden: '/forbidden'`

### Login page

Added `src/routes/pages/LoginPage.tsx`:

- Professional split layout on desktop and compact single-column layout on mobile.
- Reuses existing design tokens, `Button`, `Input`, and brand colors.
- Fields: `username` and `password`.
- Client-side validation with React Hook Form, Zod resolver, and the existing `loginCredentialsSchema`.
- Password visibility toggle with accessible label and pressed state.
- Submit button uses the real `login()` auth action and shows a loading state.
- Backend field errors are mapped onto the relevant fields; non-field/detail errors are shown in an alert banner.
- Successful sign-in navigates through React Router to the sanitized redirect target.
- No forgot-password, reset-password, registration, activation, or remember-me controls were added because no verified public backend contract exists.

### Forbidden page

Added `src/routes/pages/ForbiddenPage.tsx`:

- Explains that the account lacks a role for the requested area.
- States that no restricted data is loaded for unauthorized accounts.
- Provides a return link to the overview.

## Files added

- `frontend/src/app/router/RequireAuth.tsx`
- `frontend/src/app/router/RequireGuest.tsx`
- `frontend/src/app/router/RequireRoles.tsx`
- `frontend/src/app/router/redirect.ts`
- `frontend/src/app/router/useLoginRedirect.ts`
- `frontend/src/routes/pages/LoginPage.tsx`
- `frontend/src/routes/pages/ForbiddenPage.tsx`

## Files modified

- `frontend/src/app/router/AppRouter.tsx`
- `frontend/src/routes/paths.ts`

## Verification

### Static checks

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm run build` — passed.
  - 2490 modules transformed.
  - CSS output: 32.57 kB, gzip 6.74 kB.
  - JS output: 536.14 kB, gzip 168.76 kB.
  - Vite reported a non-blocking chunk-size warning over 500 kB.

### Headless render checks

The frontend was served with `VITE_AUTH_BOOTSTRAP=false` so no backend request was attempted.

- `/login` rendered the sign-in form with username and password fields.
- Unauthenticated `/planned/administration` rendered the login page, confirming the protected-route redirect.
- Submitting the empty form produced both client-side errors:
  - `Username is required` — true
  - `Password is required` — true
  - both inputs had `aria-invalid="true"`
  - no server-error banner appeared

### Login layout measurements

Measured with headless Chrome device emulation:

| Width | Scroll width | Brand panel | Form width |
|---:|---:|:---|---:|
| 1440 | 1440 | visible | 382 px |
| 1280 | 1280 | visible | 382 px |
| 768 | 768 | hidden | 382 px |
| 390 | 390 | hidden | 300 px |
| 320 | 320 | hidden | 230 px |

No horizontal overflow was observed at any tested width.

## Verification limits

- The Django backend was not running at `127.0.0.1:8000` during this batch; unauthenticated `GET /api/v1/auth/me/` and empty `POST /api/v1/auth/login/` both failed to connect.
- Live login, refresh rotation, logout blacklisting, authenticated guest redirect, and authenticated role-gate behavior were therefore not exercised against a real server.
- No credentials were supplied or logged.
- Screenshots were captured for desktop and mobile login layouts, but image input was unavailable for visual inspection; DOM and layout metrics were used instead.
- Production HTTPS, reverse-proxy, cookie `SameSite`, and CORS host behavior remain outside this batch and are not claimed as validated.

## Outcome

Frontend Batch 2 implementation is complete within its frontend-only scope. The UI uses only verified auth endpoints and existing role metadata. Live authenticated flows remain pending until the backend is available for integration testing.
