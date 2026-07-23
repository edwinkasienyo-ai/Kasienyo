# Full Dashboard Restore Report — rev155-full-dashboard-restore

**Date:** 2026-05-28  
**Bundle:** `rev155-full-dashboard-restore`  
**Cache:** `dashboard.js?v=155`, `enterprise-shell.css?v=155`

---

## Summary

Rev154 restored the enterprise sidebar and auth header but left the **dual-dashboard analytics cockpit** out of `public/dashboard.js`. Rev155 re-merges the enterprise and institution dashboard experience from agent transcript recovery (rev94–rev152 work) plus existing `enterprise-shell.css` and `/api/dashboard/summary` scope support in `src/app.js`.

---

## What was re-implemented (not in git)

Git’s last committed `public/dashboard.js` is rev57-era (~727eb56). Rev148–152 dashboard UI lived in the working tree and was lost during the disk-full incident (per `DASHBOARD-RECOVERY-REPORT.md`). Recovery sources:

| Source | Used for |
|--------|----------|
| Agent transcripts (`bd58e82b…` subagents 89cc, 77c0, 98f1, f734, 0785, 42c88) | `renderDashboardAnalytics`, donuts, Chart.js performance, misconduct grid, KPI tiles, scope split |
| `public/enterprise-shell.css` (already present) | Dark glass panels, misconduct grid, donut hosts, performance charts |
| `src/app.js` `/api/dashboard/summary?scope=` (already present) | Enterprise vs institution payloads, `gradeMisconductSummary`, `performanceByExam`, institution picker |

### Restored frontend behavior

1. **Dual dashboards** — `dashboard-enterprise` / `dashboard-institution` call `loadDashboard({ scope })` → `/api/dashboard/summary?scope=enterprise|institution&academic_year=…`
2. **KPI row** — `renderDashboardKpiCards()` (3 tiles per scope)
3. **Analytics grid (2×2 + performance row)**  
   - Enterprise: Population per level, Staff donut, Enterprise Matrix donut, Misconduct grade grid, Performance (year select + Chart.js trend + learning-area bar + donut)
   - Institution: Population by grade chips, Staff donut, Institution Matrix (daily attendance), Misconduct grid, Performance charts
4. **`syncDashboardChrome()`** — shows/hides `#dashboardAnalyticsPanel`, `#dashboardTopArea`, cards, table area on dashboard modules
5. **`window.syncDashboardChrome`** — for teacher-professional workspace
6. **SSD institution picker** — `institutionPickerOptions` on institution scope
7. **Misconduct card** — compact 17-grade grid; drill-down API wiring (`/api/misconduct/incidents`)
8. **Sidebar** — rev154 `buildEnterpriseSidebar()` retained

### Files changed

- `public/dashboard.js` — ~22KB analytics block inserted; `CLIENT_UI_BUNDLE_ID` → `rev155-full-dashboard-restore`
- `public/dashboard.html` — `v=155`
- `src/app.js`, `src/server.js` — default build stamp `rev155-full-dashboard-restore`
- `scripts/assemble-dashboard-restore.mjs`, `scripts/fix-dashboard-missing.mjs` — assembly helpers (optional to keep)

---

## Verification

```text
node --check public/dashboard.js   → exit 0
```

### User checklist

1. **Ctrl+F5** `http://localhost:5002/dashboard.html` — footer chip: `rev155-full-dashboard-restore`
2. Sidebar: **Enterprise Dashboard** (SSD) and **Institution Dashboard**
3. Enterprise view: gradient title **ENTERPRISE DASHBOARD**, KPI tiles, Population per Level, Staff/Matrix donuts, Misconduct grid, Performance charts
4. Institution view: **INSTITUTION DASHBOARD**, same grid layout with institution matrix + grade population
5. Network: `GET /api/dashboard/summary?scope=enterprise` or `?scope=institution` returns `dashboardScope` in JSON

---

## Still partial / not restored

| Item | Notes |
|------|--------|
| rev151 gold hub tabs everywhere | Placeholder enterprise hubs unchanged from rev154 |
| `renderCommunicationHub` dedicated module | Still routes to placeholders |
| Full rev151 horizontal submodule polish | Sidebar structure from rev154 only |

---

## No secrets committed

No `.env` or credential files were modified in this restore.
