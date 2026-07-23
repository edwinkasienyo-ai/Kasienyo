# REV169 — Restore dashboard donuts & performance panel

**Build stamp:** `rev169-restore-donuts`  
**Date:** 2026-05-28

## Summary

Fixes UI regression where institution dashboard donuts (Population, Staff, Matrix, Performance) disappeared and the Performance section hid charts/filters when no marks existed. Donuts now always render with `chartColorAt` palette (demo preview when empty). Performance panel always shows academic year, filters, grade chips, compact buttons, empty-state banner, trend/bar charts, and grade-distribution donut.

## Root cause

1. `paintInstitutionDonuts` used `skipDemo: true` — zero-value segments produced no canvas/chart.
2. `paintPerformanceAdvancedCharts` set `data-perf-charts` hosts to `hidden` when `performanceMarksCount === 0`, hiding the performance donut and chart area entirely instead of showing demo charts + empty banner.

## Changes

| Area | Fix |
|------|-----|
| Institution donuts | Removed `skipDemo`; demo segments use `chartColorAt` palette |
| Performance charts | Always visible; demo trend/bar when no marks; empty banner above |
| Performance donut | Grade-distribution demo via `buildInstitutionPerformanceDonutPayload` |
| Compact buttons | `.dash-perf-btn-compact` on Refresh/Process; `.dash-search-compact` on topbar Search |
| Build stamp | `rev169-restore-donuts` in JS, HTML, server |

## Files touched

- `public/dashboard.js`
- `public/dashboard.html`
- `public/enterprise-shell.css`
- `src/app.js`, `src/server.js`

## Verify locally

```powershell
node --check public/dashboard.js
node --check src/app.js
```

Hard-refresh dashboard (`Ctrl+Shift+R`) so `?v=169` bundles load.

1. Open **Institution Dashboard**.
2. **Population / Staff / Matrix** — each card shows a colored donut + horizontal legend grid (demo if no live counts).
3. **Performance** — academic year select, **Refresh**, drill filters, grade chips, compact **Process** buttons visible.
4. With **no marks** for selected year — empty-state banner appears; donut + trend + bar charts still render (demo subtitle on charts).
5. With **marks entered** — live charts replace demo; empty banner hides.
6. Topbar **Search** button is ~0.5 cm compact height.
7. Footer chip reads `rev169-restore-donuts`.
8. DevTools → Network: `chart.umd.min.js` loads (Chart.js 4.4.1 from CDN).

## Rollback

Set `IIMS_BUILD_STAMP=rev168-performance-refresh` and revert `dashboard.js` / `dashboard.html` cache query to `?v=168`.
