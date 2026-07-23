# IMIS ENTERPRISE PLATFORM
# MASTER DASHBOARD, LAYOUT & USER EXPERIENCE SPECIFICATION

**VERSION:** ENTERPRISE SCALE · **DOCUMENT:** `IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md`  
**STATUS:** Canonical architecture — all future modules inherit from this  
**LAST UPDATED:** June 2026  
**CURRENT CODEBASE INVENTORY:** See `MODULE-REGISTRY.md` (do not delete entries)

---

## 0. UPGRADE GOVERNANCE (READ FIRST)

### 0.1 Step-by-step upgrade rule

The system is being upgraded **incrementally**. Each phase **adds** capability; it does **not** remove working features.

| Rule | Requirement |
|------|-------------|
| **Preserve capability** | Every existing **module**, **sub-module**, and **API route** must remain reachable after layout changes. IDs and deep links should stay stable where possible. |
| **Amend to comply** | Modules, sub-modules, sections, and UI may be **restructured or amended** so the system fully responds to the master layout (responsive shell, accordion nav, header context, right panel). |
| **Additive shell** | Phase 1 wraps existing workspaces; business logic migrates incrementally in Phase 2+. |
| **Inheritance** | Every module built after this document (Security, Registration, Academic, Finance, HR, etc.) **must inherit** layout tokens, card standards, chart standards, table standards, and workflow standards defined here. |
| **Registry sync** | When a new sub-module is added, append it to `MODULE-REGISTRY.md` and `SIDEBAR_SUBMODULES` in `public/dashboard.js` — never delete sibling entries. |
| **Role gates** | Existing deny-by-default permissions and multi-tenant scoping remain authoritative. Layout changes must not bypass institution isolation. |

### 0.2 Implementation phases (stop generating modules until Phase 1 is agreed)

| Phase | Scope | Deliverable |
|-------|--------|-------------|
| **Phase 1** | Master layout shell | Global header, collapsible sidebar, main content grid, right floating panel scaffold, design tokens (spacing, typography, cards, charts) |
| **Phase 2** | Dashboard unification | Enterprise, Institution, MoE, TSC dashboards conform to layout flows below |
| **Phase 3+** | Per-module inheritance | Each business module adopts KPI + charts + tables + forms + workflows from this spec |

**Do not proceed to Module 2 business logic until Phase 1 layout scaffold is reviewed.**

### 0.3 National Scale — dashboard philosophy (canonical)

The system shall **not** create a separate dashboard for every module. Only **nine primary dashboards** exist:

1. Enterprise · 2. Ministry · 3. TSC · 4. Institution · 5. Finance · 6. HR · 7. Teacher · 8. Parent · 9. BOM

All other entities (Admissions, Learners, Attendance, Academic, Examinations, CBC, Library, Health, Transport, Discipline, Communication, Assets, AI, Reports, Archives, etc.) feed **widgets, KPI cards, charts, activity feeds, and quick actions** into the relevant primary dashboard — never duplicate dashboard shells.

**Remediation:** refactor and normalize existing screens; merge duplicate dashboards/widgets; align colors, fonts, spacing, navigation, and permissions. Do not delete modules.

| Primary dashboard | Theme |
|-------------------|--------|
| Enterprise | Dark Navy + Gold |
| Ministry | Green + White |
| TSC | Purple + White |
| Institution | Royal Blue |
| Finance | Dark Green |
| HR | Indigo |
| Teacher | Emerald Green |
| Parent | Orange |
| BOM | Maroon + Gold |

**Navigation:** Enterprise sidebar is always **Dark Navy + Gold** (high-contrast module labels). Desktop expands all module groups; mobile uses accordion.

**Compliance report:** `SYSTEM-COMPLIANCE-REPORT.md`

---

## 1. SYSTEM OVERVIEW

Build a modern enterprise-grade, AI-powered, cloud-native, multi-tenant Integrated Management Information System (IMIS) capable of supporting:

- 100,000+ Institutions  
- 1,000,000+ Users  
- 10,000,000+ Learners  
- Millions of Parents  
- Millions of Staff Records  
- Billions of Transactions  
- National and International Deployments  

The architecture must be **scalable without redesign**.

### 1.1 Current deployment anchors (THE-IMIS)

| Item | Value |
|------|--------|
| Primary app | `public/dashboard.html` + `public/dashboard.js` |
| Layout CSS | `public/enterprise-shell.css` |
| Dashboard analytics | `public/dashboard-photo-layout.js` |
| Module registry | `MODULE-REGISTRY.md` |
| Sidebar source of truth | `ENTERPRISE_PARENT_MODULES` + `SIDEBAR_SUBMODULES` in `dashboard.js` |

---

## 2. DESIGN PHILOSOPHY

The system shall:

- Maximize screen utilization  
- Minimize wasted space  
- Be information-rich  
- Use compact layouts  
- Support desktop, laptop, tablet, and mobile  
- Maintain a consistent design language throughout  
- Use enterprise-grade dashboards  
- Use real-time analytics  
- Use AI-driven insights  

### 2.1 Spacing tokens (mandatory)

| Token | Value |
|-------|--------|
| Paragraph spacing | 0px – 4px |
| Section spacing | 4px – 8px |
| Line height | 1.0 – 1.1 |
| Card padding | 8px – 12px |

**No oversized components.**

### 2.2 Theme modes

| Mode | Use |
|------|-----|
| **Light analytics** | Dashboard cards, charts, KPI strips (`dashboard-analytics-panel--light`) |
| **Enterprise shell** | Sidebar, header, module workspaces |
| **Theme switcher** | User preference in header (Phase 1) — must not break module readability rules in §12 |

---

## 3. GLOBAL APPLICATION LAYOUT

```
┌───────────────────────────────────────────────┐
│ TOP HEADER                                    │
├──────────┬────────────────────────────────────┤
│ LEFT     │ MAIN CONTENT AREA                  │
│ SIDEBAR  │  KPI CARDS                         │
│ NAV      │  LIVE ANALYTICS                    │
│          │  CHARTS                            │
│          │  REPORTS                           │
│          │  TABLES                            │
│          │  AI INSIGHTS                       │
├──────────┴────────────────────────────────────┤
│ RIGHT FLOATING PANEL (collapsible)            │
└───────────────────────────────────────────────┘
```

**CSS layout regions (target IDs / classes):**

| Region | Target hook |
|--------|-------------|
| Top header | `.dashboard-header` / `#dashboardTopArea` |
| Left sidebar | `.sidebar` / `#sidebarNav` |
| Main content | `.main-content` / `#dashboardAnalyticsPanel` + `#formArea` |
| Right panel | `#imisRightPanel` (new — Phase 1) |

---

## 4. TOP HEADER

### 4.1 Left section

- Institution Logo  
- Institution Name  
- Academic Year  
- Current Term  
- Current Week  

### 4.2 Center section — Universal Search

Search across:

- Learners  
- Staff  
- Institutions  
- Parents  
- Assets  
- Exams  
- Finance  
- Reports  
- Messages  
- Documents  

### 4.3 Right section

- Notifications  
- Messages  
- Tasks  
- Calendar  
- AI Assistant  
- User Profile  
- Theme Switcher  
- Settings  
- Logout  

---

## 5. LEFT SIDEBAR

Collapsible navigation. **Only one expanded parent module visible at a time** (accordion behaviour).

### 5.1 Target navigation groups (enterprise vocabulary)

Dashboard · Security · Registration · Admissions · Learners · Staff · Academic · Examinations · Attendance · Finance · HR · Library · Health · Transport · Boarding · Communication · Reports · Analytics · AI Center · Archives · Settings

### 5.2 Preserved IMIS module map (current → target group)

**All rows below must remain in the product.** Names may gain aliases in the sidebar; IDs must not be removed.

| Target group | Current IMIS parent module (`id`) | Notes |
|--------------|-----------------------------------|--------|
| Dashboard | `dashboard-enterprise`, `dashboard-institution`, `dashboard-moe`, `dashboard-tsc` | Scope-specific dashboards |
| Security | `enterprise-security`, `enterprise-control`, `enterprise-ai`, `enterprise-cloud`, `system-recycle-bin` | SSD / control plane |
| Registration | `enterprise-registration` | Institution lifecycle |
| Admissions | `admission` | Includes online processing hub |
| Learners | *(within `admission` + registers)* | Admission register, bio-data |
| Staff | `management-staff-service`, `timetable-hub`, `teacher-professional` | Profiles + timetables + professional docs |
| Academic | `system-cbc-editor`, `learner-daily-register`, `staff-daily-register`, `misconduct-track` | CBC/CBE + attendance + discipline |
| Examinations | `system-cbc-editor` sub-modules | Exam gen, entry, scripts, reports, etc. |
| Attendance | `learner-daily-register`, `staff-daily-register` | Daily registers |
| Finance | `finance-fee-status` | Fee, payroll, procurement |
| HR | `hr-leave` | Leave, recruitment, letters |
| Library | `library-hostel-transport` | Digital library + LHT |
| Transport / Boarding | `library-hostel-transport` | Hostel + bus sub-modules |
| Communication | `communication-announcements` | SMS, requests, results |
| Reports | *(per-module + exam analytics)* | Inherited report standard §11 |
| Analytics | Dashboard panels + `exam-analytics` | Real-time + trends |
| AI Center | `enterprise-ai` + exam AI copilot | Copilot, forecast, recommendations |
| Archives | `system-recycle-bin` | Recycle, historical, backup |
| Settings | `governance-hub`, `system-config` | Policies, templates, config |
| Billing | `enterprise-subscription` | SSD plans |
| Welfare | `welfare-members` | Preserve as-is |
| Governance | `governance-hub` | Laws & policies |

### 5.3 Submodule preservation

Every sub-module listed in `SIDEBAR_SUBMODULES` (e.g. `exam-generation`, `reg-registry-enterprise`, `control-live-monitor`, `misconduct-entry`, …) **remains addressable** via:

- Sidebar tab chips (`data-submodule-nav`)  
- Deep links (`openModule(id, options)`)  
- Access control matrix keys  

New sub-modules are **appended**; existing IDs are stable.

---

## 6. RIGHT FLOATING PANEL

Always available (collapsible on mobile). Phase 1 scaffold; content wired incrementally.

| Slot | Purpose |
|------|---------|
| AI Copilot | Context-aware assistant |
| Internal Chat | Staff messaging |
| Help Desk | Support tickets |
| Notifications | Real-time alerts |
| Tasks | User task queue |
| Approvals Queue | Pending workflow items |
| Calendar | Institution calendar |
| Recent Activities | Audit / feed slice |
| Emergency Alerts | High-priority broadcast |

**Must not replace** existing dashboard live feed or announcement composer — those stay in main analytics panel.

---

## 7. GLOBAL DASHBOARD RULES

Every dashboard (Enterprise, Institution, MoE, TSC, and future module home pages) must contain:

1. KPI Summary Cards  
2. Trend Analytics  
3. Real-Time Analytics  
4. Charts  
5. AI Insights  
6. Recent Activities  
7. Notifications  
8. Reports  
9. Quick Actions  
10. Search & Filters  

Widgets already present in `dashboard-photo-layout.js` map to these rules; gaps are filled additively.

---

## 8. CARD DESIGN STANDARD

Cards are **horizontal** compact tiles.

**Correct:** `Present | Absent | Late | Excused | Sick` (one row)  
**Incorrect:** Stacked vertical list of one metric per row on desktop.

### 8.1 Responsive density

| Viewport | Cards per row |
|----------|----------------|
| Desktop | 8–12 |
| Laptop | 6–8 |
| Tablet | 4–6 |
| Mobile | 2 |

### 8.2 Card interactions

Each card supports: **Click** · **Drill-down** · **Filtering** · **Export**

**Implementation class family:** `.dash-photo-kpi`, `.dashboard-analytics-kpi`, `.dashboard-kpi-tile`

---

## 9. CHARTS STANDARD

Every dashboard includes (where data exists):

| Chart type | Minimum use |
|------------|-------------|
| Line chart | Trends (enrollment, attendance, performance) |
| Bar chart | Grade / subject / staff distribution |
| Pie chart | Composition snapshots |
| Donut chart | Population, staff, learning areas, overall stats |
| Heat map | Attendance by grade × day |
| Trend analysis | Termly / yearly overlays |

### 9.1 Supported periods

Daily · Weekly · Monthly · Termly · Yearly · Custom

### 9.2 Chart engine

- **Library:** Chart.js 4.x (already loaded in `dashboard.html`)  
- **Paint entry:** `paintPhotoDashboardCharts()` in `dashboard-photo-layout.js`  
- **Export:** Phase 2 — PNG/CSV via chart toolbar (additive)

---

## 10. ENTERPRISE DASHBOARD

### 10.1 Users

- Enterprise Owner  
- Enterprise Directors  
- Enterprise ICT Team  
- Super Administrators (SSD)  

**Portal:** `dashboard-enterprise` · **Scope:** `enterprise`

### 10.2 Layout flow (top → bottom)

```
KPI CARDS
↓
LIVE SYSTEM STATUS
↓
INSTITUTION ANALYTICS
↓
LEARNER ANALYTICS
↓
FINANCIAL ANALYTICS
↓
AI INSIGHTS
↓
KENYA MAP ANALYTICS
↓
RECENT ACTIVITIES
↓
REPORTS
↓
QUICK ACTIONS
```

### 10.3 KPI cards (enterprise)

Institutions · Active Institutions · Learners · Parents · Staff · Active Users · Revenue · SMS Balance · Storage · CPU · Database Health · Security Alerts

### 10.4 Live system monitoring

CPU · RAM · Storage · API usage · Active sessions · Queue status · Database health · Backup status  

**Refresh:** every 5 seconds (SSE or polling — Phase 2; hook: `enterprise-control` / `system-ops-center`)

### 10.5 Live graphs

- Institution growth trend  
- Learner growth trend  
- Revenue trend  
- Active users trend  
- System load trend  

### 10.6 Kenya map analytics (Phase 2+)

Interactive map: institutions, learners, teachers, performance, infrastructure **per county**.

### 10.7 AI insights (enterprise)

Predicted growth · Predicted revenue · Predicted enrollment · Risk alerts · Security threats · Recommendations  

**Hook:** `enterprise-ai` sub-modules (preserve all).

---

## 11. INSTITUTION DASHBOARD

### 11.1 Users

- Principal / Head of Institution  
- Deputy Principal / Deputy Head of Institution  
- ICT Manager  

**Portal:** `dashboard-institution` · **Scope:** `institution`

### 11.2 Layout flow

```
Institution Summary
↓
Enrollment Analytics
↓
Attendance Analytics
↓
Academic Analytics
↓
CBC Analytics
↓
Finance Analytics
↓
Staff Analytics
↓
Discipline Analytics
↓
Communication Center
↓
AI Insights
↓
Recent Activities
↓
Quick Actions
```

### 11.3 Summary cards

Learners · Boys · Girls · PWD · Teachers · Support Staff · Classes · Streams · Attendance % · Fee Collection % · Mean Score · Open Cases

### 11.4 Enrollment analytics

Enrollment trend · Gender distribution · Grade distribution · Stream distribution · Admission trend · Transfer trend

### 11.5 Attendance analytics

Present · Absent · Late · Excused · Sick  

Charts: Daily · Weekly · Monthly · Grade · Staff attendance

### 11.6 Academic analytics

Mean score · Top grade · Top stream · Top subject · Weakest subject · Assessment completion  

Charts: Performance trend · Subject · Grade · Stream · Teacher performance

### 11.7 CBC analytics

Learning areas · Strands · Sub-strands · Competencies · Values · PCI  

Charts: Coverage trend · Competency progress · Assessment completion

### 11.8 Finance analytics

Expected fees · Collected · Outstanding · Bursaries · Scholarships · Defaulters  

Charts: Collection trend · Revenue trend · Class analysis

### 11.9 Staff analytics

Teachers · Support staff · On leave · Active staff · Pending appraisals  

Charts: Staff distribution · Attendance trend · Performance trend  

**Current implementation:** `renderPhotoStaffOverviewPanel`, `renderPhotoTeacherAreasPanel` (rev215+)

### 11.10 Discipline analytics

Open cases · Closed cases · Suspensions · Warnings · Counselling referrals  

Charts: Case trends · Cases by grade · Behavior trends  

**Hook:** `misconduct-track` (preserve entry + database sub-modules)

### 11.11 Communication center

Recent SMS · Emails · Announcements · Notifications · Chats  

**Hook:** `communication-announcements`, dashboard announcement composer

### 11.12 AI insights (institution)

Learners at risk · Fee defaulter prediction · Dropout prediction · Performance prediction · Intervention recommendations

### 11.13 Quick actions

Register learner · Register staff · Enter marks · Take attendance · Create exam · Generate report · Send SMS · Issue receipt · Create timetable

---

## 12. MINISTRY (MoE) & TSC DASHBOARDS

| Dashboard | Scope | Inherits |
|-----------|--------|----------|
| Ministry of Education | `moe` | Institution flow minus institution-only widgets; national matrix |
| TSC | `tsc` | Teacher population + learning areas + teacher matrix |

All global dashboard rules (§7) apply. Existing `SCOPE_LAYOUT` in `dashboard-photo-layout.js` is the baseline — extend, do not shrink.

---

## 13. TABLE STANDARD

Every data table shall expose:

Search · Filter · Sort · Group · Export · Print · Refresh · AI Analysis · Pagination · Bulk Actions

**Existing patterns:** `dashboard-table-wrap`, enterprise actions in `public/modules/shared/enterprise-actions.js`

---

## 14. FORM STANDARD

Every **new** multi-step form uses wizard pattern:

1. Basic Information  
2. Contacts  
3. Documents  
4. Verification  
5. Approval  
6. Confirmation  

- **Auto-save:** every 30 seconds  
- **Existing forms:** migrate on touch only; do not block upgrades

---

## 15. WORKFLOW STANDARD

```
Draft → Pending Approval → Approved → Completed → Archived
```

Every action **audit logged** (`audit_logs` table + `auditLog()` dual-write).

---

## 16. REPORTS STANDARD

Report types: Summary · Detailed · Comparative · Trend · Graphical · AI  

Export formats: PDF · Excel · CSV · Word · Print

---

## 17. PERFORMANCE TARGETS

| Operation | Target |
|-----------|--------|
| Login | < 1 second |
| Dashboard | < 3 seconds |
| Search | < 1 second |
| Reports | < 5 seconds |

Large operations use **queues, caching, indexing, background workers** — never block the UI thread.

**Existing:** `dashboardSummaryCache`, silent refresh, `requestIdleCallback` for deferred extras.

---

## 18. FINAL RULE — MODULE INHERITANCE CHECKLIST

Every module developed **after** this specification must automatically include:

- [ ] Dashboard (or module home KPI strip)  
- [ ] KPI Cards  
- [ ] Charts (line, bar, donut per §9)  
- [ ] Analytics  
- [ ] AI Insights (slot — can be placeholder with CTA)  
- [ ] Notifications  
- [ ] Quick Actions  
- [ ] Reports  
- [ ] Audit Trails  
- [ ] Approvals (if workflow applies)  
- [ ] Archives (soft-delete path)  
- [ ] Mobile Views  
- [ ] Role Permissions  
- [ ] API Endpoints  

---

## 19. FILE & BUNDLE CONVENTIONS

| Artifact | Convention |
|----------|------------|
| UI bundle ID | `CLIENT_UI_BUNDLE_ID` in `dashboard.js` |
| Cache bust | Query `?v=` on `dashboard.js`, `dashboard-photo-layout.js`, `imis-extensions.js` |
| Footer chip | `#dashboardFooterBuildChip` — user verifies deploy |
| New layout phase | Bump bundle id; document in deploy paste file |

---

## 20. CURSOR / AGENT INSTRUCTIONS

When implementing any IMIS task:

1. **Read this file first** for layout, spacing, dashboard, and inheritance rules.  
2. **Read `MODULE-REGISTRY.md`** for the authoritative module list.  
3. **Never delete** sidebar entries or sub-modules unless user explicitly requests deprecation.  
4. **Prefer** extending `dashboard-photo-layout.js`, `enterprise-shell.css`, and shared components over one-off module CSS.  
5. **Multi-tenant:** institution `institution_id` scoping is non-negotiable on all analytics APIs.  
6. **Phase gate:** complete global layout shell (§3–§6) before deep module rewrites.

---

## 21. REVISION HISTORY

| Rev | Date | Change |
|-----|------|--------|
| 1.0 | Jun 2026 | Initial master spec; preservation map from live `dashboard.js` |
| 1.1 | Jun 2026 | Phase 1 shell: `imis-phase1-shell.js`, accordion sidebar groups, right panel |
| 1.2 | Jun 2026 | Phase 2: live right panel (`imis-phase2-shell.js`), 5s system monitor, Kenya county grid, chart PNG/CSV export, universal search scope fix, bundle `rev218-phase2` |
| 1.3 | Jun 2026 | Phase 3: `imis-phase3-inheritance.js`, module KPI strips, primary hub dashboards (finance/hr/teacher/parent/bom) |
| 1.4 | Jun 2026 | National harmonization: `imis-dashboard-themes.js`, navy/gold sidebar, `rev222-enterprise-nav`, `SYSTEM-COMPLIANCE-REPORT.md` |
| 1.5 | Jun 2026 | Phase 4: `imis-phase4-hubs.js` — live KPIs, trend bars, activity feed, entity links on Finance/HR/Teacher/Parent/BOM hubs (`rev223-phase4-hubs`) |
| 1.6 | Jun 2026 | Compact nav + Phase 5: modules-only sidebar, sub-modules on click, double-click closes; Chart.js hub + MoE county rankings (`rev224-phase5-nav`) |
| — | — | Light analytics theme: `dashboard-analytics-panel--light` (rev216) |

---

*This document is the single source of truth for IMIS dashboard and layout architecture. Module-specific specs (exams, admission, security, etc.) extend — never replace — this foundation.*
