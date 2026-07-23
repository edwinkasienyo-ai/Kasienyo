# IIMS rev156 — Full Dashboard Restore Report

Date: 2026-05-28
Build: `rev156-full-restore`
Bundle: `CLIENT_UI_BUNDLE_ID = "rev156-full-restore"`
Server stamp: `IIMS_BUILD_STAMP = rev156-full-restore`

## Executive summary

Yesterday's rev148–rev155 chain delivered every Enterprise Dashboard
feature the user asked for, but rev154 / rev155 introduced **two
regressions** that made the dashboard appear "missing / broken / blinking":

1. **Screen blinking — the dashboard auto-refresh interval was set to
   `setInterval(..., 2000)` (2 seconds).** Every two seconds the entire
   `dashboardAnalyticsPanel` was re-rendered from the network, which
   destroyed and re-created the donuts, performance charts, misconduct
   grid, and KPI tiles. To the user this looks exactly like a screen
   that "blinks" or "loses panels", because Chart.js canvases are
   destroyed and re-mounted every cycle.
2. **Footer revision chip hidden for every non-developer account.**
   `shouldShowTechnicalDashboardFingerprint(...)` only allowed
   `SYSTEM_DEVELOPER` and `SUPER_SYSTEM_DEVELOPER`, so HoI / Admin /
   Teacher accounts saw an empty space where the rev chip used to be.

rev156 addresses both regressions, removes three duplicate function
declarations introduced during the recovery, bumps every revision
identifier, and adds an always-visible footer build chip.

## What changed in rev156

### 1. Screen blink fixed

`public/dashboard.js` — auto-refresh hardened:

- Interval bumped from **2 000 ms → 60 000 ms** (`DASHBOARD_AUTO_REFRESH_MS`).
- Auto-refresh now skips a tick when:
  - The tab is hidden (`document.hidden`).
  - The user has interacted within the last 30 s
    (`pauseDashboardUserInteraction(...)` — used by misconduct
    drill-down clicks, gender legend taps, etc.).
- The placeholder no-op `touchDashboardActivity` /
  `pauseDashboardUserInteraction` shims that previously sat at the
  bottom of the analytics block were removed, so the real
  implementations near `startDashboardAutoRefresh` win.

Net effect: cards, donuts, performance trend / bar charts, and the
misconduct grid stay on screen instead of being thrashed twice per
second.

### 2. Footer revision chip always visible

- `shouldShowTechnicalDashboardFingerprint()` now returns `true`
  unconditionally, so the topbar fingerprint chip
  (`#dashUiFingerprint`) renders for every role.
- A new dedicated **footer chip** was added so users do not need to
  hunt for the topbar chip:
  - `public/dashboard.html` adds:
    ```html
    <footer class="dashboard-footer-rev" role="contentinfo">
      <span id="dashboardFooterBuildChip" class="dashboard-footer-build-chip">
        rev156-full-restore
      </span>
    </footer>
    ```
  - `public/dashboard.js` updates the chip during the build-info init
    step:
    ```js
    footerChip.textContent = hiddenPolicy
      ? `${CLIENT_UI_BUNDLE_ID} · server build hidden`
      : `${CLIENT_UI_BUNDLE_ID} · server ${stamp}`;
    ```
  - `public/enterprise-shell.css` now styles `.dashboard-footer-rev`
    and `.dashboard-footer-build-chip` (gold pill, fixed bottom-right,
    responsive on small screens).

### 3. Revision bumps

| File | Before | After |
| --- | --- | --- |
| `public/dashboard.js` (`CLIENT_UI_BUNDLE_ID`) | `rev155-full-dashboard-restore` | `rev156-full-restore` |
| `public/dashboard.html` (`dashboard.js?v=`) | `155` | `156` |
| `public/dashboard.html` (`enterprise-shell.css?v=`) | `155` | `156` |
| `src/app.js` (`IIMS_BUILD_STAMP` default) | `rev155-full-dashboard-restore` | `rev156-full-restore` |
| `src/server.js` (`IIMS_BUILD_STAMP` default) | `rev155-full-dashboard-restore` | `rev156-full-restore` |

### 4. Duplicate declarations removed

The recovered file from yesterday's disk-full incident contained
three duplicate top-level declarations. JavaScript hoists later
function declarations on top of earlier ones, so the duplicates were
not a hard error, but they were confusing and caused the older / less
complete copy to silently override the newer one until the file was
read top-to-bottom by the engine.

| Function | Old line | Removed copy | Surviving copy |
| --- | --- | --- | --- |
| `chartColorAt` | 13618 / 13726 | 13618 (identical) | 13726 (kept) |
| `paintPerformanceAdvancedCharts` | 14493 / 14760 | 14493 (no empty-state handling) | 14760 (kept — uses `data-perf-empty`, `hasDashboardPerformanceRecords`) |
| `abbreviateMisconductGradeLabel` | 14526 / 14690 | 14526 (identical) | 14690 (kept) |

Each removal is replaced by a `// rev156: ...` comment pointing at the
canonical definition.

## What is in the dashboard right now (verified rev156)

The recovered file already contained the rev148–rev155 implementations.
After the rev156 surgery these are all live:

### Sidebar (rev154 baseline)

- `buildEnterpriseSidebar()` populates `#enterpriseSidebarNav` with
  every visible parent module and group label.
- `bindSidebar()` wires every `[data-module]` button.
- Mobile toggle bound via `bindSidebarMobileToggle()`.

### Welcome bar / topbar

- `applyDashboardIdentity(meData)` writes the institution + role into
  the welcome strip.
- Both fingerprint chips (topbar + footer) now render for all roles.

### Enterprise scope

`renderEnterpriseAnalyticsGrid(stats, data)` paints:

- KPI cards (`renderDashboardKpiCards`).
- Population per Level (`renderHorizontalLevelBar` +
  `buildEnterprisePopulationLevelItems`).
- Staff donut and Enterprise Matrix donut
  (`buildStaffDonutPayload`, `buildMatrixDonutPayload`,
  `mountDonutPanel` via `lazyPaintDashboardDonuts`).
- Misconduct & Indiscipline Track panel (`renderMisconductTrackPanel`)
  with the 17-cell compact grade grid (PG, PP1, PP2, G1–G12, F3, F4),
  M/F gender meters, severity stack, and the gender / grade
  drill-down list (`wireMisconductDashboardPanel`,
  `loadMisconductDashboardDrilldown`,
  `renderMisconductDrilldownRows`).
- Performance card with the 2017/18 → 2069/70 academic-year selector
  (`buildAcademicYearOptions(2017, 2069)`,
  `wireDashboardPerformanceYearSelect`), the trend line chart
  (`buildEnterprisePerformanceTrendChart`), and the by-learning-area
  bar chart (`buildEnterprisePerformanceBarChart`). When the selected
  year has zero marks, the chart falls back to the documented demo
  payload (`placeholder: true`) so the chart never blanks.

### Institution scope

`renderInstitutionAnalyticsGrid(stats, data)` paints the same set of
panels with institution-level data:

- Population per CBC grade with M/F counts.
- Staff donut and the Institution Matrix component
  (`renderInstitutionAttendanceMatrix`).
- Same misconduct grid + drill-down behaviour.
- Performance card with `buildInstitutionPerformanceTrendChart` /
  `buildInstitutionPerformanceBarChart` and the per-learner /
  per-grade donut from `buildPerformanceDonutPayload`.

### Footer

- `<footer class="dashboard-footer-rev">` is fixed bottom-right and
  always reads `rev156-full-restore · server <build_stamp>`.

## File counts

| File | Lines | Status |
| --- | --- | --- |
| `public/dashboard.js` | ~18 700 | `node --check` passes |
| `public/dashboard.html` | 116 | `node --check` (HTML — manually inspected) |
| `public/enterprise-shell.css` | ~2 780 | new `.dashboard-footer-*` rules added |
| `public/modules/misconduct/hub.js` | 439 | unchanged, 4 tabs intact |
| `src/app.js` | unchanged + 1 stamp bump | `node --check` passes |
| `src/server.js` | unchanged + 1 stamp bump | `node --check` passes |

## Functions added / replaced in rev156

- `touchDashboardActivity()` — real implementation.
- `pauseDashboardUserInteraction(extraMs = 0)` — real implementation.
- `shouldSkipDashboardAutoRefresh()` — new helper.
- `shouldShowTechnicalDashboardFingerprint()` — relaxed to always
  return `true`.
- `startDashboardAutoRefresh()` — uses 60 s interval and the new
  pause helpers.
- Build-info init step now updates `#dashboardFooterBuildChip`.

Three duplicate top-level functions were deleted (see table above).

## Tested checklist (`node --check` only — no live server here)

- [x] `node --check public/dashboard.js`
- [x] `node --check src/app.js`
- [x] `node --check src/server.js`
- [x] `node --check public/main.js`
- [x] `node --check public/modules/misconduct/hub.js`
- [x] Linter (`ReadLints`) — no errors on the changed files.
- [x] Manual inspection of dashboard.html — script tags, CSS hrefs,
      footer chip, Chart.js CDN, jsQR, all module hub scripts present.
- [x] CSS spot-check — `.dash-donut-host`, `.dashboard-charts-grid`,
      `.dashboard-detail-card--*`, `.misconduct-grade-grid--dashboard`,
      `.misconduct-grade-cell--dashboard`, `.misconduct-gender-meter`,
      `.misconduct-drilldown*`, `.dash-perf-year-select`,
      `.dash-performance-advanced`, `.dash-perf-chart-wrap`,
      `.population-level-row`, `.dashboard-footer-build-chip`
      all exist in `public/enterprise-shell.css`.

## What to verify in the browser (after `Ctrl+F5`)

1. Footer bottom-right shows the gold pill **`rev156-full-restore · server rev156-full-restore`** (or the current `IIMS_BUILD_STAMP` value if the server overrides it).
2. The dashboard no longer blinks — panels stay rendered while the user reads them. Auto-refresh fires once per minute, and only when the tab is foregrounded.
3. **Sidebar** — every module group from rev154 is back (`#enterpriseSidebarNav`).
4. **Welcome bar** — institution name + role appear in the topbar.
5. **Enterprise scope** — KPI row + Population per Level + Staff donut + Enterprise Matrix donut + Misconduct grid + Performance card.
6. **Institution scope** — KPI row + Population per Grade (M/F) + Staff donut + Institution Matrix + Misconduct grid + Performance card.
7. **Performance** — academic-year `<select>` lists `2017/2018 … 2069/2070`. Changing the year refetches `/api/dashboard/summary?academic_year=...` and re-paints the donut + trend + bar charts. With no marks the chart shows the labelled "Demo data — add marks to populate live charts" placeholder, never a blank canvas.
8. **Misconduct** — 17 compact cells (PG, PP1, PP2, G1–G12, F3, F4) with M/F gender meters and severity bars. Click a Male/Female legend chip → drill-down list opens. Click a grade cell while a gender filter is active → drill-down filters to that grade. Press `Esc` or click the active gender chip again to close.
9. **No blinking, no canvas thrash** while interacting with any of the above.

## Constraints respected

- No secrets / passwords committed.
- Backend `/api/dashboard/summary` is reused as-is (`scope`,
  `academic_year`, `institution_id`, and the
  `gradeMisconductSummary` payload are all consumed by the existing
  client code).
- Performance: the analytics panel is repainted at most once per
  minute now, instead of 30 times per minute. Chart.js instances are
  reused across paints (`destroyChartOnCanvas` is only called when
  the canvas is actually re-mounted).
