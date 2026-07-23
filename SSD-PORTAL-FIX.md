# rev160 SSD Portal Fix

Bundle: **rev160-ssd-portal-fix**  
API stamp: `rev160-ssd-portal-fix`  
Dashboard: `dashboard.js?v=160`

## Problem

User `952252` (Edwin Onyango) logged in as Super System Developer but the UI treated the session as an institution HOI portal: wrong welcome header, institution-only modules, and missing enterprise sidebar.

## Root causes

1. **Stale JWT / strict `/api/auth/me`** — Profile lookup required matching `institution_id` in the token; after institution moves, `/api/auth/me` could 404 and the dashboard fell back to placeholder identity (`USER` / `Institution`).
2. **Role not elevated at API layer** — Known SSD usernames were not always normalized to `SUPER_SYSTEM_DEVELOPER` in JWT and portal responses when the DB still had `SYSTEM_DEVELOPER` or a mismatched role.
3. **Frontend identity used raw role** — `applyDashboardIdentity` checked `isSystemDeveloperRole(identity.role)` instead of resolved SSD portal flags, so HOI-shaped roles showed institution templates.

## Fixes

### Backend (`src/app.js`, `src/middleware/auth.js`, `src/auth/effectiveAuthContext.js`)

- `resolveEffectiveAuthContext()` — Forces SSD for usernames `952252` / configured super list; sets `portal_type: enterprise`, `portal: enterprise`, `is_super_system_developer: true`.
- `buildAuthTokenPayload()` / `issueToken()` — JWT carries enterprise portal claims.
- Login bypass for `accountQualifiesForSuperDeveloperLogin()` including primary SSD username.
- `/api/auth/me` — Loads user by `id` only; returns enterprise portal fields and `Platform / All Institutions` display name.
- `/api/portal/current` — Uses effective SSD role for module lists (full enterprise tree).

### Frontend (`public/dashboard.js`, `public/main.js`)

- `mergeAuthBootstrapContext` — Merges `portal_type`, `is_super_system_developer`, platform scope label.
- `applyDashboardIdentity` — SSD welcome: `WELCOME EDWIN ONYANGO`, role **Super System Developer**, scope **Platform / All Institutions**.
- `init()` — Default `loadDashboard({ scope: "enterprise" })` for SSD.
- Login stores `portal_label` + `portal_type` in localStorage.

## Verify (after Ctrl+Shift+R)

1. Log out, log in as `952252` with portal role **Super System Developer** (no institution code).
2. `GET /api/auth/me` → `role: SUPER_SYSTEM_DEVELOPER`, `portal_type: enterprise`, `is_super_system_developer: true`.
3. `GET /api/portal/current` → same + full `allowed_modules`.
4. Dashboard footer: **rev160-ssd-portal-fix**.
5. Sidebar: Enterprise Dashboard + SSD module tree; Institution Dashboard still available via picker.
6. Header meta: Scope **Platform / All Institutions**, not generic **Institution**.
7. Log in as a real HOI user — institution portal unchanged.
