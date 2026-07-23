# REV168 — Performance panel & exam entry sync

**Build stamp:** `rev168-performance-refresh`  
**Date:** 2026-05-28

## Summary

Institution dashboard performance and exam entry now share one academic-year model (`2026/2027` default via `getCurrentAcademicYear()`), explicit refresh, empty-state UX, drill-down filters with Process/grade chips, restored institution donuts (one chart + horizontal legend), and summary API filters verified.

## A. Performance panel (Institution Dashboard)

| Item | Status | Notes |
|------|--------|-------|
| Default academic year `2026/2027` | Done | `getCurrentAcademicYear()` → `${Y}/${Y+1}`; year select shows full label |
| **Refresh** button | Done | `#dashboardPerformanceRefreshBtn` → `loadDashboard({ scope, silent: false })` |
| No-data banner | Done | `data-perf-empty` when `performanceMarksCount === 0`; hides chart hosts |
| Go to Exam Entry | Done | Opens `system-cbc-editor` with `examTab: "exam-entry"`, `examEntryYear`, optional `examEntryGrade` |
| Per grade / stream / learner | Done | `#dashboardPerformanceDrillSelect`; mutual UI (learner panel vs grade/stream selects) |
| **Process** (aggregate) | Done | `#dashboardPerformanceProcessFilters` applies pending grade/stream before refetch |
| **Process** (learners) | Done | Existing learner checklist flow |
| Grade chips | Done | `data-perf-grade-chip` → immediate chart refresh for grade + selected year |
| Filters after year | Done | `dashboardPerformanceYearReady` enables drill controls after first successful load |

Shared year globals: `dashboardPerformanceAcademicYear`, `window.__dashboardPerfYear`, `examPanelState.examEntryYear` (via `syncDashboardPerfYear()`).

## B. Exam Entry sync

| Item | Status | Notes |
|------|--------|-------|
| Academic year `<select>` | Done | `buildAcademicYearOptions(2017, 2069)`, default synced with dashboard |
| Save → performance refresh | Done | If dashboard visible: `reloadDashboardPerformanceData`; else toast about Refresh |
| Marks API year | Done | POST body uses `year: parseAcademicYearStart(...)` (numeric start year) |
| Load learners | Done | Syncs year; client filter when `row.year` present |

## C. Institution donuts (Population, Staff, Matrix)

| Panel | Status | Implementation |
|-------|--------|----------------|
| Population | Done | `paintInstitutionDonuts` → `renderDonutWithHorizontalLegend` — all grades, M·F·total in legend |
| Staff | Done | All `STAFF_STATUS_CHIPS` with `chartColorAt` |
| Matrix | Done | All grades P·A per segment |
| Layout | Done | One donut + `dash-donut-legend-grid` (rev166/167 pattern) |

Silent refresh now repaints donuts with animation (`paintInstitutionDonuts(..., false)`).

## D. API (`/api/dashboard/summary`)

| Query param | Used |
|-------------|------|
| `academic_year` | Yes → `resolveDashboardAcademicYear` |
| `grade` | Yes → `resolveDashboardPerformanceFilters` + `buildDashboardMarksFilterSql` |
| `stream` | Yes | Same |
| `learner_id` | Yes (comma-separated IDs) |
| `institution_level` | Returned in payload from `institutions.institution_level` |

Cache key includes all performance filter parts.

## Files touched

- `public/dashboard.js` — performance UI, exam entry, donuts, build id
- `public/dashboard.html` — footer chip, `?v=168`
- `public/enterprise-shell.css` — grade chips + refresh button spacing
- `src/app.js`, `src/server.js` — build stamp

## Verify locally

```powershell
node --check public/dashboard.js
node --check src/app.js
```

1. Open Institution Dashboard → Performance shows **2026/2027** (or current calendar pair).
2. Pick a year with no marks → empty banner + **Go to Exam Entry**.
3. **Refresh** reloads KPIs and charts.
4. **Per grade** → choose grade → **Process** → charts filter.
5. Click a **grade chip** → charts update without Process.
6. Exam Entry academic year matches dashboard; save marks → performance refreshes (or message if dashboard closed).
7. Population / Staff / Matrix show single donut + colored legend grid.

## Rollback

Set `IIMS_BUILD_STAMP=rev167-institution-level-donuts` and revert `dashboard.js` / `dashboard.html` cache query to previous rev.
