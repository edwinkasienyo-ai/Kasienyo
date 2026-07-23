# Dashboard Regression Audit (rev118 → rev124)

**Date:** May 2026  
**Stable target:** `rev124-dashboard-stable`  
**Bundle:** `dash-bundle-rev124-dashboard-stable`

---

## Summary

The dashboard became slow and visually incomplete between rev118 and rev123 due to a combination of **server-side N+1 module checks**, **unbounded institution scope queries**, **registrar-options on non-critical client paths**, and a **partial rev122/123 UI refactor** that introduced donut-only layout code without restoring the rev109/rev121 named panels.

---

## Root causes by revision

| Rev | Area | File(s) | Regression |
|-----|------|---------|------------|
| **rev118** | Redis startup | `src/services/redisService.js` | Redis connect could block up to 8s when `REDIS_URL` pointed at unreachable host before in-memory fallback. |
| **rev119** | Portal bootstrap | `src/app.js` `/api/portal/current` | Sequential `hasModuleAccess` loop over ~80 module keys (2 queries each for institution users) — multi-second cold start. |
| **rev120** | Institution scope | `src/app.js` `loadInstitutionScopeOptions` | SSD/global scope loaded **all** institutions with no `LIMIT` or cache — full table scan on every portal load. |
| **rev121** | Sidebar | `public/dashboard.js` `DASHBOARD_SIDEBAR_MODULES` | Full module tree restored in code, but visibility filters + stale cache often showed condensed nav. |
| **rev122** | CSP | `src/app.js` helmet CSP + nonce middleware | Per-request nonce generation adds small overhead; not primary timeout cause but increases HTML latency. |
| **rev122** | Dashboard UI | `public/dashboard.js` | Added `renderDashboardKpiCards` + `lazyPaintDashboardDonuts` (2×2 donut grid) **without wiring** the rev109 four named panels — users on cached `v=122/123` saw KPI + donuts only. |
| **rev123** | Client init | `public/dashboard.js` `fetchInstitutionPickerOptions` | Fallback chain called `/api/users/registrar-options` (heavy) during institution picker load. |
| **rev123** | Auto-refresh | `public/dashboard.js` | 5s refresh interval + parallel fetches amplified load under slow MySQL. |
| **rev123** | registrar-options | `src/app.js` | Double query: scope list + full-detail `IN (...)` for every scoped institution, no cache, no limit. |

---

## Fixes in rev124-dashboard-stable

### Server (`src/app.js`)

1. **`resolvePortalModuleLists`** — SSD/SD instant full module list; institution users get batched grant/override queries instead of 160+ sequential checks.
2. **`loadInstitutionScopeOptions`** — 60s cache, default `LIMIT 500`, raw loader separated.
3. **`/api/users/registrar-options`** — 60s cache via `cacheService`, graceful empty fallback on error, scope limit respected.
4. **`/api/institutions/list`** — lightweight picker endpoint (id, name, code only).
5. **Build stamp** — `rev124-dashboard-stable`.

### Client (`public/dashboard.js`)

1. **Dashboard layout** — KPI row + four named panels restored:
   - Registered Institutions Per County (horizontal scroll)
   - Enterprise Mix (all)
   - Users
   - Performance
   - Alerts deferred via `scheduleDeferredDashboardExtras`
2. **Init path** — `fetchInstitutionPickerOptions` uses `portalContext.institution_scope_options` first; **registrar-options removed** from picker fallback chain.
3. **Auto-refresh** — default 9s (was 5s), pauses on user/county interaction.
4. **Summary cache** — 30s client cache retained.
5. **Sidebar** — SSD bypass in `isEnterpriseParentVisible` shows all 26 parent modules.
6. **Bundle** — `dash-bundle-rev124-dashboard-stable`, HTML `?v=124`.

### Redis (`src/services/redisService.js`)

- `connectTimeout: 2000` (was 8000) — faster fallback to in-memory when Redis unreachable.
- **`REDIS_OP_TIMEOUT_MS` (350ms)** — per-operation timeout on get/set/incr; auto-degrades to in-memory when Redis is connected but slow (root cause of 15s+ API hangs in this environment).

---

## Verification checklist

- [ ] `npm run restart` — server boots without Redis hang
- [ ] `curl /api/health` — `ok`
- [ ] `curl -H "Authorization: Bearer …" /api/users/registrar-options` — **< 2s** (warm cache < 500ms)
- [ ] Dashboard Ctrl+F5 — KPI row + 4 panels visible
- [ ] Sidebar — 26 module groups for SSD (per `DASHBOARD_SIDEBAR_MODULES`)
- [ ] Footer fingerprint — `dash-bundle-rev124-dashboard-stable`

---

## Files touched in rev124

- `src/app.js`
- `src/services/redisService.js`
- `public/dashboard.js`
- `public/dashboard.html`
- `DASHBOARD-REGRESSION-AUDIT.md`
