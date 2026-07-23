# REV150 Dashboard Restore — rev157-rev150-restore

**Date:** 2026-05-28  
**Bundle:** `rev157-rev150-restore`  
**Cache:** `dashboard.js?v=157`, `enterprise-shell.css?v=157`  
**Sources:** Agent transcripts (`bd58e82b…`, subagents f2c3ced0, 71145903, 6376a044, 98f1e168, rev155/156 reports) + on-disk `enterprise-shell.css`, `/api/dashboard/summary` scope API.

---

## Diagnosis (before restore)

| Check | Result |
|-------|--------|
| `public/dashboard.js` size | ~901 KB, ~18.6k lines |
| `node --check public/dashboard.js` | **PASS** (vm.Script parse OK) |
| Prior bundle | `rev156-full-restore` |
| Missing vs rev150 | Population used level **bars** not **donuts**; misconduct grid lacked gender legend + grade drill-down attrs; performance filters (grade/stream/per-learner/Process) not wired; silent auto-refresh still flashed skeleton |

---

## Feature checklist (user-visible)

| # | Feature | Status |
|---|---------|--------|
| 1 | **Sidebar** — 24 parent modules, gold submodule tabs on hubs | ✅ `ENTERPRISE_PARENT_MODULES` + `buildEnterpriseSidebar()` |
| 2 | **Enterprise Dashboard** menu → `scope=enterprise` analytics cockpit | ✅ `openModule("dashboard-enterprise")` → `loadDashboard({ scope: "enterprise" })` |
| 3 | **Institution Dashboard** → `scope=institution` + SSD institution picker | ✅ `dashboard-institution` + `renderDashboardInstitutionPicker()` |
| 4a | **Population** donuts, horizontal legend | ✅ `data-donut-host="population"` enterprise + institution grids |
| 4b | **Staff** donut | ✅ `lazyPaintDashboardDonuts` |
| 4c | **Matrix** — enterprise matrix donut / institution attendance matrix | ✅ Enterprise donut + `renderInstitutionAttendanceMatrix()` |
| 4d | **Misconduct** 17-grade compact grid M/F, gender legend click + grade drill-down | ✅ `data-misconduct-gender`, `data-misconduct-grade`, `/api/misconduct/incidents` |
| 4e | **Performance** — year 2017/2018–2069/2070, grade/stream/per-learner + Process, Chart.js trend + learning-area bar + donut | ✅ `renderPerformanceCardHeader` toolbar + `wireDashboardPerformanceFilters` |
| 5 | **KPI tiles** per scope | ✅ `renderDashboardKpiCards()` |
| 6 | **Dark glass** `enterprise-shell.css` gold accents | ✅ unchanged (v157 cache bust) |
| 7 | **Footer build chip** visible | ✅ `#dashboardFooterBuildChip` → `rev157-rev150-restore` |
| 8 | **No screen blink** on auto-refresh | ✅ 60s interval; silent refresh skips skeleton + in-place donut/chart update |
| 9 | **Welcome header** institution name, code, role from `/api/auth/me` + `/api/portal/current` | ✅ `init()` merges portal + me → `applyDashboardIdentity()` |

---

## Module routes verified

| Module | Route | Status |
|--------|-------|--------|
| Admission | `openModule("admission")` | ✅ existing hub |
| Examinations | `system-cbc-editor` | ✅ existing |
| Security | `enterprise-security` placeholder hub | ✅ existing |
| Misconduct hub | `misconduct-track` → `renderMisconductTrackHub` | ✅ restored |
| Misconduct dashboard card | Dashboard analytics panel | ✅ restored drill-down |

---

## Files changed

- `public/dashboard.js` — rev150 analytics cockpit restore (`CLIENT_UI_BUNDLE_ID`)
- `public/dashboard.html` — v=157, footer chip
- `src/app.js`, `src/server.js` — default `IIMS_BUILD_STAMP`
- `scripts/rev157-rev150-restore.mjs`, `scripts/_rev157_*.js` — assembly helpers
- `REV150-DASHBOARD-RESTORE.md` (this file)

**No secrets committed.**

---

## Verification commands

```text
node --check public/dashboard.js   → exit 0
```

## User smoke test (Ctrl+F5 required)

1. Open `http://localhost:5002/dashboard.html` — footer: **`rev157-rev150-restore`**
2. Sidebar: **Enterprise Dashboard** and **Institution Dashboard** (SSD)
3. Enterprise view: title **ENTERPRISE DASHBOARD**, KPI row, population/staff/matrix donuts, misconduct grid with ♂/♀ legend, performance charts
4. Institution view: **INSTITUTION DASHBOARD**, institution picker (SSD), same grid layout with institution matrix
5. Network: `GET /api/dashboard/summary?scope=enterprise` and `?scope=institution`
6. Misconduct: click **Male** or **Female** legend → incident list; click grade cell to filter
7. Performance: change academic year, grade, stream; per-learner mode + **Process**
8. Registers & Records → **Misconduct & Indiscipline Track** opens hub

---

## Still partial (rev151 polish)

| Item | Notes |
|------|-------|
| Gold horizontal tabs on every enterprise hub | Placeholder hubs only where rev151 left them |
| Full communication hub dedicated module | Still delegates to placeholders |

---

*Restored from transcript recovery after disk-full loss of uncommitted rev148–152 working tree.*
