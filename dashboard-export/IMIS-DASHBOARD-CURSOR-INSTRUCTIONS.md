# IMIS ENTERPRISE PLATFORM
# COMPREHENSIVE CURSOR IMPLEMENTATION INSTRUCTIONS
# DASHBOARD EXPANSION — ALL 12 PRIMARY DASHBOARDS

**DOCUMENT:** `IMIS-DASHBOARD-CURSOR-INSTRUCTIONS.md`
**REVISION:** Rev 280 — Dashboard Ownership & Content Expansion
**STATUS:** Canonical — supersedes any previous partial dashboard specs
**PREPARED:** June 2026
**ARCHITECT:** Edwin Onyango-Mwendegu Enterprise Limited — Super System Developer

---

## PREAMBLE — READ BEFORE TOUCHING CODE

You are expanding the IMIS dashboard system from the current **9 primary dashboards** to a **fully specified 12-dashboard ecosystem**. The three new dashboards to implement alongside the existing nine are:

- **Learner Dashboard** (`learner`)
- **Support Staff Dashboard** (`support-staff`)
- **Service Provider Dashboard** (`service-provider`)

All 12 dashboards must conform to the existing master layout spec (`00-MASTER-LAYOUT-SPEC.md`). Every design decision below is **non-negotiable** unless marked `[OPTIONAL]`.

---

## SECTION 0 — ABSOLUTE RULES

0.1 **Never delete** any existing module, sub-module, sidebar entry, `data-chart-id`, or API route.

0.2 **Never rewrite** `public/dashboard.js` unless a specific targeted change is required. It is 1.2MB of module routing — surgical edits only.

0.3 **Never duplicate** dashboard shells. All 12 dashboards feed into the single `#dashboardAnalyticsPanel` via the `BUILDERS[scope]` dispatch pattern.

0.4 **Multi-tenant isolation is inviolable.** Every API call must include `institution_id` scoping. Enterprise scope uses aggregate queries only.

0.5 **Spacing tokens are mandatory.** Paragraph: 0–4px. Section: 4–8px. Line-height: 1.0–1.1. Card padding: 8–12px. **No oversized components.**

0.6 **Card density targets:** Desktop 8–12 per row. Laptop 6–8. Tablet 4–6. Mobile 2.

0.7 **All chart IDs (`data-chart-id`) must remain stable.** New charts use namespaced IDs: `{scope}-{widget-slug}`.

0.8 **Every dashboard must satisfy the Global Dashboard Rules (§7 of master spec):** KPI Cards · Trend Analytics · Real-Time Analytics · Charts · AI Insights · Recent Activities · Notifications · Reports · Quick Actions · Search & Filters.

0.9 **Theme ownership is exclusive.** Each dashboard owns exactly one theme class and color pair. No two dashboards share a theme.

---

## SECTION 1 — DESIGN SYSTEM TOKENS (UNIFIED)

Apply these tokens globally. They extend the existing `imis-dashboard-intel-rev270.css` — do not create a parallel CSS file.

### 1.1 Dashboard Themes

| Dashboard | Scope Key | CSS Theme Class | Primary Color | Accent Color |
|-----------|-----------|-----------------|---------------|--------------|
| Enterprise | `enterprise` | `imis-dash-enterprise` | `#0a1628` (Dark Navy) | `#f5a623` (Gold) |
| Ministry of Education | `moe` | `imis-dash-moe` | `#1a5c2e` (Forest Green) | `#ffffff` |
| TSC | `tsc` | `imis-dash-tsc` | `#4a1a7c` (Deep Purple) | `#ffffff` |
| Institution | `institution` | `imis-dash-institution` | `#0d3b8c` (Royal Blue) | `#ffffff` |
| Finance | `finance` | `imis-dash-finance` | `#0d4a2e` (Dark Green) | `#2ecc71` |
| HR | `hr` | `imis-dash-hr` | `#1a237e` (Indigo) | `#7986cb` |
| Teacher | `teacher` | `imis-dash-teacher` | `#0a5c3a` (Emerald) | `#4caf50` |
| Parent | `parent` | `imis-dash-parent` | `#d45200` (Deep Orange) | `#ff8c00` |
| BoM & PA | `bom` | `imis-dash-bom` | `#6b0000` (Maroon) | `#f5a623` (Gold) |
| Learner | `learner` | `imis-dash-learner` | `#005b8e` (Ocean Blue) | `#00bcd4` (Cyan) |
| Support Staff | `support-staff` | `imis-dash-support` | `#37474f` (Steel) | `#78909c` |
| Service Provider | `service-provider` | `imis-dash-service` | `#1b3a4b` (Dark Teal) | `#00acc1` |

### 1.2 Shared Metric Card Variants

```css
/* Status indicator colors — same across all dashboards */
--imis-ok:      #2ecc71;
--imis-warn:    #f39c12;
--imis-alert:   #e74c3c;
--imis-neutral: #95a5a6;
--imis-info:    #3498db;
```

### 1.3 Live Lesson Status Colors (Institution Dashboard)

```css
--lesson-on-time: #2ecc71;   /* Green */
--lesson-late:    #f39c12;   /* Yellow */
--lesson-missed:  #e74c3c;   /* Red */
```

---

## SECTION 2 — FILES TO MODIFY (PRIORITY ORDER)

| Priority | File | What to change |
|----------|------|----------------|
| **1** | `public/css/imis-dashboard-intel-rev270.css` | Add theme classes for 3 new dashboards; add Live Lesson Board CSS; add ownership-exclusive widget CSS |
| **2** | `public/js/imis-dashboard-intelligence.js` | Add `buildLearnerLayout`, `buildSupportStaffLayout`, `buildServiceProviderLayout`; extend existing 9 builders with missing widgets per ownership spec below |
| **3** | `public/js/imis-dashboard-themes.js` | Add 3 new theme entries; update theme cycle |
| **4** | `public/js/imis-dashboard-demo-data.js` | Add demo data for 3 new scopes |
| **5** | `public/js/imis-phase4-hubs.js` | Add Learner hub, Support Staff hub, Service Provider hub section renderers |
| **6** | `routes/dashboard-intelligence.js` | Add API endpoints for 3 new scopes |
| **7** | `public/dashboard.js` | Add 3 new scope entries to `BUILDERS` dispatch map and sidebar `SIDEBAR_SUBMODULES` |
| **8** | `public/dashboard.html` | No structural changes unless header markup requires it |

---

## SECTION 3 — DASHBOARD 1: ENTERPRISE DASHBOARD

**Theme:** Dark Navy `#0a1628` + Gold `#f5a623`
**Scope:** `enterprise`
**Builder:** `buildEnterpriseLayout`
**Users:** System Owners · National Administrators · Enterprise Executives · Policy Makers
**Target Widget Count:** 100+

### 3.1 Layout Flow (Canonical Top → Bottom)

```
[GLOBAL REFRESH BAR]
[INSTITUTION PICKER — All Institutions | Filter by County]
[DEMO BANNER — SSD / sparse data]
↓
[ZONE A] ENTERPRISE EXECUTIVE SUMMARY — KPI CARDS (12 cards, 1 row)
↓
[ZONE B] LIVE SYSTEM STATUS — 5-second refresh
↓
[ZONE C] NATIONAL ENROLLMENT INTELLIGENCE
↓
[ZONE D] NATIONAL ACADEMIC INTELLIGENCE
↓
[ZONE E] NATIONAL ATTENDANCE INTELLIGENCE
↓
[ZONE F] NATIONAL FINANCE INTELLIGENCE
↓
[ZONE G] NATIONAL HR INTELLIGENCE
↓
[ZONE H] NATIONAL COMPLIANCE INTELLIGENCE
↓
[ZONE I] PREDICTIVE INTELLIGENCE
↓
[ZONE J] KENYA COUNTY MAP ANALYTICS
↓
[ZONE K] LIVE NATIONAL MONITORING
↓
[ZONE L] AI INSIGHTS — ENTERPRISE
↓
[ZONE M] RECENT ACTIVITIES
↓
[ZONE N] QUICK ACTIONS
```

### 3.2 Zone A — Enterprise Executive Summary (KPI Strip)

12 KPI cards in one horizontal dense row:

| Card | Data Point | Icon | Color Indicator |
|------|-----------|------|-----------------|
| Total Institutions | Count | 🏫 | Neutral |
| Active Institutions | Count + % of total | 🟢 | `--imis-ok` |
| Inactive Institutions | Count | 🔴 | `--imis-alert` |
| Total Learners | Count | 👩‍🎓 | Info |
| Total Teachers | Count | 👩‍🏫 | Info |
| Total Staff | Count | 👥 | Info |
| Total Parents | Count | 👨‍👩‍👧 | Info |
| Active Users Today | Count | 🔵 | `--imis-info` |
| System Usage Today | Sessions | 📊 | Neutral |
| System Usage This Month | Sessions | 📈 | Neutral |
| System Usage This Year | Sessions | 📅 | Neutral |
| Security Alerts | Count | 🔒 | `--imis-alert` if > 0 |

**Chart IDs:** `enterprise-exec-kpi-{1..12}`

### 3.3 Zone B — Live System Status (5-second refresh)

`chartRowQuad`:
- CPU Usage — gauge + sparkline (`enterprise-cpu-gauge`)
- RAM Utilization — gauge + value (`enterprise-ram-gauge`)
- Storage — donut (`enterprise-storage-donut`)
- API Throughput — live line (`enterprise-api-line`)

`chartRowQuad`:
- Active Sessions — live counter (`enterprise-sessions-live`)
- Queue Status — status pills (`enterprise-queue-status`)
- Database Health — status badge (`enterprise-db-health`)
- Backup Status — last backup timestamp + indicator (`enterprise-backup-status`)

### 3.4 Zone C — National Enrollment Intelligence

`chartRowQuad`:
- Enrollment by Institution — horizontal bar chart (`enterprise-enroll-by-inst`)
- Enrollment by Grade — bar chart (`enterprise-enroll-by-grade`)
- Enrollment by Gender — donut (`enterprise-enroll-gender-donut`)
- Enrollment Trends — multi-line chart, 5-year overlay (`enterprise-enroll-trend`)

`chartRowQuad`:
- Admission Trends — line chart (`enterprise-admission-trend`)
- Transfer Trends — line chart, transfers in vs out (`enterprise-transfer-trend`)
- New Institutions This Year — KPI + sparkline (`enterprise-new-inst-year`)
- Growth Rate — gauge (`enterprise-growth-gauge`)

### 3.5 Zone D — National Academic Intelligence

`chartRowQuad`:
- National Mean Scores — gauge + historical line (`enterprise-mean-score`)
- National Performance Trends — multi-line, termly (`enterprise-perf-trend`)
- Institution Rankings — ranked bar chart top 20 (`enterprise-inst-rankings`)
- Subject Rankings — horizontal ranked bar (`enterprise-subject-rankings`)

`chartRowDuo`:
- Grade Rankings — heat grid, grade × institution (`enterprise-grade-rankings`)
- Performance Distribution — bell curve / histogram (`enterprise-perf-dist`)

### 3.6 Zone E — National Attendance Intelligence

`chartRowQuad`:
- Learner Attendance Today — gauge % (`enterprise-learner-att-today`)
- Teacher Attendance Today — gauge % (`enterprise-teacher-att-today`)
- Staff Attendance Today — gauge % (`enterprise-staff-att-today`)
- Attendance Trends — multi-line, 12-month (`enterprise-att-trend`)

`chartRowSingle`:
- National Attendance Heatmap — County × Day of Week (`enterprise-att-heatmap`)

### 3.7 Zone F — National Finance Intelligence

`chartRowQuad`:
- Fee Collection Trends — line chart, monthly (`enterprise-fee-collection-trend`)
- Revenue Trends — area chart (`enterprise-revenue-trend`)
- Expenditure Trends — bar chart (`enterprise-expenditure-trend`)
- Budget Utilization — donut + % label (`enterprise-budget-utilization`)

### 3.8 Zone G — National HR Intelligence

`chartRowQuad`:
- Teacher Population — KPI + donut (`enterprise-teacher-population`)
- Qualification Analysis — stacked bar (`enterprise-qualification-analysis`)
- Teacher Distribution by County — choropleth or bar (`enterprise-teacher-dist-county`)
- Staffing Gaps — heatmap, county × level (`enterprise-staffing-gaps`)

### 3.9 Zone H — National Compliance Intelligence

`chartRowQuad`:
- CBC Compliance % — gauge (`enterprise-cbc-compliance`)
- Attendance Compliance % — gauge (`enterprise-att-compliance`)
- Lesson Compliance % — gauge (`enterprise-lesson-compliance`)
- Examination Compliance % — gauge (`enterprise-exam-compliance`)

### 3.10 Zone I — Predictive Intelligence

`chartRowQuad`:
- Enrollment Forecast — dashed projection line overlaid on historical (`enterprise-enroll-forecast`)
- Revenue Forecast — area with CI band (`enterprise-revenue-forecast`)
- Dropout Forecast — risk heat map (`enterprise-dropout-forecast`)
- Staffing Forecast — bar + projection (`enterprise-staffing-forecast`)

### 3.11 Zone J — Kenya County Map Analytics

`chartRowSingle`:
- Interactive Kenya county grid/map — color intensity by: Institutions · Learners · Teachers · Performance · Infrastructure
- Toggle buttons for each metric layer
- Click county → drill to county dashboard slice
- `data-chart-id="enterprise-kenya-county-map"`

### 3.12 Zone K — Live National Monitoring (real-time feed)

`chartRowQuad`:
- Live Institution Activity — scrolling feed of active institutions (`enterprise-live-inst-activity`)
- Live Lesson Attendance — count, % on-time/late/missed (`enterprise-live-lesson-att`)
- Live Attendance Feed — event stream (`enterprise-live-att-feed`)
- Live Alerts — system + security alert ticker (`enterprise-live-alerts`)

`chartRowSingle`:
- Live Notifications board — full-width scrolling panel (`enterprise-live-notifications`)

### 3.13 Zone L — AI Insights

Six AI insight cards (horizontal strip):
- Predicted Growth · Predicted Revenue · Predicted Enrollment · Risk Alerts · Security Threats · AI Recommendations
- Hook: `enterprise-ai` sub-modules

### 3.14 Zone M/N — Recent Activities + Quick Actions

Recent Activities: Last 20 system events, filterable by institution.
Quick Actions: Generate national report · Export county data · Broadcast alert · Manage institutions · System settings

---

## SECTION 4 — DASHBOARD 2: MINISTRY OF EDUCATION DASHBOARD

**Theme:** Forest Green `#1a5c2e` + White
**Scope:** `moe`
**Builder:** `buildMoeLayout`
**Users:** MoE Executives · Policy Analysts · Education Officers
**Widget Count Target:** 60+

### 4.1 Ownership Rules

**MUST contain:**
- Enrollment Analytics (national level)
- Curriculum Implementation tracking
- CBC Compliance by institution and county
- Institutional Compliance matrix
- Examination Analytics (national aggregate)
- National Academic Trends
- Gender Parity Analysis
- Infrastructure Analysis
- Resource Allocation Analysis
- National Attendance Analysis
- Education Quality Indicators
- Policy Implementation Monitoring
- School Performance Rankings
- National Education Heatmaps
- Strategic Goal Tracking

**MUST NOT contain:**
- Individual teacher lesson operations
- Individual learner activity data
- Financial transaction details

### 4.2 Layout Flow

```
[CONTEXT BAR + INSTITUTION PICKER + MODULE FILTER + INLINE ACTIVITY RAIL]
↓
[KPI STRIP — 14 KPIs]
↓
[GAUGE ROW — 3 gauges]
↓
[ENROLLMENT ANALYTICS — chartRowQuad × 2]
↓
[CURRICULUM & CBC COMPLIANCE — chartRowQuad]
↓
[EXAMINATION ANALYTICS — chartRowQuad]
↓
[GENDER PARITY ANALYSIS — chartRowQuad]
↓
[NATIONAL ATTENDANCE ANALYSIS — chartRowQuad + heatmap]
↓
[EDUCATION QUALITY INDICATORS — chartRowQuad]
↓
[INFRASTRUCTURE ANALYSIS — chartRowQuad]
↓
[SCHOOL PERFORMANCE RANKINGS — ranked table]
↓
[STRATEGIC GOAL TRACKING — progress bars]
↓
[POLICY IMPLEMENTATION MONITORING — status board]
↓
[NATIONAL EDUCATION HEATMAPS — county grid]
↓
[AI INSIGHTS] [QUICK ACTIONS] [REPORTS SHORTCUTS]
```

### 4.3 KPI Strip (14 cards)

National Enrollment · Boys Enrolled · Girls Enrolled · Gender Parity Index · National Mean Score · Attendance Rate · CBC Rollout % · Examination Completion % · Institutions Compliant · Institutions Non-Compliant · New Classrooms This Year · Teacher Vacancy Rate · Bursary Recipients · Dropout Rate

### 4.4 Chart IDs (namespaced `moe-*`)

`moe-enrollment-by-county` · `moe-enrollment-trend` · `moe-gender-parity-donut` · `moe-gender-parity-trend` · `moe-cbc-compliance-gauge` · `moe-cbc-coverage-by-grade` · `moe-exam-completion` · `moe-national-mean-trend` · `moe-subject-performance` · `moe-attendance-national` · `moe-attendance-heatmap` · `moe-infrastructure-status` · `moe-resource-allocation` · `moe-performance-rankings` · `moe-strategic-goals` · `moe-policy-monitor` · `moe-county-heatmap` · `moe-quality-indicators` · `moe-dropout-trend` · `moe-bursary-analysis`

---

## SECTION 5 — DASHBOARD 3: TSC DASHBOARD

**Theme:** Deep Purple `#4a1a7c` + White
**Scope:** `tsc`
**Builder:** `buildTscLayout`
**Users:** TSC Officers · HR Analysts · Regional Directors
**Widget Count Target:** 60+

### 5.1 Ownership Rules

**MUST contain:**
Teacher Population · Teacher Attendance · Teacher Deployment · Teacher Qualification Analysis · Teacher Licensing · Teacher Promotions · Teacher Appraisals · Teacher Transfers · Teacher Leave Management · Teacher Discipline · Teacher Workload Analysis · Teacher Subject Allocation · Teacher Lesson Compliance · Teacher Performance Indicators · Teacher Attendance Heatmaps · Teacher Risk Indicators

**MUST NOT contain:**
Fee management · Learner fee balances · Parent information

### 5.2 Layout Flow

```
[CONTEXT + PICKER + FILTER + RAIL]
↓
[KPI STRIP — 12 cards]
↓
[GAUGE ROW — 3 gauges]
↓
[TEACHER POPULATION ANALYTICS — chartRowQuad]
↓
[TEACHER ATTENDANCE — chartRowQuad + heatmap]
↓
[DEPLOYMENT & ALLOCATION — chartRowQuad]
↓
[LESSON COMPLIANCE — chartRowQuad]
↓
[APPRAISALS & PROMOTIONS — chartRowQuad]
↓
[LEAVE MANAGEMENT — chartRowQuad]
↓
[TEACHER DISCIPLINE — chartRowQuad]
↓
[RISK INDICATORS — alert panel]
↓
[COUNTY CATALOG MICRO-PANEL]
↓
[LA CATALOG MICRO-PANEL]
↓
[AI INSIGHTS] [QUICK ACTIONS] [REPORTS SHORTCUTS]
```

### 5.3 KPI Strip (12 cards)

Total TSC Teachers · On Duty Today · On Leave · Deployed · Undeployed · Promotions This Year · Transfers This Year · Pending Appraisals · Active Disciplinary Cases · Licenses Expiring · Lesson Compliance % · CPD Hours This Year

### 5.4 Chart IDs (namespaced `tsc-*`)

`tsc-teacher-population` · `tsc-qualification-breakdown` · `tsc-gender-dist` · `tsc-county-dist` · `tsc-att-daily` · `tsc-att-weekly` · `tsc-att-monthly` · `tsc-att-status-donut` · `tsc-att-heatmap` · `tsc-lessons-planned-vs-taught` · `tsc-coverage-trend` · `tsc-plan-status` · `tsc-cpd-hours` · `tsc-workload-dist` · `tsc-leave-analysis` · `tsc-absenteeism-trend` · `tsc-retirements` · `tsc-appraisal-status` · `tsc-promotion-pipeline` · `tsc-transfer-flow` · `tsc-discipline-cases` · `tsc-risk-indicators`

---

## SECTION 6 — DASHBOARD 4: INSTITUTION DASHBOARD

**Theme:** Royal Blue `#0d3b8c` + White
**Scope:** `institution`
**Builder:** `buildInstitutionLayout`
**Users:** Principal · Deputy Principal · ICT Manager
**Target Widget Count:** 80–100+
**This is the second most powerful dashboard in the system.**

### 6.1 Layout Flow

```
[GLOBAL REFRESH BAR]
[DEMO BANNER — sparse data]
↓
[ZONE A] EXECUTIVE SUMMARY — KPI CARDS (12 cards)
↓
[ZONE B] LIVE LESSON ATTENDANCE BOARD
↓
[ZONE C] ATTENDANCE COMMAND CENTER
↓
[ZONE D] ACADEMIC INTELLIGENCE CENTER
↓
[ZONE E] EXAMINATION MONITORING CENTER
↓
[ZONE F] CBC MONITORING CENTER
↓
[ZONE G] FINANCE INTELLIGENCE CENTER
↓
[ZONE H] HR INTELLIGENCE CENTER
↓
[ZONE I] LEARNER POPULATION ANALYTICS
↓
[ZONE J] DISCIPLINE INTELLIGENCE CENTER
↓
[ZONE K] HEALTH INTELLIGENCE CENTER
↓
[ZONE L] COMMUNICATION CENTER
↓
[ZONE M] EVENTS AND CALENDAR CENTER
↓
[ZONE N] RESOURCE UTILIZATION CENTER
↓
[ZONE O] SECURITY AND COMPLIANCE CENTER
↓
[ZONE P] PREDICTIVE ANALYTICS CENTER
↓
[ZONE Q] WORKFLOW CENTER
↓
[AI INSIGHTS] [RECENT ACTIVITIES] [QUICK ACTIONS]
```

### 6.2 Zone A — Executive Summary KPI Strip

| # | Card | Data |
|---|------|------|
| 1 | Total Learners | Count |
| 2 | Boys | Count |
| 3 | Girls | Count |
| 4 | PWD Learners | Count |
| 5 | Teachers | Count |
| 6 | Support Staff | Count |
| 7 | Classes | Count |
| 8 | Streams | Count |
| 9 | Attendance % Today | Gauge color |
| 10 | Fee Collection % | Gauge color |
| 11 | Mean Score | Latest exam |
| 12 | Open Discipline Cases | Alert color if > 0 |

### 6.3 Zone B — LIVE LESSON ATTENDANCE BOARD (CRITICAL WIDGET)

**This is the signature widget of the Institution Dashboard.**

Full-width table, auto-refreshes every 60 seconds.

**Table columns:**
| Grade | Stream | Learning Area | Teacher | Lesson Time | Clock In | Clock Out | Status |
|-------|--------|---------------|---------|-------------|----------|-----------|--------|

**Status rendering:**
- 🟢 **On Time** — `background: var(--lesson-on-time)` — teacher clocked in ≤ 5 min after lesson start
- 🟡 **Late** — `background: var(--lesson-late)` — teacher clocked in > 5 min after lesson start
- 🔴 **Missed** — `background: var(--lesson-missed)` — no clock-in recorded past lesson start

**Summary KPIs above the table (4 cards):**
- Total Lessons Today · On Time · Late · Missed

**Chart ID:** `institution-live-lesson-board`

**CSS class:** `.imis-live-lesson-board`

**Implementation notes:**
- Table rows sorted by: Missed first, Late second, On Time last
- Each row is clickable → drill to teacher profile
- Missed rows pulse with CSS animation (`@keyframes imis-missed-pulse`)
- Status summary chips auto-update on refresh

### 6.4 Remaining Zone Chart IDs (namespaced `inst-*`)

`inst-att-present` · `inst-att-absent` · `inst-att-late` · `inst-att-excused` · `inst-att-sick` · `inst-att-daily-trend` · `inst-att-weekly-trend` · `inst-att-grade-heatmap` · `inst-mean-score` · `inst-perf-trend` · `inst-top-stream` · `inst-subject-perf` · `inst-grade-rankings` · `inst-teacher-perf` · `inst-exam-schedule` · `inst-exam-completion` · `inst-cbc-coverage` · `inst-cbc-competency` · `inst-cbc-strands` · `inst-fee-collected` · `inst-fee-outstanding` · `inst-fee-trend` · `inst-defaulters` · `inst-staff-dist` · `inst-staff-att` · `inst-leave-summary` · `inst-enrollment-trend` · `inst-grade-dist` · `inst-gender-dist` · `inst-discipline-open` · `inst-discipline-trend` · `inst-health-cases` · `inst-health-trend` · `inst-resource-util` · `inst-compliance-score` · `inst-risk-heatmap` · `inst-dropout-prediction` · `inst-fee-defaulter-prediction`

---

## SECTION 7 — DASHBOARD 5: FINANCE DASHBOARD

**Theme:** Dark Green `#0d4a2e` + Emerald `#2ecc71`
**Scope:** `finance`
**Builder:** `buildFinanceLayout`
**Users:** Bursar · Finance Officer · Accounts Staff
**Target Widget Count:** 50+

### 7.1 Ownership Rules

**MUST contain:**
Revenue Analytics · Fee Collection Analytics · Outstanding Balances · Debtors Analysis · Creditors Analysis · Budget Utilization · Expenditure Analysis · Cash Flow · Income Trends · Financial Forecasting · Fee Payment Compliance · Payment Methods Analysis · Collection Efficiency Analysis · Financial Risks · Pending Invoices · Pending Payments · Financial Approvals

**MUST NOT contain:**
Teacher lesson data · Examination performance data

### 7.2 Layout Flow

```
[CONTEXT + FILTER + RAIL]
↓
[KPI STRIP — 8 cards]
↓
[GAUGE ROW — 3 gauges: Collection Efficiency | Budget Utilization | Cash Flow Health]
↓
[FEE COLLECTION ANALYTICS — chartRowQuad]
↓
[REVENUE & EXPENDITURE — chartRowQuad]
↓
[OUTSTANDING BALANCES & DEBTORS — chartRowQuad]
↓
[BUDGET UTILIZATION — chartRowQuad]
↓
[CASH FLOW — chartRowDuo]
↓
[FINANCIAL FORECASTING — chartRowQuad]
↓
[PAYMENT METHODS ANALYSIS — chartRowQuad]
↓
[PENDING INVOICES TABLE — full width]
↓
[PENDING PAYMENTS TABLE — full width]
↓
[FINANCIAL APPROVALS QUEUE]
↓
[AI INSIGHTS] [QUICK ACTIONS] [REPORTS SHORTCUTS]
```

### 7.3 KPI Strip (8 cards)

Expected Fees · Collected · Outstanding · Collection Rate % · Total Revenue Today · Budget Balance · Defaulters Count · Pending Approvals

### 7.4 Chart IDs (namespaced `fin-*`)

`fin-fee-collection-trend` · `fin-revenue-trend` · `fin-expenditure-trend` · `fin-budget-utilization` · `fin-cash-flow` · `fin-outstanding-balances` · `fin-debtors-analysis` · `fin-creditors-analysis` · `fin-payment-methods` · `fin-collection-efficiency` · `fin-income-trend` · `fin-forecast` · `fin-risk-matrix` · `fin-pending-invoices-table` · `fin-pending-payments-table` · `fin-approvals-queue` · `fin-capitation-breakdown` · `fin-term-analysis`

---

## SECTION 8 — DASHBOARD 6: HR DASHBOARD

**Theme:** Indigo `#1a237e` + Light Indigo `#7986cb`
**Scope:** `hr`
**Builder:** `buildHrLayout`
**Users:** HR Manager · Recruitment Officer · Administration
**Target Widget Count:** 45+

### 8.1 Ownership Rules

**MUST contain:**
Employee Population · Staff Attendance · Leave Management · Recruitment · Promotions · Performance Appraisals · Workforce Planning · Qualification Analysis · Staff Age Distribution · Staff Gender Distribution · Contract Tracking · Retirement Forecasting · Staff Performance Analytics · Staff Turnover Analytics

### 8.2 Layout Flow

```
[CONTEXT + FILTER + RAIL]
↓
[KPI STRIP — 9 cards]
↓
[GAUGE ROW — 3 gauges]
↓
[STAFF POPULATION ANALYTICS — chartRowQuad]
↓
[ATTENDANCE ANALYTICS — chartRowQuad + coverage block]
↓
[LEAVE MANAGEMENT — chartRowQuad]
↓
[RECRUITMENT PIPELINE — chartRowQuad]
↓
[APPRAISALS & PROMOTIONS — chartRowQuad]
↓
[QUALIFICATION ANALYSIS — chartRowQuad]
↓
[WORKFORCE PLANNING — chartRowQuad]
↓
[TURNOVER & RETIREMENT — chartRowQuad]
↓
[CONTRACT TRACKING TABLE]
↓
[AI INSIGHTS] [QUICK ACTIONS] [REPORTS SHORTCUTS]
```

### 8.3 KPI Strip (9 cards)

Total Employees · Teachers · Support Staff · On Leave Today · Active Today · Pending Appraisals · Open Vacancies · Contracts Expiring This Month · Retiring This Year

### 8.4 Chart IDs (namespaced `hr-*`)

`hr-staff-population` · `hr-staff-att-daily` · `hr-staff-att-trend` · `hr-qualification-breakdown` · `hr-gender-dist` · `hr-age-distribution` · `hr-leave-types` · `hr-leave-trend` · `hr-leave-balance` · `hr-recruitment-pipeline` · `hr-appraisal-status` · `hr-promotion-trend` · `hr-workload-dist` · `hr-cpd-progress` · `hr-la-catalog` · `hr-county-catalog` · `hr-contract-tracking` · `hr-retirement-forecast` · `hr-turnover-rate` · `hr-workforce-plan`

---

## SECTION 9 — DASHBOARD 7: TEACHER DASHBOARD

**Theme:** Emerald Green `#0a5c3a` + Light Green `#4caf50`
**Scope:** `teacher`
**Builder:** `buildTeacherLayout`
**Users:** Individual Teacher (scope = their own data only)
**Target Widget Count:** 40+

### 9.1 Ownership Rules

**MUST contain:**
Today's Timetable · Upcoming Lessons · Active Lessons · Lesson Clock In · Lesson Clock Out · Lesson Attendance Compliance · Assessment Management · Assignment Management · Learner Progress · Subject Performance · CBC Tracking · Attendance Registers · Markbook Summary · Examination Tasks · Notifications · Announcements

**MUST NOT contain:**
Institution finances · HR administration data

### 9.2 Layout Flow

```
[CONTEXT + FILTER + RAIL]
↓
[KPI STRIP — 12 cards]
↓
[GAUGE ROW — 3 gauges: Mean Score | Assignment Completion | Submission Rate]
↓
[TODAY'S TIMETABLE — full-width timeline view]
↓
[LIVE LESSON PANEL — active lesson controls]
↓
[LESSON CLOCK IN/OUT PANEL]
↓
[ATTENDANCE REGISTERS — chartRowQuad]
↓
[LEARNER PROGRESS ANALYTICS — chartRowQuad]
↓
[SUBJECT PERFORMANCE — chartRowQuad]
↓
[CBC TRACKING — chartRowQuad]
↓
[ASSESSMENT MANAGEMENT — chartRowQuad]
↓
[ASSIGNMENT MANAGEMENT — chartRowQuad]
↓
[MARKBOOK SUMMARY — table]
↓
[EXAMINATION TASKS — checklist panel]
↓
[ATTENDANCE COVERAGE BLOCK]
↓
[MISCONDUCT FULL WIDTH]
↓
[NOTIFICATIONS + ANNOUNCEMENTS]
```

### 9.3 KPI Strip (12 cards)

Lessons Today · Lessons Completed · Lessons Remaining · Clock In Compliance % · Total Learners · Present Today · Assignments Pending Marking · Assessments Due · Mean Score (My Class) · CBC Coverage % · Late Submissions · Notifications Unread

### 9.4 Live Lesson Panel (Signature Widget)

```
┌─────────────────────────────────────────────┐
│  ACTIVE LESSON: Mathematics — Grade 7 Blue  │
│  Start: 09:00 | Duration: 40 min            │
│  [CLOCK IN]  [MARK ATTENDANCE]  [CLOCK OUT] │
└─────────────────────────────────────────────┘
```

**Chart ID:** `teacher-live-lesson-panel`

### 9.5 Chart IDs (namespaced `tchr-*`)

`tchr-timetable-today` · `tchr-lesson-compliance` · `tchr-attendance-register` · `tchr-att-trend` · `tchr-learner-progress` · `tchr-subject-mean` · `tchr-grade-mean` · `tchr-stream-mean` · `tchr-cbc-coverage` · `tchr-competency-progress` · `tchr-assessment-completion` · `tchr-assignment-status` · `tchr-submission-trend` · `tchr-markbook-summary` · `tchr-exam-tasks` · `tchr-live-lesson` · `tchr-mean-trend` · `tchr-la-dist` · `tchr-discipline-by-grade`

---

## SECTION 10 — DASHBOARD 8: PARENT/GUARDIAN DASHBOARD

**Theme:** Deep Orange `#d45200` + Orange `#ff8c00`
**Scope:** `parent`
**Builder:** `buildParentLayout`
**Users:** Parent / Guardian (scope = their enrolled child/children only)
**Target Widget Count:** 30+

### 10.1 Ownership Rules

**MUST contain:**
Child Attendance · Child Performance · Child Timetable · Fee Statements · Fee Balances · Assignment Tracking · CBC Progress · Discipline Reports · School Communications · Upcoming Events · Examination Results · Notifications

### 10.2 Layout Flow

```
[CONTEXT + FILTER + LEARNER SELECTOR (multi-child) + PARENT FEEDS]
↓
[KPI STRIP — 8 cards]
↓
[CHILD TIMETABLE — weekly view]
↓
[ATTENDANCE ANALYTICS — chartRowQuad]
↓
[ACADEMIC PERFORMANCE — chartRowQuad]
↓
[CBC PROGRESS — chartRowQuad]
↓
[ASSIGNMENT TRACKING — chartRowQuad]
↓
[FEE STATEMENTS & BALANCES — chartRowDuo]
↓
[EXAMINATION RESULTS — table]
↓
[DISCIPLINE REPORTS — chartRowDuo]
↓
[SCHOOL COMMUNICATIONS — feed]
↓
[UPCOMING EVENTS — calendar strip]
↓
[NOTIFICATIONS]
```

### 10.3 KPI Strip (8 cards)

Attendance Rate % · Days Present · Days Absent · Current Mean Score · Assignments Due · Fee Balance · CBC Competencies Achieved · Upcoming Events

### 10.4 Chart IDs (namespaced `prnt-*`)

`prnt-att-trend` · `prnt-att-status-donut` · `prnt-mean-score` · `prnt-la-performance` · `prnt-term-comparison` · `prnt-year-comparison` · `prnt-competency-radar` · `prnt-cbc-coverage` · `prnt-assignment-trend` · `prnt-assignment-status` · `prnt-fee-statement` · `prnt-fee-trend` · `prnt-discipline-summary` · `prnt-discipline-trend` · `prnt-exam-results` · `prnt-timetable` · `prnt-events-calendar` · `prnt-communications-feed`

---

## SECTION 11 — DASHBOARD 9: BoM & PA DASHBOARD

**Theme:** Maroon `#6b0000` + Gold `#f5a623`
**Scope:** `bom`
**Builder:** `buildBomLayout`
**Users:** Board of Management members · Parents Association
**Target Widget Count:** 35+

### 11.1 Ownership Rules

**MUST contain:**
Institutional Performance · Strategic Plans · Infrastructure Projects · Budget Summaries · Financial Oversight · Compliance Reports · Risk Reports · Development Projects · School Growth Trends

### 11.2 Layout Flow

```
[CONTEXT + FILTER + RAIL]
↓
[KPI STRIP — 8 cards]
↓
[GAUGES — 3: Performance | Budget Health | Compliance]
↓
[INSTITUTIONAL PERFORMANCE — chartRowQuad]
↓
[STRATEGIC PLANS — progress board]
↓
[INFRASTRUCTURE PROJECTS — chartRowQuad]
↓
[BUDGET SUMMARIES & FINANCIAL OVERSIGHT — chartRowQuad]
↓
[COMPLIANCE REPORTS — chartRowQuad]
↓
[RISK REPORTS — risk matrix]
↓
[DEVELOPMENT PROJECTS — pipeline table]
↓
[SCHOOL GROWTH TRENDS — chartRowQuad]
↓
[GOVERNANCE WORKFLOW PANEL]
↓
[AI INSIGHTS] [QUICK ACTIONS]
```

### 11.3 KPI Strip (8 cards)

Institution Mean Score · Enrollment Total · Fee Collection % · Budget Utilization % · Infrastructure Projects Active · Compliance Score % · Open Risk Items · Development Projects Milestone

### 11.4 Chart IDs (namespaced `bom-*`)

`bom-inst-performance` · `bom-enrollment-trend` · `bom-strategic-goals` · `bom-infra-projects` · `bom-budget-summary` · `bom-financial-oversight` · `bom-compliance-report` · `bom-risk-matrix` · `bom-dev-pipeline` · `bom-growth-trend` · `bom-governance-workflow`

---

## SECTION 12 — DASHBOARD 10: LEARNER DASHBOARD (NEW)

**Theme:** Ocean Blue `#005b8e` + Cyan `#00bcd4`
**Scope:** `learner`
**Builder:** `buildLearnerLayout` ← **NEW FUNCTION — CREATE**
**Users:** Individual Learner (scope = their own data only)
**Target Widget Count:** 30+

### 12.1 Ownership Rules

**MUST contain:**
Attendance · Timetable · Assignments · Assessments · Academic Performance · CBC Progress · Competency Tracking · Learning Resources · Announcements · Events · Discipline Status · Achievement Tracking

### 12.2 Layout Flow

```
[CONTEXT BAR — Learner name, Grade, Stream, Term, Week]
↓
[KPI STRIP — 8 cards]
↓
[TODAY'S TIMETABLE — timeline widget]
↓
[ACADEMIC PERFORMANCE — chartRowQuad]
↓
[CBC PROGRESS & COMPETENCY TRACKING — chartRowQuad]
↓
[ASSIGNMENTS & ASSESSMENTS — chartRowQuad]
↓
[ATTENDANCE SUMMARY — chartRowDuo]
↓
[ACHIEVEMENT TRACKING — achievement badge grid]
↓
[LEARNING RESOURCES — quick access panel]
↓
[DISCIPLINE STATUS — status card]
↓
[ANNOUNCEMENTS + EVENTS]
```

### 12.3 KPI Strip (8 cards)

Attendance % · Days Present · Current Mean Score · Assignments Due · Assessments Pending · CBC Competencies Met · Achievements Earned · Upcoming Events

### 12.4 Achievement Badge Grid

Display earned achievement badges in a responsive CSS grid.
- Badge types: Academic Excellence · Perfect Attendance · CBC Mastery · Subject Champion · Improvement Award
- Each badge: icon + label + date awarded
- CSS class: `.imis-achievement-grid`

### 12.5 Chart IDs (namespaced `lrnr-*`)

`lrnr-att-summary` · `lrnr-att-trend` · `lrnr-mean-score` · `lrnr-la-performance` · `lrnr-term-comparison` · `lrnr-cbc-coverage` · `lrnr-competency-radar` · `lrnr-assignment-status` · `lrnr-assignment-trend` · `lrnr-assessment-calendar` · `lrnr-timetable-today` · `lrnr-achievement-badges` · `lrnr-discipline-status` · `lrnr-learning-resources` · `lrnr-announcements` · `lrnr-events-calendar`

### 12.6 buildLearnerLayout() — Implementation Skeleton

```javascript
function buildLearnerLayout(panel, stats, data) {
  const canvas = createDashCanvas('imis-dash-learner');
  canvas.appendChild(contextBar('learner', stats));
  canvas.appendChild(kpiStrip([
    kpiCard('Attendance %', stats.attendanceRate, '%', 'attendance'),
    kpiCard('Days Present', stats.daysPresent, '', 'calendar'),
    kpiCard('Mean Score', stats.meanScore, '', 'academic'),
    kpiCard('Assignments Due', stats.assignmentsDue, '', 'assignment'),
    kpiCard('Assessments Pending', stats.assessmentsPending, '', 'assessment'),
    kpiCard('CBC Competencies Met', stats.cbcCompetencies, '', 'cbc'),
    kpiCard('Achievements', stats.achievements, '', 'achievement'),
    kpiCard('Upcoming Events', stats.upcomingEvents, '', 'event'),
  ]));
  canvas.appendChild(timetableTodayWidget(data.timetable));
  canvas.appendChild(chartRowQuad(
    chartCard('Academic Performance', 'line', 'lrnr-mean-score'),
    chartCard('Learning Area Results', 'bar', 'lrnr-la-performance'),
    chartCard('Term Comparison', 'bar', 'lrnr-term-comparison'),
    chartCard('Attendance Trend', 'line', 'lrnr-att-trend')
  ));
  canvas.appendChild(chartRowQuad(
    chartCard('CBC Coverage', 'donut', 'lrnr-cbc-coverage'),
    chartCard('Competency Radar', 'radar', 'lrnr-competency-radar'),
    chartCard('Assignment Status', 'donut', 'lrnr-assignment-status'),
    chartCard('Assessment Calendar', 'calendar', 'lrnr-assessment-calendar')
  ));
  canvas.appendChild(achievementBadgeGrid(data.achievements));
  canvas.appendChild(disciplineStatusCard(data.disciplineStatus));
  canvas.appendChild(learningResourcesPanel(data.resources));
  canvas.appendChild(announcementsPanel(data.announcements));
  panel.appendChild(canvas);
}
```

---

## SECTION 13 — DASHBOARD 11: SUPPORT STAFF DASHBOARD (NEW)

**Theme:** Steel `#37474f` + Blue Grey `#78909c`
**Scope:** `support-staff`
**Builder:** `buildSupportStaffLayout` ← **NEW FUNCTION — CREATE**
**Users:** Cleaners · Cooks · Watchmen · Groundsmen · Administrative Assistants
**Target Widget Count:** 20+

### 13.1 Ownership Rules

**MUST contain:**
Attendance · Work Schedules · Assigned Duties · Maintenance Tasks · Facility Requests · Inventory Requests · Notifications · Work Performance Indicators

### 13.2 Layout Flow

```
[CONTEXT BAR — Staff name, Role, Department, Date]
↓
[KPI STRIP — 6 cards]
↓
[TODAY'S SCHEDULE — timeline widget]
↓
[ASSIGNED DUTIES — task list panel]
↓
[WORK PERFORMANCE — chartRowDuo]
↓
[MAINTENANCE TASKS — task board]
↓
[FACILITY REQUESTS — request queue]
↓
[INVENTORY REQUESTS — request queue]
↓
[NOTIFICATIONS]
```

### 13.3 KPI Strip (6 cards)

Attendance % This Month · Tasks Completed Today · Tasks Pending · Maintenance Requests Open · Inventory Requests Pending · Performance Score

### 13.4 Chart IDs (namespaced `sup-*`)

`sup-attendance-summary` · `sup-att-trend` · `sup-duties-today` · `sup-performance-score` · `sup-performance-trend` · `sup-maintenance-tasks` · `sup-facility-requests` · `sup-inventory-requests` · `sup-schedule-today` · `sup-notifications`

### 13.5 buildSupportStaffLayout() — Implementation Skeleton

```javascript
function buildSupportStaffLayout(panel, stats, data) {
  const canvas = createDashCanvas('imis-dash-support');
  canvas.appendChild(contextBar('support-staff', stats));
  canvas.appendChild(kpiStrip([
    kpiCard('Attendance %', stats.attendanceRate, '%', 'attendance'),
    kpiCard('Tasks Completed', stats.tasksCompleted, '', 'task'),
    kpiCard('Tasks Pending', stats.tasksPending, '', 'pending'),
    kpiCard('Maintenance Open', stats.maintenanceOpen, '', 'maintenance'),
    kpiCard('Inventory Pending', stats.inventoryPending, '', 'inventory'),
    kpiCard('Performance Score', stats.performanceScore, '/100', 'score'),
  ]));
  canvas.appendChild(scheduleTodayWidget(data.schedule));
  canvas.appendChild(dutiesTaskList(data.duties));
  canvas.appendChild(chartRowDuo(
    chartCard('Performance Trend', 'line', 'sup-performance-trend'),
    chartCard('Attendance Trend', 'line', 'sup-att-trend')
  ));
  canvas.appendChild(maintenanceTaskBoard(data.maintenanceTasks));
  canvas.appendChild(requestQueue('Facility Requests', data.facilityRequests, 'sup-facility-requests'));
  canvas.appendChild(requestQueue('Inventory Requests', data.inventoryRequests, 'sup-inventory-requests'));
  canvas.appendChild(notificationsPanel(data.notifications));
  panel.appendChild(canvas);
}
```

---

## SECTION 14 — DASHBOARD 12: SERVICE PROVIDER DASHBOARD (NEW)

**Theme:** Dark Teal `#1b3a4b` + Cyan `#00acc1`
**Scope:** `service-provider`
**Builder:** `buildServiceProviderLayout` ← **NEW FUNCTION — CREATE**
**Users:** Vendors · Contractors · Service Companies
**Target Widget Count:** 25+

### 14.1 Ownership Rules

**MUST contain:**
Active Contracts · Service Requests · Purchase Orders · Deliveries · Invoices · Payment Status · Contract Performance · Service Performance Ratings · Compliance Monitoring

### 14.2 Layout Flow

```
[CONTEXT BAR — Provider name, Category, Contract Status]
↓
[KPI STRIP — 8 cards]
↓
[ACTIVE CONTRACTS — chartRowQuad]
↓
[SERVICE REQUESTS — request board]
↓
[PURCHASE ORDERS — chartRowQuad]
↓
[DELIVERIES — chartRowDuo]
↓
[INVOICES & PAYMENT STATUS — chartRowQuad]
↓
[CONTRACT PERFORMANCE — chartRowDuo]
↓
[SERVICE PERFORMANCE RATINGS — rating panel]
↓
[COMPLIANCE MONITORING — status board]
↓
[NOTIFICATIONS]
```

### 14.3 KPI Strip (8 cards)

Active Contracts · Contracts Expiring Soon · Service Requests Open · Purchase Orders Pending · Deliveries Pending · Invoices Outstanding · Average Rating · Compliance Score %

### 14.4 Chart IDs (namespaced `svc-*`)

`svc-active-contracts` · `svc-contract-timeline` · `svc-service-requests` · `svc-request-trend` · `svc-purchase-orders` · `svc-po-status-donut` · `svc-deliveries` · `svc-delivery-trend` · `svc-invoices-table` · `svc-payment-status` · `svc-payment-trend` · `svc-contract-performance` · `svc-service-ratings` · `svc-compliance-score` · `svc-compliance-trend`

### 14.5 buildServiceProviderLayout() — Implementation Skeleton

```javascript
function buildServiceProviderLayout(panel, stats, data) {
  const canvas = createDashCanvas('imis-dash-service');
  canvas.appendChild(contextBar('service-provider', stats));
  canvas.appendChild(kpiStrip([
    kpiCard('Active Contracts', stats.activeContracts, '', 'contract'),
    kpiCard('Expiring Soon', stats.expiringContracts, '', 'warning'),
    kpiCard('Service Requests', stats.serviceRequests, '', 'request'),
    kpiCard('POs Pending', stats.posPending, '', 'order'),
    kpiCard('Deliveries Pending', stats.deliveriesPending, '', 'delivery'),
    kpiCard('Invoices Outstanding', stats.invoicesOutstanding, '', 'invoice'),
    kpiCard('Avg Rating', stats.avgRating, '/5', 'rating'),
    kpiCard('Compliance Score', stats.complianceScore, '%', 'compliance'),
  ]));
  canvas.appendChild(chartRowQuad(
    chartCard('Active Contracts', 'bar', 'svc-active-contracts'),
    chartCard('Contract Timeline', 'gantt', 'svc-contract-timeline'),
    chartCard('Service Requests', 'bar', 'svc-service-requests'),
    chartCard('Request Trend', 'line', 'svc-request-trend')
  ));
  canvas.appendChild(chartRowQuad(
    chartCard('Purchase Orders', 'bar', 'svc-purchase-orders'),
    chartCard('PO Status', 'donut', 'svc-po-status-donut'),
    chartCard('Invoices', 'table', 'svc-invoices-table'),
    chartCard('Payment Status', 'bar', 'svc-payment-status')
  ));
  canvas.appendChild(chartRowDuo(
    chartCard('Contract Performance', 'line', 'svc-contract-performance'),
    chartCard('Service Ratings', 'bar', 'svc-service-ratings')
  ));
  canvas.appendChild(complianceStatusBoard(data.compliance));
  canvas.appendChild(notificationsPanel(data.notifications));
  panel.appendChild(canvas);
}
```

---

## SECTION 15 — BUILDERS DISPATCH MAP UPDATE

In `public/dashboard.js`, locate the `BUILDERS` object (or equivalent scope dispatch) and add the three new entries:

```javascript
// ADD these three entries to BUILDERS / SCOPE_LAYOUT
'learner':          buildLearnerLayout,
'support-staff':    buildSupportStaffLayout,
'service-provider': buildServiceProviderLayout,
```

---

## SECTION 16 — SIDEBAR SUBMODULES UPDATE

In `public/dashboard.js`, locate `SIDEBAR_SUBMODULES` and **append** (never delete existing entries):

```javascript
// APPEND to SIDEBAR_SUBMODULES
{ id: 'dashboard-learner',          label: 'Learner Dashboard',          parent: 'dashboard', scope: 'learner' },
{ id: 'dashboard-support-staff',    label: 'Support Staff Dashboard',    parent: 'dashboard', scope: 'support-staff' },
{ id: 'dashboard-service-provider', label: 'Service Provider Dashboard', parent: 'dashboard', scope: 'service-provider' },
```

---

## SECTION 17 — THEMES UPDATE

In `public/js/imis-dashboard-themes.js`, add three new theme entries following the existing pattern:

```javascript
'learner': {
  primary:    '#005b8e',
  accent:     '#00bcd4',
  sectionBg:  '#e3f4fb',
  cardBorder: '#00bcd4',
  text:       '#002d47',
  label:      'Learner Dashboard',
},
'support-staff': {
  primary:    '#37474f',
  accent:     '#78909c',
  sectionBg:  '#eceff1',
  cardBorder: '#78909c',
  text:       '#1c2b31',
  label:      'Support Staff Dashboard',
},
'service-provider': {
  primary:    '#1b3a4b',
  accent:     '#00acc1',
  sectionBg:  '#e0f7fa',
  cardBorder: '#00acc1',
  text:       '#0d2030',
  label:      'Service Provider Dashboard',
},
```

---

## SECTION 18 — DEMO DATA UPDATE

In `public/js/imis-dashboard-demo-data.js`, add demo data scaffolds for the three new scopes. Follow the existing `DEMO_STATS` / `DEMO_DATA` pattern:

```javascript
// LEARNER demo
DEMO_STATS.learner = {
  attendanceRate: 94, daysPresent: 47, meanScore: 72,
  assignmentsDue: 3, assessmentsPending: 1,
  cbcCompetencies: 18, achievements: 5, upcomingEvents: 2,
};
DEMO_DATA.learner = {
  timetable: [ /* sample periods */ ],
  achievements: [ /* sample badges */ ],
  disciplineStatus: 'No open cases',
  resources: [ /* sample links */ ],
  announcements: [ /* sample items */ ],
};

// SUPPORT STAFF demo
DEMO_STATS['support-staff'] = {
  attendanceRate: 97, tasksCompleted: 8, tasksPending: 3,
  maintenanceOpen: 2, inventoryPending: 1, performanceScore: 85,
};
DEMO_DATA['support-staff'] = {
  schedule: [ /* sample shifts */ ],
  duties:   [ /* sample tasks */ ],
  maintenanceTasks: [],
  facilityRequests: [],
  inventoryRequests: [],
  notifications: [],
};

// SERVICE PROVIDER demo
DEMO_STATS['service-provider'] = {
  activeContracts: 3, expiringContracts: 1, serviceRequests: 5,
  posPending: 2, deliveriesPending: 1, invoicesOutstanding: 4,
  avgRating: 4.2, complianceScore: 91,
};
DEMO_DATA['service-provider'] = {
  contracts: [],
  serviceRequests: [],
  purchaseOrders: [],
  deliveries: [],
  invoices: [],
  compliance: {},
  notifications: [],
};
```

---

## SECTION 19 — BACKEND API ENDPOINTS

In `routes/dashboard-intelligence.js`, add three new scope handlers following the existing pattern. Each endpoint must:

1. Accept `?scope=learner|support-staff|service-provider`
2. Accept `institution_id` for multi-tenant isolation
3. Return `{ stats: {...}, data: {...} }` matching the demo data shape above
4. Return demo data if `useDashboardDemoFill` is true or data is sparse

```javascript
// ADD handlers in the scope switch/router:
case 'learner':
  return buildLearnerStats(req, res, institutionId, userId);
case 'support-staff':
  return buildSupportStaffStats(req, res, institutionId, userId);
case 'service-provider':
  return buildServiceProviderStats(req, res, institutionId, userId);
```

---

## SECTION 20 — CSS ADDITIONS

In `public/css/imis-dashboard-intel-rev270.css`, append these sections at the end. **Do not modify existing rules.**

### 20.1 New Dashboard Theme Classes

```css
/* === LEARNER DASHBOARD === */
.imis-dash-learner .dash-intel-hub-section { background: #005b8e; color: #fff; }
.imis-dash-learner .dash-intel-chart-card  { border-left: 3px solid #00bcd4; }

/* === SUPPORT STAFF DASHBOARD === */
.imis-dash-support .dash-intel-hub-section { background: #37474f; color: #fff; }
.imis-dash-support .dash-intel-chart-card  { border-left: 3px solid #78909c; }

/* === SERVICE PROVIDER DASHBOARD === */
.imis-dash-service .dash-intel-hub-section { background: #1b3a4b; color: #fff; }
.imis-dash-service .dash-intel-chart-card  { border-left: 3px solid #00acc1; }
```

### 20.2 Live Lesson Board CSS

```css
/* Institution Dashboard — Live Lesson Attendance Board */
.imis-live-lesson-board {
  width: 100%;
  overflow-x: auto;
  margin: 4px 0 8px;
}
.imis-live-lesson-board table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.78rem;
  line-height: 1.1;
}
.imis-live-lesson-board th {
  background: #0d3b8c;
  color: #fff;
  padding: 6px 8px;
  text-align: left;
  font-weight: 600;
  white-space: nowrap;
}
.imis-live-lesson-board td {
  padding: 5px 8px;
  border-bottom: 1px solid #e0e0e0;
  white-space: nowrap;
}
.imis-lesson-status--on-time { background: #d4edda; color: #155724; font-weight: 600; }
.imis-lesson-status--late    { background: #fff3cd; color: #856404; font-weight: 600; }
.imis-lesson-status--missed  { background: #f8d7da; color: #721c24; font-weight: 600; }

@keyframes imis-missed-pulse {
  0%   { background: #f8d7da; }
  50%  { background: #f5b7bb; }
  100% { background: #f8d7da; }
}
.imis-lesson-status--missed { animation: imis-missed-pulse 2s infinite; }
```

### 20.3 Achievement Badge Grid CSS

```css
.imis-achievement-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 8px;
  padding: 8px;
}
.imis-achievement-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: #fff;
  border: 1px solid #00bcd4;
  border-radius: 6px;
  padding: 8px 6px;
  font-size: 0.72rem;
  text-align: center;
  line-height: 1.1;
}
.imis-achievement-badge .badge-icon { font-size: 1.6rem; margin-bottom: 4px; }
.imis-achievement-badge .badge-date { color: #999; font-size: 0.65rem; }
```

---

## SECTION 21 — DRILL-DOWN NAVIGATION STRUCTURE

Every KPI card and chart across all 12 dashboards must implement click-through drill-down. Use the existing `openModule(id, options)` pattern.

| Dashboard | Click Target | Drill Destination |
|-----------|-------------|-------------------|
| Enterprise | Institution KPI | `institution` scope, filtered by institution |
| Enterprise | County Map | County drill slice |
| Enterprise | Security Alerts | `enterprise-security` module |
| MoE | School Performance | Institution ranking detail |
| TSC | Teacher KPI | `management-staff-service` module |
| Institution | Lesson Board row | Teacher profile |
| Institution | Attendance % | `learner-daily-register` |
| Institution | Fee Collection % | `finance-fee-status` |
| Finance | Defaulters | Defaulters report module |
| HR | Vacancy card | Recruitment module |
| Teacher | Attendance Register | Class attendance detail |
| Teacher | Live Lesson | Clock In/Out panel |
| Parent | Child attendance | Attendance report |
| Parent | Fee Balance | Fee statement |
| BoM | Budget card | Finance dashboard |
| Learner | Assignment | Assignment detail |
| Support Staff | Task | Task detail |
| Service Provider | Invoice | Invoice detail |

---

## SECTION 22 — RESPONSIVE LAYOUTS

Apply these breakpoints consistently across all 12 dashboards. CSS already handles this via `.dash-intel-grid-row--{n}` but ensure new widgets inherit:

| Breakpoint | `--4` columns | `--3` columns | `--2` columns |
|------------|--------------|--------------|--------------|
| ≥ 1400px (desktop) | 4 | 3 | 2 |
| 1024–1399px (laptop) | 4 | 3 | 2 |
| 768–1023px (tablet) | 2 | 2 | 1 |
| < 768px (mobile) | 1 | 1 | 1 |

New layout builders must use `chartRowQuad`, `chartRowTrio`, `chartRowDuo`, `chartRowSingle` — never hardcoded column CSS.

---

## SECTION 23 — MOBILE LAYOUTS (all 12 dashboards)

On mobile (`< 768px`):
- KPI strip: 2 cards per row (CSS grid auto-fill 50%)
- Charts: full-width single column
- Tables: horizontal scroll with sticky first column
- Live Lesson Board: show Grade · Teacher · Status only (hide other columns)
- Right floating panel: hidden by default, toggle via FAB button

---

## SECTION 24 — QUICK ACTIONS MATRIX

Each dashboard exposes a Quick Actions panel. Actions are role-gated:

| Dashboard | Quick Actions |
|-----------|--------------|
| Enterprise | Generate national report · Export county data · Broadcast alert · System settings · Manage institutions |
| MoE | Policy report · CBC compliance report · County performance · Resource allocation review |
| TSC | Teacher deployment report · Attendance compliance · Transfer processing |
| Institution | Register learner · Register staff · Take attendance · Enter marks · Create exam · Generate report · Send SMS · Issue receipt · Create timetable |
| Finance | Issue receipt · Record payment · Generate fee statement · Budget report · Export ledger |
| HR | Add employee · Process leave · Generate payroll report · Post vacancy |
| Teacher | Start lesson · Take attendance · Enter marks · Create assignment · Submit report |
| Parent | View fee statement · Pay fees · Send message to school · View timetable |
| BoM | View compliance report · Approve budget · View development projects |
| Learner | View timetable · Submit assignment · View results · Access resources |
| Support Staff | Log duty · Submit maintenance request · Request inventory |
| Service Provider | Submit invoice · Upload delivery · Update service request |

---

## SECTION 25 — AI INSIGHTS SLOTS (ALL 12 DASHBOARDS)

Every dashboard must include an AI Insights panel. Hook into `enterprise-ai` sub-modules. For dashboards without deep AI data yet, render a placeholder card with CTA.

| Dashboard | AI Insight Types |
|-----------|-----------------|
| Enterprise | Growth prediction · Revenue forecast · Enrollment forecast · Security threats · Risk alerts |
| MoE | Dropout risk · Gender parity gaps · CBC rollout pace · Infrastructure gaps |
| TSC | Teacher shortage forecast · Retirement wave · CPD compliance risk |
| Institution | Learners at risk · Fee defaulter prediction · Dropout prediction · Performance prediction |
| Finance | Revenue shortfall risk · Collection efficiency forecast · Budget overrun prediction |
| HR | Turnover risk · Vacancy forecast · Retirement projection |
| Teacher | Learner at-risk alert · Assignment non-submission prediction |
| Parent | Child performance trend insight · Fee reminder intelligence |
| BoM | Strategic goal at-risk · Budget health prediction |
| Learner | Performance improvement suggestions · Study resource recommendations |
| Support Staff | Workload balance recommendation |
| Service Provider | Contract renewal alert · Performance risk flag |

---

## SECTION 26 — REPORTS SHORTCUTS (ALL 12 DASHBOARDS)

Each dashboard includes a Reports Shortcuts panel — compact chips linking directly to relevant reports:

| Dashboard | Report Shortcuts |
|-----------|-----------------|
| Enterprise | National Summary · County Report · Institution Rankings · System Usage |
| MoE | Enrollment Report · CBC Compliance · Performance Rankings · Gender Parity |
| TSC | Teacher Attendance · Deployment Report · Lesson Compliance · Appraisal Status |
| Institution | Enrollment Report · Attendance Report · Exam Results · Fee Collection · Staff Report |
| Finance | Fee Collection Report · Outstanding Balances · Budget Report · Expenditure Report |
| HR | Staff Report · Leave Report · Payroll Report · Recruitment Report |
| Teacher | Class Attendance · Marks Sheet · CBC Report · Assignment Report |
| Parent | Attendance Report · Academic Report · Fee Statement · CBC Report |
| BoM | Governance Report · Financial Report · Compliance Report |
| Learner | Academic Report · Attendance Report · CBC Report |
| Support Staff | Performance Report · Duty Log |
| Service Provider | Contract Report · Invoice Statement · Performance Report |

---

## SECTION 27 — NOTIFICATIONS & ALERTS (ALL 12 DASHBOARDS)

Every dashboard's notifications panel must implement:

- **Unread count badge** on the notification icon
- **Alert severity levels:** Info (blue) · Warning (amber) · Critical (red)
- **Auto-dismiss** for Info after 10 seconds
- **Persistent** for Warning and Critical until acknowledged
- **Role-filtered:** Each role sees only relevant notifications

| Dashboard | Notification Types |
|-----------|--------------------|
| Enterprise | System alerts · Security events · New institution registrations |
| Institution | Absent learners · Missed lessons · Fee alerts · Discipline cases |
| Teacher | Lesson reminders · Assignment due · Marks submission deadline |
| Parent | Absence alert · Fee reminder · Exam results available · Discipline report |
| Learner | Assignment due · Exam reminder · Result released · Announcement |
| Support Staff | Duty assignment · Maintenance task · Supervisor message |
| Service Provider | PO issued · Delivery scheduled · Invoice payment · Contract renewal |

---

## SECTION 28 — IMPLEMENTATION SEQUENCE

Implement in this order. Do not proceed to next step until current step is code-reviewed and tested.

```
STEP 1 — Theme tokens
  → Update imis-dashboard-themes.js (add 3 themes)
  → Update imis-dashboard-intel-rev270.css (add theme classes + Live Lesson Board CSS + achievement CSS)

STEP 2 — Demo data
  → Update imis-dashboard-demo-data.js (add 3 new scope demo objects)

STEP 3 — Builder functions
  → Add buildLearnerLayout() to imis-dashboard-intelligence.js
  → Add buildSupportStaffLayout() to imis-dashboard-intelligence.js
  → Add buildServiceProviderLayout() to imis-dashboard-intelligence.js

STEP 4 — Dispatch registration
  → Add 3 entries to BUILDERS in dashboard.js
  → Add 3 entries to SIDEBAR_SUBMODULES in dashboard.js

STEP 5 — Hub sections
  → Add Learner hub, Support Staff hub, Service Provider hub to imis-phase4-hubs.js

STEP 6 — Backend API
  → Add 3 scope handlers in routes/dashboard-intelligence.js

STEP 7 — Institution Dashboard enhancements
  → Add Live Lesson Attendance Board (Zone B) to buildInstitutionLayout
  → Add Health Intelligence Center (Zone K) to buildInstitutionLayout
  → Add Resource Utilization Center (Zone N) to buildInstitutionLayout
  → Add Predictive Analytics Center (Zone P) to buildInstitutionLayout

STEP 8 — Enterprise Dashboard enhancements
  → Verify 100+ widget target
  → Add missing zones from Section 3 above to buildEnterpriseLayout

STEP 9 — Test all 12 scopes in demo mode
  → Verify theme classes apply correctly per scope
  → Verify all chart IDs unique and non-colliding
  → Verify drill-down navigation on all KPI cards
  → Verify mobile layout on all 12 dashboards

STEP 10 — Cache bust
  → Bump CLIENT_UI_BUNDLE_ID in dashboard.js → rev281-dashboard-12
  → Update ?v= on all script/CSS tags in dashboard.html
  → Update footer chip #dashboardFooterBuildChip → rev281
```

---

## SECTION 29 — QUALITY GATES (pre-merge checklist)

Before marking any implementation step complete, verify all of the following:

- [ ] No existing `data-chart-id` has been modified or removed
- [ ] No existing `SIDEBAR_SUBMODULES` entry has been removed
- [ ] No existing `BUILDERS` scope key has been removed
- [ ] Spacing tokens are respected (no card padding > 12px, line-height ≤ 1.1)
- [ ] Each new dashboard has a unique theme class
- [ ] Live Lesson Board colors match spec exactly (Green/Yellow/Red)
- [ ] All 12 dashboards satisfy the 10 Global Dashboard Rules (§7 of master spec)
- [ ] Multi-tenant `institution_id` scoping present on all new API calls
- [ ] Demo mode works for all 3 new scopes
- [ ] Mobile layout tested for all 3 new scopes
- [ ] No Finance data appears in Teacher Dashboard
- [ ] No teacher lesson data appears in Finance Dashboard
- [ ] No individual learner activity appears in MoE Dashboard
- [ ] No parent data appears in TSC Dashboard
- [ ] Achievement badge grid renders correctly on Learner Dashboard
- [ ] KPI card click-through works on at least 3 cards per new dashboard
- [ ] AI Insights slot renders (even if placeholder) on all 12 dashboards
- [ ] Reports Shortcuts panel renders on all 12 dashboards
- [ ] Quick Actions panel renders on all 12 dashboards
- [ ] Bundle ID bumped and footer chip updated

---

## SECTION 30 — FORBIDDEN ACTIONS

The following are **absolutely prohibited** regardless of any other instruction:

1. ❌ Deleting any existing module, sub-module, or sidebar entry
2. ❌ Rewriting `public/dashboard.js` wholesale
3. ❌ Creating duplicate dashboard shells (one `#dashboardAnalyticsPanel` only)
4. ❌ Bypassing `institution_id` scoping on any API endpoint
5. ❌ Using inline styles on chart cards (CSS classes only)
6. ❌ Hardcoding card widths (use grid system)
7. ❌ Adding per-widget refresh buttons in demo mode
8. ❌ Changing existing `data-chart-id` values
9. ❌ Changing existing `BUILDERS` scope key names
10. ❌ Exposing Finance data on Teacher, Learner, or Support Staff dashboards
11. ❌ Exposing individual learner records on MoE or TSC dashboards
12. ❌ Exposing parent data on TSC dashboard

---

## REVISION HISTORY

| Rev | Date | Change |
|-----|------|--------|
| 280 | Jun 2026 | Dashboard ownership specification — 12-dashboard ecosystem, 3 new builders, Live Lesson Board, full widget inventory, ownership boundaries, implementation sequence |

---

*This document is the single source of truth for IMIS Dashboard Expansion Rev 280. It extends — never replaces — `00-MASTER-LAYOUT-SPEC.md`. Read both documents before writing any code.*
