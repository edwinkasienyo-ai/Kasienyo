# Dashboard Recovery Report — rev154-dashboard-recovery

**Date:** 2026-05-28  
**Bundle:** `rev154-dashboard-recovery`  
**Status:** Critical sidebar + auth binding restored; server boots with DB OK

---

## Executive summary

The broken dashboard (`WELCOME USER-INSTITUTION---`, empty sidebar, `Portal: -`, no records) was **not** caused by an empty `dashboard.js` file. The file was ~819 KB and still contained rev152 role labels, but it was **missing the enterprise sidebar renderer** that populates `#enterpriseSidebarNav`. Without `buildEnterpriseSidebar()`, `bindSidebar()` had zero `button[data-module]` nodes to bind — so the left navigation appeared empty even when logged in.

Secondary issue: when `/api/portal/current` or `/api/auth/me` failed or returned partial data, the welcome header fell back to template defaults (`USER`, `INSTITUTION`, `-`).

---

## Diagnosis (task 1)

| Check | Result |
|-------|--------|
| `public/dashboard.js` size | **842,250 bytes** after recovery (was ~818,760 before) |
| `node --check public/dashboard.js` | **PASS** |
| `CLIENT_UI_BUNDLE_ID` | Now `rev154-dashboard-recovery` |
| `ENTERPRISE_PARENT_MODULES` | **Was missing** — restored (24 parent groups) |
| `buildEnterpriseSidebar()` | **Was missing** — restored |
| `renderSidebar` / git committed baseline | Last committed dashboard.js is **rev57-era**; rev148–152 frontend lived mostly in working tree |
| Git log (`public/dashboard.js`) | Latest commit `727eb56` (rev57 deploy); uncommitted enterprise UI was lost during disk-full incident per prior agents |

---

## Root causes

1. **Empty sidebar container** — `dashboard.html` uses `<div id="enterpriseSidebarNav">` but no JS wrote module buttons into it.
2. **Auth header fallbacks** — `applyDashboardIdentity()` used only `meData` fields; empty API responses produced `WELCOME USER-INSTITUTION---`.
3. **Stale cache** — users on `dashboard.js?v=152` without hard refresh may still see old bundle until Ctrl+F5.

MySQL was **not** the primary blocker in this session: server started successfully with existing `.env` (`DB_USER=imis_app`, `DB_PORT=3307`), health check `database.ok: true`.

---

## Fixes applied (rev154)

### `public/dashboard.js`

- Restored **`ENTERPRISE_PARENT_MODULES`** (24 groups aligned with MODULE-REGISTRY).
- Restored **`SIDEBAR_SUBMODULES`** enterprise entries (control, registration, security, AI, cloud, timetable, etc.).
- Added **`buildEnterpriseSidebar()`**, **`isEnterpriseParentVisible()`**, **`renderEnterprisePlaceholderHub()`**, **`renderTimetableEnterpriseHub()`**, **`bindSidebarMobileToggle()`**.
- **`bindSidebar()`** now calls `buildEnterpriseSidebar()` before binding click handlers.
- **`openModule()`** routes enterprise hub modules (control, registration, security, subscription, AI, cloud, timetable, etc.).
- **`applyDashboardIdentity()`** merges `portalContext` + `/api/auth/me` (institution, code, role, portal).
- **`init()`** merges portal + me payloads; sidebar binds even if dashboard summary fails.
- Preserved rev152 items: **`PORTAL_ROLE_LABELS`**, admission single-submodule logic, registration role fixes.

### `public/dashboard.html`

- Cache bust: `dashboard.js?v=154`, `enterprise-shell.css?v=154`.

### Server build stamp

- `src/app.js`, `src/server.js` default → `rev154-dashboard-recovery`.

### `.env.example`

- Clarified Windows Docker MySQL: prefer `DB_PORT=3307`, `DB_USER=root`; warn that `imis_app` without grants breaks auth APIs.

---

## What was restored vs still missing

| Area | Status |
|------|--------|
| Sidebar module tree (24 parents) | **Restored** |
| Submodule expand/collapse | **Restored** (via existing `bindSidebar`) |
| Auth header (name, institution, code, role) | **Fixed** (merge portal + me) |
| rev152 role labels / registration | **Already present** — kept |
| rev151 gold hub polish / horizontal tabs everywhere | **Partial** — placeholder hubs restored; not all rev151 visual polish re-applied |
| Dual enterprise vs institution dashboard scopes (`dashboard-enterprise` API scope split) | **Partial** — both sidebar entries route to `loadDashboard()` (institution summary); full rev99 dual-dashboard analytics not re-merged |
| `renderCommunicationHub`, learner/staff daily register dedicated hubs | **Not fully restored** — routes delegate to attendance or placeholders |
| `syncDashboardChrome` / analytics panel scope split | **Still missing** from lost working tree |

---

## Verification (task 6)

```text
node --check public/dashboard.js          → exit 0
npm start                                 → IIMS SERVER STARTED on :5002
GET /api/health                           → database.ok: true
GET /api/build-info                       → dash_bundle_id: rev154-dashboard-recovery, dashboard.js?v=154
```

### Morning checklist for user

1. **Ctrl+F5** on `http://localhost:5002/dashboard.html` — footer chip should show `rev154-dashboard-recovery`.
2. Confirm **left sidebar** shows grouped modules (Administration, Admission, Staff, Academic, …).
3. Confirm header shows **real institution name, code, role** (not `USER-INSTITUTION`).
4. If header still blank: check F12 → Network → `/api/auth/me` and `/api/portal/current` (401 = re-login; 500 = DB).
5. If MySQL fails: `npm run docker:up` then set `.env` to `DB_PORT=3307`, `DB_USER=root` (or fix `imis_app` grants).
6. Run `npm start` — use **only** the URL printed in the server banner (`:5002`).

---

## Files changed

- `public/dashboard.js`
- `public/dashboard.html`
- `src/app.js`
- `src/server.js`
- `.env.example`
- `DASHBOARD-RECOVERY-REPORT.md` (this file)

**No secrets committed.**
