# REV164 — Institution Dashboard Complete

**Bundle ID:** `rev164-institution-complete`  
**Scope:** `loadDashboard({ scope: "institution" })` only (HOI + SSD with institution picker)

## A. Sidebar double-click
- [ ] Double-click any sidebar module or submodule while in a workspace → returns to Institution Dashboard home
- [ ] Double-click while already on Institution Dashboard → refreshes panels in place
- [ ] SSD: after viewing Institution Dashboard, leaving and double-clicking returns to **institution** scope (not enterprise)

## B. Institution Population
- [ ] Horizontal row: Play Group → Form 4 (17 grades), distinct chip colors
- [ ] Each chip shows **Male 0** / **Female 0** stacked (updates when data exists)
- [ ] `renderInstitutionPopulationHorizontal` called from `renderInstitutionAnalyticsGrid`

## C. Staff panel
- [ ] Horizontal chips: Teachers Male, Teachers Female, Present, Absent, Suspended, Retired, Interdicted, Transferred, On Leave
- [ ] Distinct colors; all show 0 when no data

## D. Institution Matrix
- [ ] All grades horizontal with Present / Absent per grade (0 default)

## E. Misconduct card
- [ ] Grade click drills down to that grade only
- [ ] Columns: learner name, offence, date, action taken, by whom
- [ ] API: `GET /api/misconduct/incidents?grade=...` (grade filter mandatory)

## F. Performance
- [ ] Visible **Academic year** label + dropdown (default current year e.g. 2026/2027)
- [ ] Per-learner mode disables grade/stream toolbar; grade/stream disables learner checklist
- [ ] Learner checklist + **Process** button updates charts
- [ ] By learning area: full CBC catalogue from meta (not 4-subject demo)
- [ ] SSD institution picker passes correct `institutionLevel` for catalogue

## G. Admission
- [ ] Submodule **Misconduct & Indiscipline Entry** → misconduct-track register tab (no 404)

## H. API
- [ ] `/api/admission/learners` accepts `q` and legacy `search` query params
- [ ] `/api/dashboard/summary?scope=institution` returns `gradePopulationSummary`, `staffBreakdown`, `dailyAttendanceMatrix`, `gradeMisconductSummary`, `institutionLevel`

## I. Chrome / scope
- [ ] `#dashboardAnalyticsPanel` visible on institution dashboard (not hidden by `syncDashboardChrome`)
- [ ] `renderDashboardAnalytics` uses `renderInstitutionAnalyticsGrid` when `scope !== "enterprise"`
- [ ] Non-SSD bootstrap: `loadDashboard({ scope: "institution" })`

## J. Preserved (rev152–rev163)
- [ ] Single submodule admission view (no focus → picker only)
- [ ] Compact icon tabs (<1cm / 10mm row)
- [ ] SSD enterprise portal alignment (rev160)
- [ ] Portal roles aligned with login index

## Verify

```bash
node --check public/dashboard.js
node --check src/app.js
node --check public/modules/misconduct/hub.js
```

### Manual
1. **HOI** → Institution Dashboard: all panels + performance filters
2. **SSD** → Control Center → Institution Dashboard (+ picker): same panels
3. Hard refresh (Ctrl+F5); footer shows **rev164-institution-complete**
