# IMIS Basic Education — Full Module Audit (rev110-full-audit)

**Build:** `dash-bundle-rev110-full-audit`  
**Port:** `5002`  
**Date:** May 2026

Status legend: **Working** | **Partial** | **Fixed** (this pass)

---

## Sidebar order — module audit table

| # | Module / Sub-module | Purpose | Status |
|---|---------------------|---------|--------|
| **ADMINISTRATION** |
| 1 | Enterprise Dashboard | Enterprise KPIs, analytics, live alerts; institution applications blink red until SSD opens Notifications Center | **Fixed** |
| 2 | Institution Dashboard | Institution-scoped KPIs, attendance, finance; vacancy/admission blink alerts | **Fixed** |
| 3 | Control Centre → Enterprise Dashboard | Shortcut to enterprise dashboard | **Working** |
| 4 | Control Centre → Institution Dashboard | Shortcut to institution dashboard | **Working** |
| 5 | Control Centre → Live Monitoring | Ops center monitoring | **Partial** |
| 6 | Control Centre → AI Monitoring | AI settings/monitoring | **Partial** |
| 7 | Control Centre → **Notifications Center** | Unified queue: SSD sees institution apps + all requests; institutions see vacancies + admissions only; permanent storage; callback email/phone | **Fixed** |
| 8 | Control Centre → KPI / Server / API / Analytics | Monitoring shortcuts | **Partial** |
| **SECURITY (SSD)** |
| 9 | Security & Audit → Authentication & Sessions | Module access control | **Working** |
| 10 | Security & Audit → Authorization & Permissions | Module rights | **Working** |
| 11 | Security & Audit → Encryption / Threat / Fraud / Intrusion | Security placeholders + incident tools | **Partial** |
| 12 | Security & Audit → Audit Logs | Login/activity audit | **Working** |
| 13 | Security & Audit → **Account Lockout & Recovery** | Unlock, reset password (email+SMS temp password), keep current password; HOI/ICT/SSD | **Fixed** |
| 14 | AI Intelligence Centre | AI copilot, analytics, forecasting | **Partial** |
| 15 | Cloud & API Systems | API, SMS, email, backup config | **Partial** |
| 16 | Archives & Recovery | Recycle bin, backup restore | **Working** |
| **REGISTRATION** |
| 17 | Institution Registration (SSD) | Register new institutions | **Working** |
| 18 | SSD/SD Registration | System developer accounts | **Working** |
| 19 | HOI/Admin Registration | Institution admin bootstrap | **Working** |
| 20 | User Registration | Institution user onboarding | **Working** |
| 21 | **Institutions & Users Registry** | VIEW/EDIT/DELETE/SUSPEND via event delegation (data-registry-action) | **Fixed** |
| 22 | Institution Upgrade / Uploads / Approval Workflow | Institution lifecycle | **Partial** — approval workflow UI placeholder; actions via Notifications Center |
| 23 | Access Control (Module Rights) | Per-user module grants | **Working** |
| **ADMISSION** |
| 24 | Learners Registration | Bio-data capture; **CSV with `full_name` only** auto-splits names; grade defaults to Unassigned | **Fixed** |
| 25 | Admission Register / Form / Letter | Admission records & documents | **Working** |
| 26 | Admission Processing Hub | Online admission portal queue | **Working** |
| 27 | Parent/Guardian Register | Guardian records | **Working** |
| **STAFF** |
| 28 | Teacher / Support Staff Profiles | Staff bio-data | **Working** |
| 29 | Service Providers / BoM | External & governance profiles | **Working** |
| 30 | Attendance Register (Teacher/Support/Learner) | Category attendance registers | **Partial** — functional daily registers; legacy hub improved |
| 31 | Timetable (AI / Teacher / Class / Exam / Rooms) | Timetable generation & views | **Partial** — term views functional |
| 32 | **Teacher Professional Documents** | Schemes, lesson plans/notes, record of work — term → multi-grade → multi learning area → save/generate; teacher name on docs | **Fixed** |
| 33 | Mark Books / Assessment Records | Via Examinations gradebook/tracking | **Working** |
| **ACADEMIC** |
| 34 | Examinations & CBC/CBE (full stack) | Curriculum-aligned exams, entry, scripts, reports, gradebook, question bank, AI copilot | **Partial** — compact horizontal nav buttons; strand alignment enforced server-side |
| 35 | Learner Daily Class Attendance Register | Daily mark + history | **Working** |
| 36 | Staff Daily Register | Staff daily mark + history | **Working** |
| **HR / FINANCE / REGISTERS / LIBRARY / COMMUNICATION** |
| 37 | HR Leave / Recruitment / Letters | HR workflows; vacancy queue in Notifications Center | **Working** |
| 38 | Finance (Fee Status, Structure, Payments, Payroll, Procurement) | Institution finance | **Working** |
| 39 | Registers & Records | ESQAC register uploads | **Working** |
| 40 | Library, Hostel & Transport | Draft workspaces | **Partial** |
| 41 | Communication → Announcements | Institution announcements | **Working** |
| 42 | Communication → SMS/Communication | Outbound messaging | **Working** — SMS provider detection fixed (Africa's Talking + Twilio) |
| 43 | Communication → Requests / Notifications Center | Institution-scoped request hub | **Fixed** |
| 44 | Parents/BOM Results / Learner Materials | Results & materials | **Working** |
| **WELFARE / SUBSCRIPTION / GOVERNANCE** |
| 45 | Welfare (Members, Contributions, Loans) | Staff welfare | **Working** |
| 46 | Subscription & Billing (SSD) | Plans & billing | **Partial** |
| 47 | Laws & Policies / Templates | Policy store & system templates | **Working** |
| **PUBLIC PORTALS** |
| 48 | Login + OTP | 6-digit OTP; role/institution/username errors do not lock account; password/OTP failures lock after 3 attempts | **Fixed** |
| 49 | **Forgot Password** | Institution code + username → OTP to registered contacts → reset | **Fixed** |
| 50 | Institution Application Portal | Submit + track; SSD notified; status in Notifications Center | **Fixed** |
| 51 | Vacancies Portal | Submit + track; institution Notifications Center | **Working** |
| 52 | Admission Portal | Submit + track; institution Notifications Center | **Working** |

---

## Critical fixes in rev110

1. **Forgot password** — Frontend simplified; backend sends OTP via registered email/SMS (`sms_email`); 6-digit codes only.
2. **Account lockout** — 3 failed password or OTP attempts; wrong role/institution/username does not increment lockout counter.
3. **Account Lockout & Recovery** — New Security sub-module with unlock / reset / keep-password APIs.
4. **Notifications Center** — Rewritten; enterprise vs institution scoping; SSD institution application review with email on approval.
5. **Registry action buttons** — Event delegation (`data-registry-action`); removed broken inline `onclick`.
6. **SMS** — `isOtpChannelConfigured` uses Africa's Talking + SendGrid/SMTP fallbacks (not Twilio-only).
7. **Learner CSV** — `full_name`-only import with auto name split; grade optional (defaults Unassigned).
8. **Dashboard bundle** — `dash-bundle-rev110-full-audit`.

---

## Dashboard AI assistant

The `/api/dashboard/assistant` copilot now includes guidance for: forgot password, OTP issues, account lockout recovery, and Notifications Center navigation.

---

## Verification

```text
Hard refresh (Ctrl+F5) → confirm bundle `dash-bundle-rev110-full-audit`
GET /api/build-info → build_stamp ui-deploy-rev110-full-audit
npm run restart (port 5002)
```

Test checklist: forgot password OTP → reset; 3 wrong passwords → lock → recover via Security; submit institution application → enterprise alert blink → Notifications Center → approve; registry VIEW/EDIT on institution and user rows; learner CSV with single `full_name` column.
