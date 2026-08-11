# Dashboard Widget Order (all scopes)

Source: `public/js/imis-dashboard-intelligence.js` — `build*Layout` functions.

---

## Institution dashboard (`buildInstitutionLayout`)

Vertical order, top → bottom:

1. Global refresh bar
2. Demo banner (SSD / sparse data)
3. **Metric hero** — 4 metrics (teacher att, support att, learner att, total learners) + 4 metrics (teachers, fees today, attendance overview bar, weekly attendance chart)
4. **Strength per Learning area** — horizontal chip strip (full LA names)
5. **Row 4:** Live Mean Score | Live Attendance | Mean by Stream | Mean per Grade
6. **Learners by Grade** — horizontal grade chips (PG–G9)
7. **Live Lesson Attendance** — table + summary KPIs
8. **Lesson trio row 3:** Lesson Attendance Heatmap | Teacher Compliance Ranking | Learning Area Compliance
9. **Row 2:** Performance Trend (matrix) | Attendance Trend by Grade
10. **Row 4:** Lesson Attendance | Class Attendance | Lesson Coverage | Coverage Trend
11. **Full width:** Attendance Heatmap (live)
12. **Row 2:** Lesson Coverage by Teacher | Compliance Score
13. **Misconduct** — full width
14. **Row 4:** Tender Pipeline | Active Tenders | Tender Applications | Past Tenders
15. **Row 4:** Enrollment Trend | Governance | Financial Overview | Risk Heatmap
16. **Finance hub** — 4 charts (capitation, fees, term, expense)
17. **Human Resources hub** — 4 charts
18. **TSC Teachers hub** — 4 charts
19. **Learner Performance hub** — 4 charts

---

## Enterprise dashboard (`buildEnterpriseLayout`)

Same as Institution through step 15, then:

16. **Row 2:** County heatmap | Enrollment Trend
17. **Row 4:** Population by Level | Institutions by County | Capitation Breakdown | Service Providers
18. Learning area catalog micro-panel

Plus: institution picker bar after demo banner.

---

## MoE dashboard (`buildMoeLayout`)

1. Context bar + institution picker + module filter + inline activity rail
2. KPI strip (14 KPIs)
3. Gauge row (3): National Attendance | Completion Rate | Capitation Utilization
4. Grade bar (if enabled)
5. **Row 4:** Learners per Grade | Gender | Enrollment Trend | Admission Trend
6. **Row 4:** Completion | Transition | Infrastructure Growth | Welfare
7. **Row 4:** Infrastructure Status | Population Distribution | Performance | Capitation by County
8. **Row 4:** Capitation by Institution | Discipline by Grade | Capitation by Term | Capitation by Year
9. **Row 4:** Live Admission | Live Enrollment | Live Capitation | Live Attendance

---

## TSC dashboard (`buildTscLayout`)

1. Context + picker + filter + rail
2. KPI strip (12 compact KPIs)
3. Gauge row (3)
4. **Row 4:** Teachers by LA | Qualification | Gender | County
5. **Row 4:** Daily / Weekly / Monthly attendance | Status doughnut
6. Attendance coverage block (4 + heatmap)
7. **Row 4:** Lessons Planned vs Taught | Coverage Trend | Plan Status | CPD
8. **Row 4:** Workload | Leave | Absenteeism | Retirements
9. LA catalog + county catalog micro-panels

---

## Teacher dashboard (`buildTeacherLayout`)

1. Context + filter + rail
2. KPI strip (12)
3. Gauge row (3): Mean | Assignment completion | Submission rate
4. Live lesson panel (institution scope only)
5. Four rows of 4 charts (mean, LA, grade, assessments, growth, discipline, etc.)
6. Attendance coverage block
7. Misconduct full width
8. **Row 4:** Live mean | Live att | Mean by stream | Mean per grade

---

## Parent dashboard (`buildParentLayout`)

1. Context + filter + learner selector + parent feeds
2. KPI strip (8)
3. Charts stack: assignment trend, status doughnut, mean, LA, term, year, competency, attendance, discipline, capitation

---

## Finance dashboard (`buildFinanceLayout`)

1. Context + filter + rail
2. KPI strip (8)
3. Gauge row (3)
4. **Row 4:** Capitation | Fees trend | Term | Expense
5. Extended: capitation by county/inst, receipts, ledger

---

## HR dashboard (`buildHrLayout`)

1. Context + filter + rail
2. KPI strip (9)
3. Gauge row (3)
4. **Row 4:** Staff attendance | Qualification | Gender | Workload
5. Attendance coverage + lesson planned + CPD + LA/county catalogs

---

## BOM dashboard (`buildBomLayout`)

1. Context + filter + rail
2. KPI strip
3. Gauges
4. Governance + enrollment + finance + risk charts
5. Workflow panel mount

---

## Principal dashboard (`buildPrincipalLayout`)

Institution-style subset: KPIs, grade performance, teachers, risk, heatmap, misconduct, workflow panel.

---

## Layout primitives

```javascript
chartRowQuad(...)   // 4 columns
chartRowDuo(...)    // 2 columns
chartRowTrio(...)   // 3 columns
chartRowSingle(...) // 1 column
metricHeroBand()    // 2×4 metric/chart rows
compactHubSection(label, chartRowQuad(...))
```

CSS: `.dash-intel-grid-row--{1|2|3|4}` with `gap: 0` (rev279).
