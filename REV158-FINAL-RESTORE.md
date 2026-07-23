# REV158 SSD Enterprise Restore — rev158-ssd-enterprise-restore

**Date:** 2026-05-28  
**Bundle:** `rev158-ssd-enterprise-restore`  
**Cache:** `dashboard.js?v=158`, `enterprise-shell.css?v=158`  
**Prior:** `rev157-rev150-restore`

---

## Root cause (Enterprise Dashboard missing for SSD)

| Issue | Detail |
|-------|--------|
| **Role mismatch** | `/api/auth/me` returned raw DB role (`SYSTEM_DEVELOPER`) while `init()` preferred `meData.role` over JWT `portalData.role`. Backend maps `SYSTEM_DEVELOPER` → `SUPER_SYSTEM_DEVELOPER` on login; frontend `normalizeRoleKey()` did not. |
| **Sidebar filter** | `dashboard-enterprise` in `ENTERPRISE_PARENT_MODULES` requires `roles: ["SUPER_SYSTEM_DEVELOPER"]`. `isEnterpriseParentVisible()` compared raw roles **before** the developer bypass, so legacy `SYSTEM_DEVELOPER` and primary SSD (952252) failed the first gate. |
| **Default scope** | `isSuperSystemDeveloperPortal()` only matched literal `SUPER_SYSTEM_DEVELOPER`, so SSD users landed on institution scope and missed enterprise KPIs + picker. |

---

## Fix (rev158)

1. **`resolveActorRoleKey()`** — mirrors backend `normalizeRole()`: `SYSTEM_DEVELOPER` → `SUPER_SYSTEM_DEVELOPER`; primary SSD usernames (952252 / Edwin Onyango) always resolve to SSD.
2. **`isEnterpriseParentVisible()`** — uses resolved role; enterprise-restricted parents return `true` immediately for resolved SSD (no module-list false negatives).
3. **`isSuperSystemDeveloperPortal()` / `isSidebarSubmoduleAllowed()`** — use resolved role.
4. **`init()`** — normalizes `portalContext.role` before `bindSidebar()`.
5. **`/api/auth/me` + `/api/portal/current`** — return `normalizeRole(user.role)` so client and server agree.

Institution dashboard rev150 layout (donuts, 2×2 grid, performance charts, footer chip) unchanged from rev157 — restored once SSD can open both dashboard modules.

---

## Exact sidebar module keys

| Label | Sidebar `data-module` key | Opens |
|-------|---------------------------|--------|
| **Enterprise Dashboard** | `dashboard-enterprise` | `loadDashboard({ scope: "enterprise" })` |
| **Institution Dashboard** | `dashboard-institution` | `loadDashboard({ scope: "institution" })` + SSD institution picker |

Control Center submodules (alternate paths):

| Label | Submodule id | Target |
|-------|--------------|--------|
| Enterprise Dashboard | `control-enterprise-dash` | `dashboard-enterprise` |
| Institution Dashboard | `control-institution-dash` | `dashboard-institution` |

---

## Files changed

- `public/dashboard.js` — `CLIENT_UI_BUNDLE_ID`, role resolution, sidebar visibility
- `public/dashboard.html` — v=158 cache bust, footer chip
- `src/app.js` — build stamp, normalized role on `/api/auth/me` and `/api/portal/current`
- `src/server.js` — build stamp
- `REV158-FINAL-RESTORE.md` (this file)

---

## Verification

```text
node --check public/dashboard.js   → exit 0
curl http://localhost:5002/api/build-info   → build_stamp: rev158-ssd-enterprise-restore
```

### SSD smoke test (Ctrl+F5 required)

1. Login as **952252** (Edwin Onyango) — role chip shows **Super System Developer**
2. Footer: **`rev158-ssd-enterprise-restore`**
3. Sidebar **Administration** group:
   - **Enterprise Dashboard** (`dashboard-enterprise`)
   - **Institution Dashboard** (`dashboard-institution`)
4. Enterprise view: title **ENTERPRISE DASHBOARD**, multi-institution KPIs, population/staff/matrix donuts, misconduct grid, performance charts
5. Institution view: **INSTITUTION DASHBOARD**, institution picker dropdown, same 2×2 + performance layout with institution matrix
6. Network: `GET /api/dashboard/summary?scope=enterprise` and `?scope=institution`
7. `/api/auth/me` → `"role": "SUPER_SYSTEM_DEVELOPER"` (even if DB stored `SYSTEM_DEVELOPER`)
