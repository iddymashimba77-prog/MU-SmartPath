# Frontend Batch 1 Implementation Report

## Scope

Implemented only Frontend Batch 1 in `~/development/MU-SmartPath/frontend`.

No backend, database, migration, dependency, commit or push changes were made. Batch 0 architecture, authentication services and routing behavior were preserved.

## Design System Created

- Centralized Tailwind CSS v4 tokens in `src/styles/index.css`:
  - brand colors: navy, blue, teal and gold
  - surface tokens: canvas, surface, soft and muted
  - text tokens: ink, ink-soft and ink-muted
  - border tokens: line and line-strong
  - state tokens: accent, success, warning and danger
  - typography token: Inter/system font stack
  - shadow tokens: card and floating
- Added global focus, selection and scrollbar styling.
- Used semantic, accessible HTML with keyboard-friendly controls.
- Kept iconography in Lucide React; no emoji are used as navigation icons.

## Components Created

Reusable UI components in `src/components/ui/`:

- `Button`
- `IconButton`
- `Input`
- `SearchInput`
- `DropdownMenu`
- `Avatar`
- `PageHeader`
- `Breadcrumbs`
- `Card`
- `StatusBadge`
- `EmptyState`
- `LoadingState`
- `Dialog`
- `Tooltip`
- `buttonStyles`
- updated `PageContainer` and `StatusPill` to reuse the new primitives

Navigation component:

- `src/components/navigation/SidebarNavItem.tsx`

## Layout Structure

- `src/layouts/AppLayout.tsx` now renders a full application shell:
  - fixed desktop sidebar
  - mobile drawer
  - sticky top bar
  - responsive main content area
- `src/layouts/components/Sidebar.tsx`
  - brand area
  - grouped navigation
  - active navigation indicators
  - planned-module indicators
  - collapsible desktop state
  - independently scrolling navigation region
- `src/layouts/components/Topbar.tsx`
  - desktop sidebar toggle
  - mobile navigation toggle
  - breadcrumbs
  - real notification count indicator
  - real user identity and role display
  - profile menu with existing session actions only
- `src/layouts/components/MobileNavDrawer.tsx`
  - overlay drawer
  - close button
  - Escape handling
  - route-aware close on navigation

## Navigation and Role Visibility

- Added centralized navigation configuration in `src/routes/navigation.ts`.
- Used the five verified role codes: `ADMIN`, `CR`, `LECTURER`, `OFFICER`, `STUDENT`.
- Reused `hasAnyRole` from `src/features/auth/permissions.ts`.
- Unauthenticated users see only the Overview item, preserving the existing intended routing behavior.
- Role-aware examples:
  - Study Planner: `STUDENT`
  - Analytics: `ADMIN`, `OFFICER`
  - User Administration: `ADMIN`
  - Leadership: `ADMIN`, `CR`, `OFFICER`
- Added planned routes through `/planned/:moduleId`; unfinished module areas render a clearly labeled placeholder page and no fake records.
- Preserved the CR-mediated request rule:
  - Student → Class Representative (CR) → Responsible Lecturer/Officer → CR → Student.

## Authentication and User Information

- No mock authentication was introduced.
- `AuthContext`, `authService`, token store, Zod user schemas and role helpers remain unchanged.
- The profile menu exposes only existing actions:
  - Overview navigation
  - Refresh session
  - Sign out
- User name is derived from real `first_name`, `last_name` and `username` values when authenticated.
- Notification indicator uses the verified `GET /api/v1/notifications/unread/` contract and is hidden when unauthenticated, unavailable or zero.
- No fake notification count, event, appointment or academic record is displayed.

### `VITE_AUTH_BOOTSTRAP`

- Purpose: when `true`, the existing AuthProvider calls the real refresh endpoint on application load, then loads `/auth/me/` to restore a session from the HttpOnly refresh cookie.
- Security implications:
  - The access token remains in memory only.
  - The refresh cookie is handled by the browser with credentials enabled.
  - Setting it to `false` makes the app start unauthenticated until an explicit login or refresh action occurs; it does not change backend authentication or weaken authorization.
- No authentication behavior or environment value was changed in this batch.

## Dashboard Preview

`src/routes/pages/HomePage.tsx` now includes:

- dynamic welcome section using real authenticated user information
- page heading and description through `PageHeader`
- reusable information cards for API contract, role-aware navigation and CR-mediated workflow
- responsive quick navigation grouped from the centralized navigation configuration
- clear `Planned` badges for unfinished module areas
- neutral empty state when no session-dependent modules are available

`src/routes/pages/PlannedModulePage.tsx` provides a designed placeholder for future module interfaces.

## Verification

Commands executed successfully:

```bash
npm run typecheck
npm run lint
npm run build
```

Production build completed:

- `dist/assets/index-9l_0bzij.css`
- `dist/assets/index-Bn_Hk9ca.js`

Responsive layout was measured with headless Chrome at the required widths:

| Width | Horizontal overflow | Topbar overflow | Main overflow | Desktop sidebar | Mobile toggle |
| ---: | :--- | :--- | :--- | :--- | :--- |
| 1440 | no | no | no | visible | hidden |
| 1280 | no | no | no | visible | hidden |
| 768 | no | no | no | hidden | visible |
| 390 | no | no | no | hidden | visible |
| 320 | no | no | no | hidden | visible |

Additional interaction checks:

- desktop sidebar collapse: 288px → 80px → 288px
- mobile drawer opens from the 390px layout
- unauthenticated sidebar contains only `/`
- direct route to `/planned/requests` renders the `Requests` heading
- profile menu opens with three actions and closes on Escape

Screenshots were captured at all target widths under `/tmp/opencode/batch1/`, but image input was unavailable in this session, so visual confirmation relied on the programmatic layout measurements above.

## Files Changed or Created

- `src/styles/index.css`
- `src/routes/paths.ts`
- `src/routes/navigation.ts`
- `src/app/router/AppRouter.tsx`
- `src/routes/pages/HomePage.tsx`
- `src/routes/pages/NotFoundPage.tsx`
- `src/routes/pages/PlannedModulePage.tsx`
- `src/hooks/useCurrentNavigation.ts`
- `src/lib/api/endpoints.ts`
- `src/features/notifications/types.ts`
- `src/features/notifications/api.ts`
- `src/features/notifications/useUnreadCount.ts`
- `src/components/navigation/SidebarNavItem.tsx`
- `src/components/ui/buttonStyles.ts`
- `src/components/ui/Button.tsx`
- `src/components/ui/IconButton.tsx`
- `src/components/ui/Input.tsx`
- `src/components/ui/SearchInput.tsx`
- `src/components/ui/Avatar.tsx`
- `src/components/ui/Breadcrumbs.tsx`
- `src/components/ui/Card.tsx`
- `src/components/ui/StatusBadge.tsx`
- `src/components/ui/StatusPill.tsx`
- `src/components/ui/EmptyState.tsx`
- `src/components/ui/LoadingState.tsx`
- `src/components/ui/Dialog.tsx`
- `src/components/ui/Tooltip.tsx`
- `src/components/ui/DropdownMenu.tsx`
- `src/components/ui/PageHeader.tsx`
- `src/components/ui/PageContainer.tsx`
- `src/layouts/AppLayout.tsx`
- `src/layouts/components/Sidebar.tsx`
- `src/layouts/components/Topbar.tsx`
- `src/layouts/components/MobileNavDrawer.tsx`

## Remaining Issues

- Module dashboards and role-specific dashboards are intentionally not implemented in this batch.
- Live authenticated backend integration was not exercised because no authenticated session was available.
- MariaDB automated tests remain blocked by test database creation privileges.
- OpenAPI schema generation still reports existing Spectacular warnings/errors.
- Production HTTPS, reverse proxy and CORS behavior remain unvalidated.
- No fake data is present; real records will appear only when later batches implement the verified module contracts.

## How to Run

```bash
cd ~/development/MU-SmartPath/frontend
cp .env.example .env
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:5173/
```

Validation:

```bash
cd ~/development/MU-SmartPath/frontend
npm run typecheck
npm run lint
npm run build
```

Production preview:

```bash
cd ~/development/MU-SmartPath/frontend
npm run build
npm run preview
```
