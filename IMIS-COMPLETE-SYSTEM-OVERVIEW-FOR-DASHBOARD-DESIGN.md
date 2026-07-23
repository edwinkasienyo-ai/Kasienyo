# THE-IMIS — COMPLETE SYSTEM OVERVIEW FOR DASHBOARD DESIGN

**Document purpose:** Full textual description of the Integrated Management Information System (IMIS) for Basic Learning Institutions in Kenya. Use this document to design dashboards, navigation, and user experiences. No zip or code access required.

**Product name:** THE-IMIS (Integrated Management Information System)  
**Production URL:** https://www.theimis.com  
**Country context:** Kenya — CBC (Competency-Based Curriculum), TSC, Ministry of Education  
**Current build reference:** rev505-exam-fixes  

---

## 1. EXECUTIVE SUMMARY

THE-IMIS is a national-scale school management platform for Kenyan basic learning institutions. It serves:

- **Single schools** (Primary, Junior Secondary, Senior Secondary, Comprehensive Schools)
- **Enterprise operators** (Super System Developer, Ministry of Education, Teacher Service Commission)
- **All stakeholder groups** inside and outside the school (teachers, support staff, learners, parents, BoM, PA, service providers)

The system is **one web application** with **role-based portals**. Users log in once; their role determines which dashboard theme, sidebar modules, and permissions they see. There is not a separate mobile app — the same dashboard adapts responsively on phones and tablets.

**Core design principle:** A fixed three-zone workspace shell (left sidebar navigation, central work area, optional right utility panel) with role-specific home dashboards and deep module trees underneath.

---

## 2. SYSTEM IDENTITY AND BRAND

**Primary brand colour:** Deep navy blue (#0f3860) — header, theme, institutional trust  
**Accent colour:** Gold (#d4af37 and gradient variants #ffe566 → #f5a623 → #c9960a) — active workspaces, exam modules, submodule panels, enterprise emphasis  
**Sidebar:** Dark navy (#0d1b2e), 260px width on desktop; collapsible off-canvas on mobile  
**Typography:** System sans-serif; Font Awesome 6.5 icons throughout  
**Themes:** Light mode default; dark mode toggle in header  
**Visual language:** Gold-bordered submodule panels (`.submodule-section-gold`), stats cards, metric emphasis cards, horizontal submodule tab bars with emoji/icon chips  

Each major portal has a **scoped dashboard theme class** (e.g. institution, teacher, finance, HR, learner, parent) applied to the home dashboard for colour differentiation.

---

## 3. USER ROLES — COMPLETE CATALOG

Roles are grouped into **portal tab groups** at login. Each role maps to one portal experience.

### 3.1 Teaching Staff Portal (22 roles)

| Role code | Display label |
|-----------|---------------|
| HEAD_OF_INSTITUTION | Principal / HOI |
| HEAD_OF_INSTITUTION_2 | Principal / HOI 2 |
| DEPUTY_HEAD_OF_INSTITUTION | Deputy Principal / HOI |
| ICT_MANAGER | ICT Manager |
| ICT_OFFICER | ICT Officer |
| ICT_TEACHER | ICT Teacher |
| DIRECTOR_OF_STUDIES | Director of Studies |
| EXAMINATION_OFFICER | Examination Officer |
| HEAD_OF_DEPARTMENT | Head of Department |
| TEACHER | Teacher |
| SENIOR_TEACHER | Senior Teacher |
| STRETCH_TEACHER | Stretch Teacher |
| CLASS_TEACHER | Class Teacher |
| SUBJECT_TEACHER | Subject Teacher |
| SNE_TEACHER | SNE Teacher |
| GUIDANCE_TEACHER | Guidance Teacher |

**Institution administrators (registered separately):** Principal/HOI, HOI 2, Deputy HOI, ICT Manager — under "Institution Administrators Registration."

**Leadership roles with broad module access:** HOI, HOI 2, Deputy, ICT Manager — can access most institution modules including Examination & Assessment, Admissions, Staff, Finance (policy-dependent).

### 3.2 Support Staff Portal (35 roles)

Matron, Boarding Master, Warden, Receptionist, Bursar, Accountant, Accounts Clerk, Cashier, Registrar, Admissions Officer, Institution Secretary, Librarian, Laboratory Technician, Storekeeper, School Nurse, Security Officer, Watchman, Cook, Kitchen Assistant, Dishwasher, Groundsman, Groundswoman, Gardener, Cleaner, Janitor, Driver, Porter, Caretaker, Laundry Staff, Plumber, Electrician, Carpenter, Painter, Casual Staff, Support Staff (generic).

### 3.3 BoM & PA Portal (10 roles)

**Board of Management:** Chairperson, Vice Chairperson, Member, Other, Co-opted Member  
**Parents Association:** Chairperson, Vice Chairperson, Member, Other, Co-opted Member  

### 3.4 Staff on TP/PT/VL/AT Portal (4 roles)

Student on Teaching Practice/Practicum, Volunteers, Attachees, Others

### 3.5 Community Portals (3 roles)

Parent / Guardian, Learner, Service Provider

### 3.6 Platform / National Portals (3 roles)

Super System Developer, Teacher Service Commission (TSC), Ministry of Education (MOD)

### 3.7 Role access patterns (design implications)

- **Super System Developer:** Full enterprise sidebar — all institutions, registration, billing, AI center, reporting centre, system config
- **MOD / TSC:** National dashboards; limited institution drill-down
- **Principal / HOI / HOI 2:** Institution command centre — admissions, exams, staff, finance, attendance, governance
- **Teacher / HoD / DoS:** Teacher dashboard + lesson allocation, professional documents, exam entry (when authorized), attendance
- **Parent / Learner / BoM / Support Staff / Service Provider:** **Dashboard-only portals** — restricted sidebar; primarily their own dashboard widgets and assigned modules
- **Module rights:** Institution admins can configure which modules each role category may access

---

## 4. INSTITUTION TYPES

### 4.1 Ownership

- **Public**
- **Private**

### 4.2 Institution level codes

| Code | Label | Grade coverage |
|------|-------|----------------|
| P | Primary | Pre-primary through Upper Primary |
| CS / PJ | Comprehensive School | Play Group through Grade 9 (Pre-primary → Junior Secondary) |
| JS | Junior Secondary | Junior Secondary only (typically Grades 7–9) |
| SS | Senior Secondary | Senior Secondary (Forms / Grades 10–12) |

### 4.3 CBC curriculum bands

pre-primary, lower-primary, upper-primary, junior-secondary, senior-secondary

Each band has associated learning areas, strands, and sub-strands used in curriculum design and examination mapping.

### 4.4 Institution identity fields (registration)

Each institution has: name, code (e.g. 042/CS/001), county, sub-county, ward, postal address, institution level, ownership type, contact persons, agreement documents, module policy, streams per grade.

### 4.5 Dashboard population bands (charts)

Early Years, Primary (G1–6), Junior (G7–9), Senior (G10–12), Form 3–4

---

## 5. APPLICATION SHELL — LAYOUT ANATOMY

Every screen after login uses the same structural shell. Designers should treat this as immutable chrome; content changes inside the work area.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ HEADER ROW 1: [☰] Brand / Institution name | Year Term Week Day filters │
│               Universal search (scope: All/Learners/Staff/Parents/...)   │
│               [Search] [Install IMIS] [Refresh]                          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER ROW 2: Welcome + user role chip                                   │
│               [Notifications][Messages][Tasks][Calendar][AI][Profile]   │
│               [Theme][Settings][Logout]                                  │
├─────────────────────────────────────────────────────────────────────────┤
│ EXAM ENTRY MARQUEE (conditional — scrolling banner when entry dates set) │
├──────────┬──────────────────────────────────────────────┬──────────────┤
│          │ MODULE TITLE + password expiry notice          │              │
│  LEFT    │ Admission alert ribbon (clickable, pulsing)    │   RIGHT      │
│  SIDEBAR │ Analytics panel (hidden until populated)       │   UTILITY    │
│          │ Dashboard hero / KPI top area                    │   PANEL      │
│  Module  │ Stats cards grid (#cards)                        │   (toggle)   │
│  groups  │ Primary form/module workspace (#formArea)          │              │
│  +       │ Data table area (.table-area / #dataTable)       │   AI Chat    │
│  items   │ Inline AI assistant panel                        │   Help       │
│          │                                                  │   Alerts     │
│          │                                                  │   Tasks      │
│          │                                                  │   Calendar   │
│          │                                                  │   Activity   │
│          │                                                  │   Emergency  │
├──────────┴──────────────────────────────────────────────┴──────────────┤
│ FOOTER: Build revision chip (e.g. rev505-exam-fixes)                     │
└─────────────────────────────────────────────────────────────────────────┘
```

### 5.1 Header academic context filters

Dropdowns for **Academic Year**, **Term**, **Week**, **Day** — scope data across modules (exams, attendance, reports). Default context flows into examination and assessment workflows.

### 5.2 Universal search

Scope selector: All, Learners, Staff, Parents, Institutions, Exams, Finance, Reports. Search box with action button.

### 5.3 Left sidebar

- Grouped by section dividers (Dashboard, Security, Admissions, HR, Examinations, etc.)
- Each parent module expands or opens submodule horizontal tabs
- Active module highlighted
- Mobile: hamburger opens off-canvas sidebar with backdrop overlay

### 5.4 Central work area zones

1. **Module title bar** — current module name
2. **Alert ribbons** — admission alerts, password expiry
3. **Analytics panel** — charts on home dashboard
4. **Cards grid** — KPI / stats cards (2–4 columns desktop, 2 columns mobile)
5. **Form area** — primary module UI (forms, hubs, exam workflow, biodata)
6. **Table area** — list/register views with action icon columns (view, edit, delete, export)

### 5.5 Right utility panel

Collapsible flyout tabs: AI Assistant, Chat, Help, Alerts, Tasks, Approvals, Calendar, Activity Log, Emergency. FAB button toggles panel visibility.

---

## 6. ROLE-SPECIFIC HOME DASHBOARDS

Each role lands on a themed dashboard with widgets tailored to their function. Dashboard widgets available system-wide:

- Alerts & Announcements
- Attendance List
- Performance
- Fee Collection
- Outstanding Balances
- Enrollment Trends
- Grade Population
- Attendance Heatmap
- Institution Matrix

### 6.1 Dashboard portal mapping

| Dashboard ID | Label | Primary audience |
|--------------|-------|------------------|
| dashboard-enterprise | Enterprise Dashboard | Super System Developer |
| dashboard-moe | Ministry of Education Dashboard | MOD |
| dashboard-tsc | TSC Dashboard | TSC |
| dashboard-institution | Institution Dashboard | HOI, HOI 2, Deputy, ICT Manager |
| dashboard-finance | Finance Dashboard | Bursar, Accountant, finance roles |
| dashboard-hr | HR Dashboard | HR / recruitment roles |
| dashboard-teacher | Teacher Dashboard | Teachers, HoD, DoS |
| dashboard-parent | Parent / Guardian Dashboard | Parents (dashboard-only portal) |
| dashboard-bom | BoM & PA Dashboard | BoM, PA members (dashboard-only) |
| dashboard-learner | Learner Dashboard | Learners (dashboard-only) |
| dashboard-support-staff | Support Staff Dashboard | Non-teaching staff (dashboard-only) |
| dashboard-service-provider | Service Provider Dashboard | External contractors (dashboard-only) |

**Design task:** Each dashboard should answer "What must this person know and do today?" in under 10 seconds. Institution dashboard is the most complex — it aggregates admissions, exams, finance, attendance, and staff KPIs.

---

## 7. COMPLETE SIDEBAR MODULE CATALOG

Modules are organized into **sidebar groups**. Below: every parent module, its group, and all submodules with one-line purpose.

---

### GROUP: Dashboard

Role-specific dashboards listed in Section 6.

---

### GROUP: Security

**Security & Audit**
- Institution Users Directory — browse institution user accounts
- Users — enterprise user directory
- Institution Authentication & Permissions — role/module rights for one school
- Enterprise Authentication & Permissions — cross-institution access control
- Username & Password Reset — credential recovery workflows
- Threat Detection — security incident monitoring
- Session Monitoring — active session oversight
- Intrusion Detection — anomaly alerts
- Logs Audit & Account Reset — login audit trail
- Demo Data — seed/demo controls (SSD only)

**Control Center**
- Enterprise Requests — cross-institution request inbox
- Live & Server Monitoring — infrastructure health
- AI Monitoring Console — AI job/status monitoring
- Notifications Center — system notifications hub
- API Monitoring — external API health
- Analytics Center — cross-module analytics entry
- System Configuration — quick config from control centre

**Cloud & API Systems**
- API Management — API keys and endpoints
- OpenAI APIs — AI integration settings
- SMS APIs — bulk SMS gateway config
- Email APIs — mail server config
- Backup Systems — backup scheduling
- Cloud Synchronization — remote sync
- API Token Generation — developer tokens

---

### GROUP: AI Center (Super System Developer only)

**AI Intelligence Center**
- AI Copilot — conversational assistant
- Predictive Analytics — forecasting models
- Heatmaps — visual analytics
- Forecasting — trend projection
- AI Recommendations — suggested actions
- AI Settings — model and feature toggles

---

### GROUP: Archives

**Archives & Recovery**
- Institution Recycle & Restore — soft-deleted institution records
- Enterprise Recycle & Restore — platform-wide recycle bin
- Historical Archives — archived term/year snapshots
- Deleted Records — audit of deletions
- Permanent Delete Logs — irreversible delete audit
- Backup Restoration — restore from backup files

---

### GROUP: Users & Institution Registration

**Users & Institution Registration**
- Institution Registration — register new school on platform
- SSD Registration — register super developers
- MoE & TSC Users Registration — national body accounts
- Institution Administrators Registration — HOI, HOI 2, Deputy, ICT Manager
- User Registration — register institution staff users
- Institution User Registry — list users for one institution
- Enterprise Institutions & Users Registry — all institutions (SSD)
- Institution Upgrade — change institution tier/plan
- Institution Uploads — bulk document uploads
- Institution Approval Workflow — pending institution approvals

---

### GROUP: Admissions, Learners Registration & Data

**Admission & Learners Registration**
- Institution Stream Registration — define streams (Blue, Orange, etc.) per grade
- Learners Registration — learner bio-data capture
- Admission Register — master admission list
- Admission Requests Hub — online admission applications
- Admission Application Process — workflow steps for applicants
- Parent/Guardian Register — linked parent records
- Learners Progression — grade-to-grade promotion
- Admission Form — printable/formal admission form
- Admission Letter — generate admission letters
- Inactive Learners — withdrawn/suspended learners
- Learner Biometric — face/fingerprint enrollment
- Learners Transition — school-to-school transfers
- Alumni Management — graduated learner records
- Learner Exit — formal exit processing

**Parent Management**
- Parent communication, meetings, engagement tools

---

### GROUP: Users Profile and Bio Data

**Users Profile and Bio Data Management** — consolidated staff profile hub

Categories with three views each (Bio Data grid, Profile form, Database export):

| Category | Who |
|----------|-----|
| Teacher | All teaching staff |
| Support Staff | Non-teaching staff |
| TP/VL | Teaching practice, volunteers, attachees |
| BoM | Board of Management members |
| PA | Parents Association members |
| Sponsors | Sponsor organisations |
| Service Providers | External companies |

Additional hub entries:
- Teacher on Duty — duty roster
- Devotion — devotion/morning assembly scheduling

**Teacher biodata fields (representative):** Full name, TSC number, ID number, postal address, postal code, town, mobile, email, teaching category (Primary/JSS/SS/TP), employment status, major subject, other learning areas, next of kin, passport photo, biometric enrollment choice.

---

### GROUP: Lesson Allocation and Professional Documents

**Lesson Allocation and Timetable**
- Lesson Allocation — assign teachers to grades/streams/LAs
- Lesson Allocation Database — historical allocation records
- AI Timetable Generation — auto-generate timetables
- Teacher Timetable — individual teacher schedule view
- Class Timetable — class-level schedule
- Clash Detection — scheduling conflict alerts
- Lesson Reminders — automated lesson notifications

**Teacher Professional Documents**
- Professional Documents workspace — schemes of work, lesson plans, mark books, records of work

---

### GROUP: HR

**HR Staff Hub**
- Staff dashboard, recruitment pipeline, interviews, appointments, deployment, promotions, transfers, discipline, professional development, succession planning, workforce analytics, staff exit

**HR Vacancies**
- Dashboard, declare vacancy, advertise, applications, shortlisting, vetting, approval, appointment letters, processing, audit trail

**Leave & Time Off Management**
- Leave applications, my leave, approvals, calendar, balances, lesson recovery/handover, analytics, policies, audit

**HR Management (legacy bundle)**
- HR Management, HR Recruitment, Institutional Letters

---

### GROUP: Examinations & Academic

**Examination & Assessment** — see Section 8 (largest module)

**Assignments & Learning Resources**
- Weekend assignments, mid-term assignments, holiday assignments, remedial work, projects, learning notes, templates, audit trail

---

### GROUP: Attendance

**Learner Attendance & Daily Register**
- Dashboard, daily register, attendance database, lesson attendance, exam attendance, co-curricular attendance, biometric centre, command centre, parent notifications, corrections, analytics, audit

**Staff Attendance & Workforce Management**
- Clock management, teacher clock-in, support staff clock-in, attendance database, biometric centre, command centre, corrections, analytics, device management, audit

**Learner Daily Register (legacy)**
- Daily mark register, register data history

---

### GROUP: Attendance & Discipline

**Misconduct & Indiscipline**
- Misconduct entry register
- Misconduct database

---

### GROUP: Finance

**Finance**
- Fee Status, Capitation Upload, Fee Structure, Fee Payments, Payroll, Salary Advances, Procurement
- Extended: Billing, Invoicing, Receipts, Budgeting, Cashbook, Bank Reconciliation, General Ledger

**Procurement Hub**
- Dashboard, planning, requests, quotations, tenders, contracts, suppliers, purchase orders, goods received notes, evaluation, reports, audit, approvals, prequalified registry, budget linkage, delivery tracking, payment processing

**Stores & Inventory Management**
- Store register, stock in, stock out, transfer, adjustment, disposal

---

### GROUP: Registers & Reports

**Registers & Records**
- Register catalogue, upload register documents

**Reporting Centre (Super System Developer only)**
- Academic, attendance, financial, HR, security, executive reports

---

### GROUP: Library · ICT · Boarding · Transport

**Library Management**
- Dashboard, catalog, borrowing, returns, reports, reservations, fines, digital library, e-books, journals, resource tracking, analytics

**Laboratory Management**
- Dashboard, command center, resource register, practical requests, stock movements, expiry tracking, procurement queue, asset lifecycle, maintenance, calibration, safety, incidents, booking, reports, specialized lab registers

**ICT Management**
- Dashboard, duty & devotion, assets, tickets, maintenance, device/software registers, licenses, network, helpdesk, security, analytics

**Hostel Management**
- Dashboard, bed allocation, requests, check-in/out, dormitory management, attendance, welfare, discipline, visitors, reports

**Transport Management**
- Dashboard, routes, buses, transport requests, vehicle register, driver register, GPS tracking, fuel, analytics, reports

---

### GROUP: Communication

**Communication**
- Announcements, SMS/Communication, Requests/Communication, Parents/BOM Results publishing, Learner Materials distribution
- Extended: SMS centre, email centre, circulars, messaging hub

**Event Management**
- Meetings, sports events, prize giving, educational trips, general functions

---

### GROUP: Welfare

**Welfare**
- Welfare members, contributions, loans
- Extended: counselling, referrals, follow-up, welfare cases

---

### GROUP: Billing (Super System Developer only)

**Subscription & Billing**
- Free plans, premium plans, enterprise licensing, institution billing, renewal management

---

### GROUP: Settings & Governance

**Governance**
- Laws & policies, institution letterhead, institution templates, system configuration, institution uploads

**Circulars & School Rules**
- Circulars, school rules, curriculum content (strands, sub-strands, notes), academic library, CBC resource hub

**System Configuration (SSD/Developer)**
- Platform diagnostics and global settings

---

## 8. EXAMINATION & ASSESSMENT — FULL WORKFLOW

The largest and most complex module. Organized in **five workflow pillars**. Each pillar has multiple sidebar submodules. Gold-themed UI throughout.

### 8.1 Pillar 1 — Examination Planning

| Submodule | Purpose |
|-----------|---------|
| Curriculum Design | Define learning areas, strands, sub-strands per grade |
| Curriculum Database | Browse saved curriculum mappings |
| Assessment Mapping | Map learning areas to exam session; save, confirm, generate batch |
| Manual Batch Generation | Generate batch numbers (single grade or **All** grades) |
| Batch Number Database | Master list of batch numbers; legacy/external exam registration |
| Timetabling | Schedule exam papers by grade/stream/LA |
| Timetabling Database | Saved timetable records |
| Room & Seating Arrangement | Assign rooms and seating plans |
| Room & Seating Database | Saved seating layouts |
| Marking Authorization | Authorize staff to mark specific papers |
| Marking Auth Database | Marking authorization records |
| Entry Authorization | Authorize staff to enter marks; set entry window dates |
| Entry Auth Database | Entry authorization records |

**Batch number format:** `26-27-02-MT-ALL-001` = academic year · term code · session code · grade · serial  
Example sessions: Head Start, CAT 1, CAT 2, Mid Term, End of Term Summative, Mock, Joint Exam, KNEC Assessment, Inter Schools, Inter County

**Comprehensive school grades (All batch):** Play Group through Grade 9

### 8.2 Pillar 2 — Session Management

| Submodule | Purpose |
|-----------|---------|
| Session Setup | Select batch; open/close/extend/reopen registration window dates |
| Session Setup Database | All session window records |
| Learner Reporting | Register learners onto exam nominal roll for a batch |
| Learners Nominal Roll | View registered candidates per batch/grade/stream |

### 8.3 Pillar 3 — Exam Generation

| Submodule | Purpose |
|-----------|---------|
| Question Bank | Store exam questions by LA/strand |
| Question Bank Database | Browse question bank entries |
| Answer Sheet Bank | Standard answer sheet templates |
| AI Exam Generator | AI-assisted paper generation |
| Examination Generation | Generate exam papers from mapping |
| Exam Database | Generated exam paper records |
| Marking Scheme Generation | Auto-generate marking schemes |
| Exam Paper Design | Layout and design tools |
| Exam Paper Design Biodata | Learner biodata block on exam papers |

### 8.4 Pillar 4 — Marking & Entry

| Submodule | Purpose |
|-----------|---------|
| Exam Malpractice Management | Record malpractice incidents |
| Marks Entry | Enter learner marks (authorized teachers auto-load learners) |
| Exam Moderation | Moderate entered marks |
| Exam Verification | Final verification before results |

### 8.5 Pillar 5 — Results Processing

| Submodule | Purpose |
|-----------|---------|
| Merit List Generator | Generate ranked merit lists |
| Analysis Per Learning Area | Subject-level performance analysis |
| Analysis Per Grade/Stream | Cohort/stream analysis |
| Exam Transcripts | Individual learner transcripts |
| Result Database | Master results repository |

### 8.6 Exam workflow data relationships (for dashboard design)

```
Curriculum → Assessment Mapping → Batch Number
     ↓
Session Setup (registration window dates)
     ↓
Learner Reporting → Nominal Roll
     ↓
Timetabling + Room Seating + Marking/Entry Authorization
     ↓
Exam Generation → Marks Entry → Moderation → Verification
     ↓
Merit List → Analysis → Transcripts → Result Database
```

### 8.7 Exam notices (UI behaviour)

- **Registration window banner:** Removed from always-on display
- **Entry window marquee:** Scrolling banner appears ONLY when Exam Entry Authorization has active entry_start and entry_end dates within current time
- Message format: *"The Exam entry for Mid Term is Now open from [date/time] to [date/time]."*

---

## 9. KEY DATA ENTITIES

Designers should understand these core objects that appear across dashboards:

| Entity | Description | Key fields |
|--------|-------------|------------|
| Institution | A registered school | Code, name, level, county, streams |
| User | Login account | Username, role, institution_id |
| Learner | Enrolled student | Name, UPI/admission number, grade, stream, parent link |
| Teacher profile | Teaching staff biodata | TSC, ID, subjects, category, photo |
| Support staff profile | Non-teaching biodata | Staff number, department, ID |
| Parent/Guardian | Linked to learners | ID, phone, relationship |
| Stream | Class subdivision | e.g. Blue, Orange, Violet, Yellow |
| Exam batch | Exam session identifier | Batch number, year, term, session, grade |
| Assessment mapping | LA selection for exam | Learning areas, strands, status (draft/confirmed) |
| Registration window | Learner reporting period | batch_id, start, end, open/closed |
| Entry authorization | Marks entry permission | staff, batch, LA, entry_start, entry_end |
| Nominal roll | Registered exam candidates | learner, batch, grade, stream |
| Marks record | Entered score | learner, LA, marks, grade band |
| Attendance record | Daily presence | learner/staff, date, status |
| Fee record | Finance | learner, amount, balance, receipt |
| Procurement request | Finance ops | item, supplier, status, PO |

---

## 10. UI DESIGN SYSTEM — COMPONENTS

### 10.1 Cards and metrics

- **Stats card** — title, value, optional accent colour (green for positive, teal for info)
- **Metric emphasis card** — highlighted KPI on dashboards
- **Module header card** — title + description paragraph (`.small-note`)

### 10.2 Forms

- **Form grid** — multi-column label/input layout
- **Staff inline grid** — compact staff profile fields
- **Photo path upload** — text path + file upload + camera capture
- **Select dropdowns** — Kenya postal code / town helper on staff forms
- **Biometric row** — Yes / No / Later radio + save icon button

### 10.3 Tables

- **Dashboard table** — sortable columns, pagination
- **Enterprise action icons** — view (eye), edit (pen), save (disk), delete (trash), export
- **Biodata single-line rows** — compact horizontal row per person with inline actions
- **Gold exam tables** — `.ex-table.ex-wf-gold-table` with horizontal scroll on mobile

### 10.4 Buttons (`.ax-btn` variants)

Save, Reset/Clear, Process, Generate, Register, View, Upload, Download, Print, PDF, Excel, Warn, Delete — compact icon-labelled variants for toolbars

### 10.5 Navigation patterns

- **Sidebar parent click** → loads module; if submodules exist, shows horizontal tab bar below title
- **Submodule tabs** — emoji/icon + label chips, gold underline on active
- **Exam sub-nav** — five-pillar grouped tabs within Examination module
- **Biodata category sub-nav** — Bio Data | Profile | Database per staff category

### 10.6 Alerts and notices

- **Admission alert ribbon** — pulsing dot + message strip above content
- **Password expiry notice** — banner in module header
- **Exam entry marquee** — horizontal scrolling red/gold banner
- **Form notice** — inline success/error messages
- **Toast notifications** — `imisNotify()` pop-up messages
- **Demo banner** — indicates demo/sample data mode

### 10.7 Modals and confirmations

- Standard browser confirm for soft deletes
- Secure deletion dialog — reason (≥6 chars) + password + type DELETE (user accounts)
- Triplicate confirm for batch/session deletion (exam module)

---

## 11. MOBILE AND RESPONSIVE DESIGN

**Breakpoint:** 768px and below

**Mobile adaptations:**
- Sidebar becomes off-canvas drawer (260px, dark) with backdrop
- Orange hamburger menu button
- Header rows scroll horizontally
- Icon toolbar compresses to icons only
- Cards grid: 2 columns, dark card styling
- Main content full-width, reduced padding
- Horizontal scroll rows (`.ex-h-scroll-row`) for filter bars and toolbars
- Scrollbars restored on submodule content areas (explicit overflow-y: auto)

**PWA:** Install IMIS chip in header; service worker; offline-capable shell

**No separate mobile app** — design mobile-first within the same dashboard shell.

---

## 12. AUTHENTICATION AND ONBOARDING FLOW

1. User visits login page (main.js) — selects portal tab group, then role, enters credentials
2. OTP/SMS verification may apply (institution policy)
3. JWT token stored; redirected to dashboard.html
4. Portal context loaded — role, institution_id, institution_code, module policy
5. Sidebar rendered filtered by role and institution module policy
6. Default dashboard for role loads with widgets
7. Academic context (year/term/week) initialized from institution calendar

---

## 13. KEY USER JOURNEYS (FOR DASHBOARD DESIGN)

### 13.1 Principal / HOI 2 — Morning routine

1. Open Institution Dashboard — see enrollment, attendance, fee collection, exam status widgets
2. Check admission alert ribbon — pending online applications
3. Open Examination & Assessment — verify batch numbers, session windows
4. Review Staff Attendance command centre
5. Approve leave applications
6. Read announcements / send circular

**Dashboard should surface:** Today's attendance %, open exam windows, pending admissions count, fee collection MTD, staff on leave, unread notifications.

### 13.2 Teacher — Daily routine

1. Open Teacher Dashboard — today's lessons, assigned classes
2. Clock in (Staff Attendance)
3. Mark learner daily register
4. Open Marks Entry (if entry window open) — enter marks for authorized LA
5. Upload lesson plan / scheme (Professional Documents)

**Dashboard should surface:** Today's timetable, classes taught, pending marks entry, attendance not yet marked, lesson reminders.

### 13.3 Examination Officer — Exam cycle

1. Assessment Mapping — map LAs for Mid Term Grade 9
2. Manual Batch Generation — generate All-grades batch
3. Session Setup — open registration window with dates
4. Monitor Learner Reporting progress
5. Timetabling — schedule papers
6. Entry Authorization — set entry dates (triggers marquee notice)
7. Monitor Marks Entry → Moderation → Verification
8. Generate Merit List and Result Database

**Dashboard should surface:** Active batch, registration window status, % learners registered, entry window status, marks entry progress by grade/LA.

### 13.4 Parent — Limited portal

1. Parent Dashboard — child's attendance, fee balance, recent results
2. View announcements
3. Receive SMS/email results when published

**Dashboard should surface:** Linked learners, fee balance, last exam results, attendance this term, school announcements.

### 13.5 Super System Developer — Platform ops

1. Enterprise Dashboard — all institutions count, system health
2. Institution Registration approvals
3. Control Centre — server monitoring
4. Archives — recycle bin management
5. Subscription & Billing

---

## 14. INSTITUTION vs ENTERPRISE SCOPE

| Feature | Institution user | Enterprise (SSD/MOD/TSC) |
|---------|------------------|--------------------------|
| Institution selector | Fixed to own school | Can select any institution |
| Sidebar modules | Filtered by module policy | Full or role-filtered |
| Registration | User registration within school | Institution + platform registration |
| Reports | Own school only | Cross-institution (SSD) |
| Demo data | Hidden in production | Available (SSD) |
| Billing | Not visible | SSD manages plans |

---

## 15. CBC / KENYA EDUCATION CONTEXT

- **CBC grade bands** replace old 8-4-4 in basic education tiers
- **Learning Areas (LAs)** — e.g. Mathematics, English, Kiswahili, CRE, Agriculture, etc.
- **Strands and sub-strands** — curriculum hierarchy below LA
- **Grade bands** — Play Group, PP1, PP2, Grade 1–9, Forms
- **TSC number** — Teachers Service Commission registration for teachers
- **UPI / admission number** — learner unique identifiers
- **LIN serial** — learner identification number format
- **Capitation** — government funding upload to finance module
- **BoM / PA** — Board of Management and Parents Association governance bodies

---

## 16. CURRENT DESIGN CONSTRAINTS AND KNOWN BEHAVIOUR

1. **Single shell** — do not design separate apps per role; use themed dashboards + filtered sidebar
2. **Gold panels** — submodule content areas use gold border/header; maintain consistency
3. **Exam module depth** — 30+ sidebar items; consider pillar-based dashboard widgets rather than flat lists
4. **Horizontal scroll** — filter bars and tab bars scroll horizontally on narrow screens; always show scroll affordance
5. **Batch-scoped data** — most exam screens require batch selection first; dashboard should show active batch prominently
6. **Institution level affects grades** — comprehensive schools see Play Group–Grade 9; primary sees primary grades only
7. **Biometric optional** — staff and learner biodata include optional face enrollment step
8. **Deletion audit** — sensitive deletes require reason + password confirmation
9. **Build revision chip** — footer shows deployment version for support/debug

---

## 17. DASHBOARD DESIGN RECOMMENDATIONS FOR CLAUDE

When designing dashboards for THE-IMIS, apply these principles:

### 17.1 Information hierarchy

**Level 1 — At-a-glance (top of dashboard):** 4–6 KPI cards with traffic-light status  
**Level 2 — Action required (middle):** Pending approvals, open windows, overdue tasks as clickable list  
**Level 3 — Trends (bottom):** Charts for attendance, enrollment, fees, exam progress over time  
**Level 4 — Quick actions (sidebar or FAB):** Most-used module shortcuts for this role  

### 17.2 Role-specific widget sets

**Institution Dashboard widgets:**
- Total learners / staff count
- Today's learner attendance %
- Today's staff attendance %
- Fee collection this term (amount + %)
- Outstanding fee balance
- Active exam batch + window status
- Pending admission applications
- Alerts & announcements feed

**Teacher Dashboard widgets:**
- Today's timetable (period, class, LA, room)
- Classes taught this week
- Marks entry status (open/closed + deadline)
- Learners with attendance not marked today
- Upcoming events
- Professional documents due

**Finance Dashboard widgets:**
- Fee collection today / MTD / term
- Outstanding by grade stream
- Payroll status
- Pending procurement approvals
- Capitation received vs expected

**Examination Officer Dashboard widgets:**
- Active batches list
- Registration window countdown
- Entry window countdown
- % learners on nominal roll by grade
- Marks entry progress by LA
- Moderation queue count

### 17.3 Visual consistency

- Use institution navy + gold palette
- Cards: white/light background, subtle shadow, rounded corners
- KPI accent colours: green (#16A34A) positive, amber warning, red alert, teal (#0D5E6E) info
- Charts: CBC band colour coding for grade groups
- Mobile: stack cards 2-wide; charts full width; collapse secondary widgets

### 17.4 Navigation simplification opportunity

The current sidebar has 40+ parent modules. Dashboard design could include:
- **"Frequent"** strip — 6 role-specific pinned modules
- **"Requires attention"** badge counts on sidebar items
- **Search-first** navigation for deep modules (exam submodules)
- **Pillar tabs** on exam dashboard mirroring the 5 workflow pillars

---

## 18. GLOSSARY

| Term | Meaning |
|------|---------|
| IMIS | Integrated Management Information System |
| HOI | Head of Institution (Principal) |
| HOI 2 | Second Principal account (peer to HOI) |
| CBC | Competency-Based Curriculum |
| LA | Learning Area |
| TSC | Teachers Service Commission |
| MOD | Ministry of Education |
| SSD | Super System Developer |
| BoM | Board of Management |
| PA | Parents Association |
| TP/VL | Teaching Practice / Volunteer / Attachee |
| NTS | Non-Teaching Staff |
| UPI | Unique Personal Identifier (learner) |
| Batch | Exam session identifier linking all exam records |
| Nominal roll | List of learners registered for an exam batch |
| Capitation | Government per-learner funding |
| Submodule | Child screen under a parent sidebar module |
| Portal | Role-specific login entry and dashboard experience |

---

## 19. DOCUMENT METADATA

**Generated for:** Dashboard design consultation with Claude AI  
**Source codebase:** THE-IMIS / BASIC EDUCATION project  
**Coverage:** Roles, modules, layout, exam workflow, UI patterns, data entities, user journeys  
**Exclusions:** Source code, API endpoints, database schema SQL, deployment scripts  
**Suggested use:** Paste entire document into Claude conversation, or open this .md file in Microsoft Word (File → Open) and Save As .docx  

---

*End of document*
