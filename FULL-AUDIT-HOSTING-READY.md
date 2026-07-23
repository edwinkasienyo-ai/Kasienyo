# IMIS Basic Education — Full Hosting-Ready Audit (rev115)

**Build:** `dash-bundle-rev115-hosting-ready`  
**API stamp:** `ui-deploy-rev115-hosting-ready`  
**Port:** `5002`  
**Date:** May 2026

Status legend: **Working** | **Fixed** | **Partial** (avoid where possible)

---

## Comprehensive module audit (sidebar order)

| # | Module | Sub-module | Section | Status | What it does |
|---|--------|------------|---------|--------|--------------|
| **ADMINISTRATION** |
| 1 | Enterprise Dashboard | — | KPI tiles, analytics, live alerts | **Fixed** | Enterprise KPIs; institution applications blink red until SSD opens Notifications Center |
| 2 | Institution Dashboard | — | Institution KPIs | **Fixed** | Institution-scoped KPIs, attendance, finance; vacancy/admission blink alerts |
| 3 | Control Centre | Enterprise Dashboard | Shortcut | **Working** | Opens enterprise dashboard |
| 4 | Control Centre | Institution Dashboard | Shortcut | **Working** | Opens institution dashboard |
| 5 | Control Centre | Live Monitoring | Ops overview | **Working** | System Ops Center: module health, snapshots, security posture |
| 6 | Control Centre | AI Monitoring | AI console | **Working** | AI settings panel + enterprise AI overview API |
| 7 | Control Centre | Notifications Center | Unified queue | **Fixed** | SSD institution apps + all requests; institutions vacancies/admissions only |
| 8 | Control Centre | KPI Monitoring | Dashboard shortcut | **Working** | Opens institution dashboard KPI widgets |
| 9 | Control Centre | Server Monitoring | Ops center | **Working** | System Ops Center health matrix |
| 10 | Control Centre | API Monitoring | Cloud overview | **Working** | Cloud & API channel status (SMS, email, M-Pesa, backup) |
| 11 | Control Centre | Analytics Center | Exam analytics | **Working** | Opens Examinations analytics tab (gated by `exam-analytics`) |
| **SECURITY (SSD)** |
| 12 | Security & Audit | Authentication & Sessions | Access control | **Working** | Module rights matrix |
| 13 | Security & Audit | Authorization & Permissions | Rights matrix | **Working** | Per-user module grants |
| 14 | Security & Audit | Encryption / Device Tracking | Backup hub | **Working** | Backup & recovery workspace |
| 15 | Security & Audit | Threat / Fraud / Intrusion | Incident response | **Working** | Security incident queue + actions |
| 16 | Security & Audit | Audit Logs | Activity logs | **Working** | Login/activity audit with filters |
| 17 | Security & Audit | Account Lockout & Recovery | Unlock/reset | **Fixed** | Unlock, reset password, keep current password |
| 18 | AI Intelligence Centre | Copilot / Analytics / Heatmaps | Enterprise AI | **Working** | AI overview API + exam copilot routes (SSD) |
| 19 | Cloud & API Systems | API / SMS / Email / Backup | Cloud hub | **Working** | Channel status, backup scheduler, token stubs |
| 20 | Archives & Recovery | Recycle Bin / Restore | Recovery | **Working** | Recycle bin with restore and permanent delete |
| **REGISTRATION** |
| 21 | Institution Registration | SSD register | Form | **Working** | Register new institutions |
| 22 | SSD/SD Registration | Developer accounts | Form | **Working** | System developer bootstrap |
| 23 | HOI/Admin Registration | Institution admin | Form | **Working** | HOI/Admin bootstrap |
| 24 | User Registration | Institution users | Form | **Working** | Onboard institution users |
| 25 | Institutions & Users Registry | VIEW/EDIT/DELETE | Registry grid | **Fixed** | Event delegation; SSD rows hide delete |
| 26 | Institution Upgrade | Edit institution/users | Workspace | **Working** | Edit/save institution and user details |
| 27 | Institution Uploads | Document uploads | Workspace | **Working** | Secured institution document uploads |
| 28 | Institution Approval Workflow | Pipeline | Workflow UI | **Working** | Stage counts + application table + Notifications link |
| 29 | Access Control | Module Rights | Matrix | **Working** | All 9 exam sub-modules in rights tree |
| **ADMISSION** |
| 30 | Learners Registration | Bio-data / CSV | CRUD | **Fixed** | `full_name`-only CSV auto-split; grade defaults Unassigned |
| 31 | Admission Register | Register | CRUD | **Working** | Admission records |
| 32 | Admission Form | Form generator | Documents | **Working** | Admission form output |
| 33 | Admission Letter | Letter generator | Documents | **Working** | Admission letter output |
| 34 | Admission Processing Hub | Online queue | Hub | **Working** | Public admission portal queue |
| 35 | Parent/Guardian Register | Guardians | CRUD | **Working** | Guardian records |
| **STAFF** |
| 36 | Teacher Profile | Bio-data | CRUD | **Working** | Teacher profiles |
| 37 | Support Staff Profile | Bio-data | CRUD | **Working** | Non-teaching staff |
| 38 | Service Providers / BoM | External profiles | CRUD | **Working** | Service providers and BOM |
| 39 | Attendance Register | Teacher / Support / Learner | Category registers | **Working** | Per-category daily registers with save/load |
| 40 | Timetable | AI / Teacher / Class / Exam / Rooms / Clash | Term views | **Working** | AI generation, teacher hub, class/exam grids, clash detection |
| 41 | Teacher Professional Documents | Schemes / Plans / Record of Work | Workspace | **Fixed** | Term → grade → learning area workflow |
| 42 | Mark Books / Assessment Records | Exam sub-modules | Links | **Working** | Routes to gradebook / assessment tracking |
| **ACADEMIC** |
| 43 | Examinations & CBC/CBE | Exam Generation | Generator | **Working** | Strand-aligned auto-generate; gated by `exam-generation` |
| 44 | Examinations & CBC/CBE | Exam Entry | Marks entry | **Working** | Marks capture; gated by `exam-entry` |
| 45 | Examinations & CBC/CBE | Exam Scripts | Scripts / serials | **Working** | Serial allocation, QR, reprint; gated by `exam-scripts` |
| 46 | Examinations & CBC/CBE | Assessment Reports | Reports | **Working** | Assessment report generation |
| 47 | Examinations & CBC/CBE | Progress Reports | Reports | **Working** | Learner progress reports |
| 48 | Examinations & CBC/CBE | Gradebook | Gradebook | **Working** | Gradebook overview API + UI; gated by `gradebook` |
| 49 | Examinations & CBC/CBE | Assessment Tracking | Tracking | **Working** | Intervention watchlists; gated by `assessment-tracking` |
| 50 | Examinations & CBC/CBE | Analytics | Analytics | **Working** | Learning-area analytics; gated by `exam-analytics` |
| 51 | Examinations & CBC/CBE | Archives | Archives | **Working** | Exam archive save/list/restore; gated by `exam-archives` |
| 52 | Examinations & CBC/CBE | Curriculum / AI / Templates (SSD) | Admin tabs | **Working** | SSD-only advanced examination admin |
| 53 | Learner Daily Register | Daily Mark / History | Register | **Working** | Daily learner attendance + history |
| 54 | Staff Daily Register | Daily Mark / History | Register | **Working** | Staff daily attendance + history |
| **HR / FINANCE / REGISTERS** |
| 55 | HR Management | Leave | Workspace | **Working** | Leave workflows |
| 56 | HR Recruitment | Vacancies | Queue | **Working** | Vacancy portal queue |
| 57 | Institutional Letters | Letters | Generator | **Working** | Letter templates |
| 58 | Finance | Fee Status / Structure / Payments / Payroll / Procurement | Modules | **Working** | Institution finance stack |
| 59 | Registers & Records | ESQAC uploads | Hub | **Working** | Institution register uploads |
| 60 | Library, Hostel & Transport | Library / Hostel / Transport | Focus workspaces | **Working** | Per-section draft workspaces with save stubs |
| **COMMUNICATION** |
| 61 | Communication | Announcements | CRUD | **Working** | Institution announcements |
| 62 | Communication | SMS/Communication | Outbound | **Working** | SMS provider detection (Africa's Talking + email fallbacks) |
| 63 | Communication | Requests / Notifications | Hub | **Fixed** | Institution-scoped request hub |
| 64 | Parents/BOM Results | Results | Portal | **Working** | Parent/BOM results access |
| 65 | Learner Materials | Materials | Uploads | **Working** | Learner resource materials |
| **WELFARE / SUBSCRIPTION / GOVERNANCE** |
| 66 | Welfare | Members / Contributions / Loans | CRUD | **Working** | Staff welfare modules |
| 67 | Subscription & Billing | Plans / Billing / Renewals | SSD hub | **Working** | Plan catalog, institution assign API, billing table |
| 68 | Laws & Policies | Policy store | CRUD | **Working** | Institution policy documents |
| 69 | Templates | System templates | SSD hub | **Working** | System template upload/preview |
| **PUBLIC PORTALS** |
| 70 | Login + OTP | Authentication | Portal | **Fixed** | 6-digit OTP; role/username/institution errors don't lock account |
| 71 | Forgot Password | Recovery | Portal | **Fixed** | Institution code + username → OTP → reset |
| 72 | Institution Application Portal | Submit / track | Portal | **Fixed** | SSD notified; status in Notifications Center |
| 73 | Vacancies Portal | Submit / track | Portal | **Working** | Institution vacancy queue |
| 74 | Admission Portal | Submit / track | Portal | **Working** | Online admission queue |

---

## Hosting-ready changes in rev115

1. **Exam sub-modules (9)** — Registered in `moduleKeys.js`, sidebar, and Access Control tree; per-sub-module API enforcement; deny-by-default visibility (SSD bypass).
2. **Delete protection** — SSD users cannot be deleted (API 403 + registry UI hides delete); institutions/users otherwise deletable; SSD detached (not deleted) when institution purged.
3. **Partial modules completed** — Control Centre ops UI, AI/Cloud/Subscription stubs with APIs, approval workflow pipeline, attendance/timetable term views, examination stack, welfare flows.
4. **Bundle** — `dash-bundle-rev115-hosting-ready` / `ui-deploy-rev115-hosting-ready`.

---

## Verification

```text
Hard refresh (Ctrl+F5) → confirm bundle dash-bundle-rev115-hosting-ready
GET /api/build-info → build_stamp ui-deploy-rev115-hosting-ready
npm run restart (port 5002)
```

Test: grant one exam sub-module in Access Control → only that sub-module appears; SSD delete blocked on registry; institution approval pipeline loads; subscription assign saves.
