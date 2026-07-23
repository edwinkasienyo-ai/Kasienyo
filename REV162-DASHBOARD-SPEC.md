# REV162 / REV163 — Comprehensive Dashboard Spec

**Bundle ID (rev163):** `rev163-institution-dashboard`  
**Prior bundle (rev162):** `rev162-comprehensive-dashboard`

## REV163 changes (institution dashboard + learning areas)

### Institution Dashboard (`scope=institution`)
- rev162 panels (horizontal population M/F per grade, staff chips, matrix present/absent, misconduct grade drill-down, performance filters) render on **Institution Dashboard** for HOI and all institution users, not only enterprise.
- Non-SSD bootstrap calls `loadDashboard({ scope: "institution" })` explicitly.
- Silent auto-refresh updates institution population, staff, matrix, and misconduct hosts without full page rebuild.
- SSD: use sidebar **Institution Dashboard** or Control Center → Institution Dashboard; optional institution picker passes `institution_id` to summary API.

### Performance — By learning area
- Removed hardcoded 4-subject demo (`Math`, `English`, `Science`, `Kiswahili`).
- Catalogue from `meta.cbcLearningAreas`, `meta.cbcLearningAreasByLevel`, and `meta.cbcLevels` (aligned with `src/config/cbcLibrary.js`).
- `getLearningAreasForGrade(grade)` when grade filter is set; otherwise institution level (`portalContext.institution_level`: P, PJ, JS, SS).
- Demo state: full catalogue for the institution’s level with generated sample means when no marks exist.
- Live state: all recorded learning areas merged with catalogue; no cap at 4 or 8 for institution bar chart.
- Summary API query always includes `academic_year`; optional `grade`, `stream`, `learner_id` from performance toolbar (institution + enterprise).

## Dashboard panels (rev162 baseline)

### Institution Population
- All 17 CBC grades: Play Group, PP1, PP2, Grade 1–12, Form 3, Form 4
- Horizontal chip row with distinct gradient/border color per grade
- Each chip: **Male** and **Female** counts (default 0)
- Data: `GET /api/dashboard/summary` → `gradePopulationSummary` or `learnersByGradeGender`

### Staff
- Horizontal chips: Teachers Male, Teachers Female, Present, Absent, Suspended, Retired, Interdicted, Transferred, On Leave
- Distinct colors; 0 when no data
- Data: `stats` + `staffBreakdown` on dashboard summary

### Institution Matrix
- Horizontal chips per grade: Present / Absent (0 default)
- Data: `dailyAttendanceMatrix.grades`

### Misconduct & Indiscipline Track (dashboard card)
- 17-grade grid; **single grade click** drills down to that grade only
- Drill-down columns: learner name, offence, date, action taken, by whom
- API: `GET /api/misconduct/incidents?grade=Grade%208` (optional `gender` filter)

### Performance
- Visible **Academic year** label + select (default current year e.g. 2026/2027)
- Mutual exclusion: per-learner checklist vs grade/stream toolbar filters
- Per learner: grade/stream → checklist → **Process** → charts update
- Bar chart uses full CBC learning-area catalog from meta/`cbcLibrary` for institution level or selected grade

## Sidebar
- **Double-click** parent module or submodule → close workspace / return to dashboard home (or collapse section when already on dashboard)
- Implemented in `bindSidebar()` via `handleSidebarModuleDoubleClick()`

## Admission module
- Submodule: **Misconduct & Indiscipline Entry** → `misconduct-track` hub register tab
- `SIDEBAR_SUBMODULES.admission` includes `admission-misconduct-entry`

## API extensions (`/api/dashboard/summary`)
- `gradePopulationSummary.grades[]` — `{ grade, male, female, other, total }`
- `staffBreakdown` — staff status counts for dashboard chips
- Query: `scope`, `academic_year`, `grade`, `stream`, `learner_id`, `institution_id` (SSD institution view)

## Preserved from rev152–rev161
- SSD enterprise portal alignment, roles portal, single submodule admission view
- Compact icon tabs, legacy KPI cards removed, MWENDEGU hidden from public portal
- Edwin Onyango undeletable (primary SSD), OTP `support@theimis.com`

## Verify
```bash
node --check public/dashboard.js
node --check src/app.js
node --check public/modules/misconduct/hub.js
```

### Manual checks
1. **SSD** → Institution Dashboard: horizontal population, staff chips, matrix, misconduct grid, performance with full learning-area bar chart (not 4 subjects).
2. **HOI** → Institution Dashboard: same panels and performance filters; summary requests include `academic_year` and filter params.
3. Hard refresh (Ctrl+F5); footer shows `rev163-institution-dashboard`.
