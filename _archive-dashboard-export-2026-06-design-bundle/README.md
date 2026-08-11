# IMIS Dashboard — Complete Export for Redesign

**Bundle:** `rev279-dashboard-zero-gap`  
**Exported:** June 2026  
**Purpose:** Give Claude (or any designer) the full dashboard HTML, CSS, JS, and layout spec to redesign outlook and display.

---

## Quick start for Claude

1. Read `00-MASTER-LAYOUT-SPEC.md` — canonical 9 primary dashboards and design rules.
2. Read `01-WIDGET-ORDER.md` — exact widget order per dashboard scope.
3. Edit layout in `public/js/imis-dashboard-intelligence.js` (`build*Layout` functions).
4. Edit styling in `public/css/imis-dashboard-intel-rev270.css` (active) + `public/enterprise-shell.css` (header/sidebar shell).
5. Wire / data / module switching stays in `public/dashboard.js` (large file — search by function name).

**Paste prompt:** Use `CLAUDE-REDESIGN-PROMPT.md` as your opening message to Claude.

---

## File map

| File | Role | ~Size |
|------|------|-------|
| `public/dashboard.html` | Page shell: header, sidebar mount, `#dashboardAnalyticsPanel`, script/CSS load order | 9 KB |
| `public/dashboard.js` | Main app: module routing, `renderDashboardAnalytics()`, lesson allocation, timetables, sidebar, APIs | **1.2 MB** |
| `public/dashboard-photo-layout.js` | Photo/card layout helpers for dashboard cards | small |
| `public/js/imis-dashboard-intelligence.js` | **Layout engine:** all `build*Layout()`, chart cards, KPI rows, demo merge, Chart.js paint | 119 KB |
| `public/js/imis-dashboard-layout-engine.js` | Live lessons panel, grade bar, global refresh, grid rows, QA | 23 KB |
| `public/js/imis-dashboard-demo-data.js` | Demo fill for SSD / sparse data (`useDashboardDemoFill`) | 29 KB |
| `public/js/imis-dashboard-themes.js` | 9 dashboard themes + section palette cycle | small |
| `public/js/imis-phase1-shell.js` | Header chrome, hide platform label, academic context mount | medium |
| `public/js/imis-phase4-hubs.js` | Finance/HR/BOM hub widgets | medium |
| `public/js/imis-phase5-analytics.js` | Analytics helpers | medium |
| `public/css/imis-dashboard-intel-rev270.css` | **Active dashboard CSS** — grid, cards, metrics, rev279 zero-gap | 48 KB |
| `public/css/imis-dashboard-intel-rev269.css` | Legacy reference | archive |
| `public/enterprise-shell.css` | App shell: sidebar, header, main grid | 122 KB |
| `public/styles.css` | Global styles (dashboard-page rules included) | large |
| `routes/dashboard-intelligence.js` | Backend API for dashboard stats/intel | medium |

---

## Architecture (how rendering works)

```
dashboard.html
  └─ #dashboardAnalyticsPanel
       └─ dashboard.js → renderDashboardAnalytics(stats, data, scope)
            └─ IMIS_DASHBOARD_INTELLIGENCE.render(panel, ...)
                 ├─ fetch /api/dashboard-intelligence?scope=...
                 ├─ BUILDERS[scope] → buildInstitutionLayout | buildEnterpriseLayout | ...
                 ├─ IMIS_DASHBOARD_DEMO.merge* (if sparse / SSD)
                 └─ paintCharts() via Chart.js
```

### Nine primary dashboards (scopes)

| Scope | Builder function | Theme class |
|-------|------------------|-------------|
| `enterprise` | `buildEnterpriseLayout` | `imis-dash-enterprise` (navy + gold) |
| `institution` | `buildInstitutionLayout` | `imis-dash-institution` (royal blue) |
| `moe` | `buildMoeLayout` | `imis-dash-moe` (green) |
| `tsc` | `buildTscLayout` | `imis-dash-tsc` (purple) |
| `finance` | `buildFinanceLayout` | `imis-dash-finance` |
| `hr` | `buildHrLayout` | `imis-dash-hr` |
| `teacher` | `buildTeacherLayout` | `imis-dash-teacher` |
| `parent` | `buildParentLayout` | `imis-dash-parent` |
| `bom` | `buildBomLayout` | `imis-dash-bom` |

Also: `county`, `principal`, `compliance`, `risk`, `learner`, `support-staff`, `service-provider`.

### Key CSS classes (redesign targets)

| Class | Purpose |
|-------|---------|
| `.dash-intel-canvas` | Vertical stack of all dashboard rows (zero gap rev279) |
| `.dash-intel-grid-row--4` | 4-column chart/metric row |
| `.dash-intel-grid-row--3` | 3-column row (heatmap trio) |
| `.dash-intel-grid-row--2` | 2-column row |
| `.dash-intel-chart-card` | Card wrapper + header + chart wrap |
| `.dash-intel-metric` | EduDash-style metric tile with icon |
| `.dash-intel-grade-bar` | Horizontal grade chips (PG→G9) |
| `.dash-intel-la-strip` | Strength per Learning area chips |
| `.dash-intel-hub-section` | Finance / HR / TSC section labels |
| `.imis-header__*` | Top header (context, icons, welcome) |
| `.imis-sidebar__*` | Left navigation |

### Chart card IDs

Charts are keyed by `data-chart-id` on `.dash-intel-chart-card`. Demo data and API responses map to these IDs in `imis-dashboard-demo-data.js` and `imis-dashboard-intelligence.js` (`CHART_SPECS` / `paintCharts`).

---

## What is NOT in this export

Examination module UI, misconduct hub, content management, and other **module workspaces** are separate. This export is **dashboard-only** (analytics panel + shell chrome).

---

## After redesign — where to paste changes back

| Change type | Target in main repo |
|-------------|---------------------|
| Layout order / widgets | `public/js/imis-dashboard-intelligence.js` |
| Live lessons / grade bar | `public/js/imis-dashboard-layout-engine.js` |
| Colors / spacing / grid | `public/css/imis-dashboard-intel-rev270.css` |
| Header / sidebar | `public/enterprise-shell.css`, `public/js/imis-phase1-shell.js` |
| Themes | `public/js/imis-dashboard-themes.js` |
| Demo preview data | `public/js/imis-dashboard-demo-data.js` |
| Module switch / refresh | `public/dashboard.js` |
| Cache bust | `public/dashboard.html` `?v=` and `CLIENT_UI_BUNDLE_ID` in `dashboard.js` |

---

## Zip this folder

```powershell
Compress-Archive -Path "dashboard-export\*" -DestinationPath "IMIS-DASHBOARD-EXPORT.zip" -Force
```

Upload `IMIS-DASHBOARD-EXPORT.zip` or attach individual files to Claude.
