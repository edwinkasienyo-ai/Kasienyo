# IMIS — Module Status Checklist

**Purpose:** Quick audit table — what to test locally before deploy.  
**Local base URL:** http://localhost:5002 (log in first for dashboard modules)  
**Live URL:** https://www.theimis.com  
**Last code audit:** May 2026 (rev135 bundle, audits rev115–134)

**Status legend**

| Status | Meaning |
|--------|---------|
| **Working** | Full UI + API; safe for normal use |
| **Partial** | Opens and usable, but limited (draft forms, hub tiles only, or local-only save) |
| **Missing** | Blank page, error, or not implemented — needs fix |

**How to use:** After `npm start`, log in and open each row’s test path. Mark your own ☐ Pass / ☐ Fail column when auditing.

---

## Public portals (no dashboard login)

| Module | Local test URL | Code audit status | Notes |
|--------|----------------|-------------------|-------|
| Login + OTP | http://localhost:5002/ | Working | Role / institution / OTP errors are explicit |
| Forgot password | http://localhost:5002/ (Forgot link) | Working | Institution code + username + OTP flow |
| Institution application | http://localhost:5002/institution-application.html | Working | Submissions appear in SSD Notifications |
| Admission portal | http://localhost:5002/admission-portal.html | Working | New + transfer applications; track by reference |
| Vacancies portal | http://localhost:5002/ (portal index) | Working | Institution picker + track applications |

---

## Administration

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Enterprise Dashboard | Dashboard → Enterprise Dashboard | Working | SSD; KPI tiles, alerts |
| Institution Dashboard | Dashboard → Institution Dashboard | Working | Institution-scoped KPIs |
| Control Centre (hub) | Dashboard → Control Center | Working | Tile hub to sub-modules |
| Live Monitoring | Control Center → Live Monitoring | Working | System Ops Center |
| AI Monitoring | Control Center → AI Monitoring | Working | AI settings / overview |
| Notifications Center | Control Center → Notifications Center | Working | Institution apps, vacancies, admissions |
| KPI Monitoring | Control Center → KPI Monitoring | Working | Shortcut to institution dashboard |
| Server Monitoring | Control Center → Server Monitoring | Working | Ops health matrix |
| API Monitoring | Control Center → API Monitoring | Working | SMS, email, M-Pesa, backup status |
| Analytics Center | Control Center → Analytics Center | Working | Opens exam analytics tab |

---

## Security Management (SSD)

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Security & Audit (hub) | Dashboard → Security & Audit | Working | Routes to sub-workspaces |
| Access Control | Security → Authorization / Module Rights | Working | Deny-by-default; 9 exam sub-modules in tree |
| Audit logs | Security → Audit Logs | Working | Filterable activity log |
| Account lockout recovery | Security → Account Lockout | Working | Unlock / reset password |
| AI Intelligence Centre | Dashboard → AI Intelligence Center | Working | Enterprise AI hub + exam copilot routes |
| Cloud & API Systems | Dashboard → Cloud & API Systems | Working | Channel status; backup hub link |
| Archives & Recovery | Dashboard → Archives & Recovery | Working | Recycle bin restore / purge |
| Incident response | Via Security / Ops | Working | Security incident queue |

---

## Registration & institutions

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Institution registration | Registration → Institution Registration | Working | SSD only |
| SSD/SD registration | Registration → SSD/SD Registration | Working | SSD only |
| HOI/Admin registration | Registration → Principal/HOI Registration | Working | SSD only |
| User registration | Registration → User Registration | Working | Institution users |
| Institutions & users registry | Registration → Registry | Working | VIEW/EDIT/DELETE; SSD delete protected |
| Institution upgrade | Registration → Institution Upgrade | Working | SSD |
| Institution uploads | Registration → Institution Uploads | Working | Secured uploads |
| Approval workflow | Registration → Approval workflow | Working | Pipeline + notifications link |

---

## Admission

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Learners registration | Admission → Learners Registration | Working | Bio-data CRUD + CSV |
| Admission register | Admission → Admission Register | Working | |
| Admission form | Admission → Admission Form | Working | Document generation |
| Admission letter | Admission → Admission Letter | Working | |
| Admission processing hub | Admission → Online queue | Working | Public portal submissions |
| Parent/guardian register | Admission → Guardians | Working | |

---

## Staff management

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Staff profiles (hub) | Dashboard → Staff Profiles | Working | Teacher / support / providers / BoM |
| Teacher profile | Staff Profiles → Teacher | Working | CRUD |
| Support staff profile | Staff Profiles → Support Staff | Working | CRUD |
| Service providers | Staff Profiles → Service Providers | Working | CRUD |
| Board of Management | Staff Profiles → BoM | Working | CRUD |
| Attendance register | Dashboard → Attendance Register | Working | Teacher / support / learner categories |
| Timetable (hub) | Dashboard → Timetable | Working | AI, class, exam, rooms, clash |
| Teacher professional docs | Dashboard → Teacher Professional Documents | Working | Schemes, plans, notes, record of work |
| Mark books / assessment records | Teacher Professional → links | Working | Routes to gradebook / tracking |

---

## Academic — Examinations & CBC/CBE

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Examinations (parent) | Dashboard → Examinations & CBC/CBE | Working | Tabbed workspace |
| Exam Generation | Examinations → Exam Generation | Working | Legacy UI in dashboard.js (full) |
| Exam Entry | Examinations → Exam Entry | Working | Marks capture |
| Exam Scripts | Examinations → Exam Scripts | Working | Serials, QR, reprint |
| Assessment Reports | Examinations → Assessment Reports | Working | |
| Progress Reports | Examinations → Progress Reports | Working | |
| Gradebook | Examinations → Gradebook | Working | |
| Assessment Tracking | Examinations → Assessment Tracking | Working | |
| Analytics | Examinations → Analytics | Working | |
| Archives | Examinations → Archives | Working | |
| Curriculum (SSD tab) | Examinations → Curriculum | Working | |
| Question Bank (SSD) | Examinations → Question Bank | Working | SSD role gate |
| AI Copilot (SSD) | Examinations → AI Copilot | Working | |
| Templates / Settings (SSD) | Examinations → Templates, Settings | Working | |
| Enterprise JS stubs | `public/modules/examinations/*.js` (several files) | Partial | Many stub files are **empty**; production uses **legacy renderers** — not broken if tab shows full UI |

---

## Academic — Other

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Curriculum Management | Dashboard → Curriculum Management | Partial | rev132 hub — strands, notes, library foundation |
| Learner daily register | Dashboard → Learner Daily Register | Working | Daily mark + history |
| Staff daily register | Dashboard → Staff Daily Register | Working | Daily mark + history |

---

## Human resources & finance

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| HR leave | Dashboard → HR Management | Working | Leave workspace |
| HR recruitment | HR → Vacancies queue | Working | Public vacancy portal integration |
| Institutional letters | HR → Letters | Working | Letter generation |
| Finance (hub) | Dashboard → Finance | Working | Fee status, structure, payments, payroll, procurement |
| Fee status | Finance → Fee Status | Working | |
| Fee structure | Finance → Fee Structure | Working | |
| Fee payments | Finance → Fee Payments | Working | |
| Payroll | Finance → Payroll | Working | |
| Salary advances | Finance → Salary Advances | Working | |
| Procurement | Finance → Procurement | Working | |

---

## Registers, library, communication

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Registers & records | Dashboard → Registers & Records | Working | ESQAC upload types |
| Library, hostel & transport (hub) | Dashboard → Library, Hostel & Transport | Partial | Hub tiles open |
| Digital library | Library → Digital Library | Partial | Draft workspace |
| Barcode / borrowing / hostel / transport sub-modules | Library sub-tiles | Partial | **Draft only** — save is local message, not full API yet |
| Communication (hub) | Dashboard → Communication | Working | |
| Announcements | Communication → Announcements | Working | |
| SMS / messages | Communication → SMS | Working | Provider-dependent (Africa's Talking, etc.) |
| Requests / notifications | Communication → Requests | Working | Queues for apps, vacancies, admissions |
| Parents/BOM results | Communication → Results | Working | |
| Learner materials | Communication → Learner Materials | Working | |

---

## Welfare, subscription, governance

| Module | Local test path | Code audit status | Notes |
|--------|-----------------|-------------------|-------|
| Welfare members | Dashboard → Welfare | Working | |
| Welfare contributions | Welfare → Contributions | Working | |
| Welfare loans | Welfare → Loans | Working | |
| Subscription & billing | Dashboard → Subscription & Billing | Working | SSD; plan assign API |
| Laws & policies | Dashboard → Laws, Regulations… | Working | Policy store |
| Templates (SSD) | Dashboard → Templates | Working | Template upload / preview |
| System configuration (SSD) | Dashboard → System Configuration | Working | Health scan, feature flags, live config |
| Template management hub | Via System Config / Templates | Working | `public/modules/template-management/hub.js` |
| System backup | Cloud / Security → Backup | Working | Backup workspace |

---

## Automatic health scan (subset)

These modules are probed by `GET /api/system/module-health` (System Configuration → Health Check):

| Module key | Label | Typical status |
|------------|-------|----------------|
| exam-generation | Exam Generation | Working |
| exam-entry | Exam Entry | Working |
| exam-scripts | Exam Scripts | Working |
| assessment-reports | Assessment Reports | Working |
| progress-reports | Progress Reports | Working |
| gradebook | Gradebook | Working |
| assessment-tracking | Assessment Tracking | Working |
| exam-analytics | Exam Analytics | Working |
| exam-archives | Exam Archives | Working |
| admission | Admission | Working |
| attendance | Attendance | Working |
| finance-fee-payments | Fee Payments | Working |
| system-config | Live Configuration | Working |
| document-templates | Template Management | Working |
| security-audit | Security & Audit | Working |
| system-incident-response | Incident Response | Working |
| cbc-curriculum-editor | CBC Curriculum | Working |
| management-teacher-resources | Teacher Resources | Working |
| communication-messages | Messages | Working |

---

## Known gaps to watch (audit summary)

| Area | Status | Action if you see a problem |
|------|--------|----------------------------|
| Library / hostel / transport sub-modules | Partial | Expected — draft UI; report if tile does not open at all |
| Examination `public/modules/examinations/*.js` stubs | Partial (internal) | Ignore empty files if dashboard tab is full — report **blank tab** only |
| Curriculum Management hub | Partial | Test each sub-tile; report missing API errors |
| SMS / email on localhost | Partial | OTP may print to **console** when `OTP_CHANNEL=console` in `.env` |
| Module not visible in sidebar | Access Control | Grant module in Access Control or use SSD account |

---

## Quick verification commands (local)

```powershell
# Start server
npm start

# Health (browser or curl)
# http://localhost:5002/api/health
# http://localhost:5002/api/build-info
```

After deploy, repeat key rows against https://www.theimis.com.

**See also:** `USER-TEST-AND-DEPLOY-PROCEDURE.md` for the full step-by-step process.
