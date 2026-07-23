# IMIS Basic Education — Module Registry

**Build:** `dash-bundle-rev115-hosting-ready`  
**Port:** `5002`  
**Last updated:** May 2026

This registry lists every dashboard module group, parent module, sub-module, key sections, visibility rules, and operational role. Public portals (login, institution application, vacancies, admission) are included at the end.

---

## Visibility legend

| Role | Meaning |
|------|---------|
| **SSD** | Super System Developer only |
| **Institution** | Institution-scoped users (HOI, Admin, teachers, etc.) |
| **All authenticated** | Any logged-in dashboard user with module grant |
| **Public** | No dashboard login required (may require portal account) |

---

## 1. ADMINISTRATION

| Module | Sub-modules / sections | Role |
|--------|------------------------|------|
| **Enterprise Dashboard** | KPI tiles, analytics donuts (learners, staff, finance, performance), live alerts | SSD (full enterprise); SSD may pick institution context |
| **Institution Dashboard** | Institution KPIs, attendance snapshot, pending admission/vacancy flashes, finance summary | Institution users; SSD when institution selected |
| **Control Centre** | Enterprise Dashboard shortcut, Institution Dashboard shortcut, Live Monitoring, AI Monitoring, Notifications, KPI Monitoring, Server Monitoring, API Monitoring, Analytics Center | SSD |

---

## 2. Security Management (SSD)

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Security & Audit** | Authentication & Sessions, Authorization & Permissions, Encryption & Device Tracking, Threat Detection, Audit Logs, Session Monitoring, Fraud Detection, Intrusion Detection, Login & Failed Login Logs, IP & Device Fingerprinting | SSD |
| **AI Intelligence Centre** | AI Copilot, Predictive Analytics, Heatmaps, Forecasting, Comparative Analytics, AI Recommendations, AI Settings | SSD |
| **Cloud & API Systems** | API Management, OpenAI APIs, M-Pesa APIs, SMS APIs, Email APIs, Backup Systems, Cloud Sync, API Token Generation | SSD |
| **Archives & Recovery** | Recycle Bin / Restore, Historical Archives, Deleted Records, Permanent Delete Logs, Backup Restoration | SSD |

**Deployment security stack (recommended production):**

```
Users → Cloudflare Enterprise Protection → WAF + DDoS + Bot Protection
     → Nginx Reverse Proxy → Load Balancer → Dockerized Node.js (PM2 Cluster)
     → Private Internal Network → MySQL (+ encrypted backups & replication)
```

---

## 3. Institution and User Registration

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Registration & Institutions** | Institution Registration (SSD), SSD/SD Registration (SSD), HOI/Admin Registration (SSD), User Registration, Institutions & Users Registry, Institution Upgrade (SSD), Institution Uploads (SSD), Institution Approval Workflow (SSD), Access Control (Module Rights) | SSD for institution lifecycle; institutions see own users in registry only |

---

## 4. ADMISSION

| Module | Sub-modules / sections | Role |
|--------|------------------------|------|
| **Admission & Learners** | Learners Registration (bio-data), Admission Register, Admission Form, Admission Letter, Admission Processing Hub (online requests), Parent/Guardian Register | Institution; processes public admission portal submissions |

**Public — Admission Portal** (`/admission-portal.html`):

- Type of Application: **New** → Grade (PP1–Grade 12, Form 3/4) + parent details  
- **Transfer** → prior school, county, assessment no., UPI, prior admission no., reason  
- Submit → institution email/SMS + dashboard red alert  
- Track by Reference ID + email  

---

## 5. Staff Management

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Staff Profiles** | Teacher Profile, Support Staff Profile, Service Providers, Board of Management | Institution |
| **Attendance Register** | Teacher Attendance, Support Staff Attendance, Learner Attendance (legacy) | Institution |
| **Timetable** | AI Timetable Generation, Teacher/Class/Exam timetables, Room Allocation, Clash Detection | Institution |
| **Teacher Professional Documents** | Professional Documents, Schemes of Work, Lesson Plans/Notes, Record of Work, Mark Books, Assessment Records, Teacher Timetable | Institution |

---

## 6. Academic

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Examinations & CBC/CBE** | Exam Generation, Exam Entry, Exam Scripts, Assessment Reports, Progress Reports, Gradebook, Assessment Tracking, Analytics, Archives (+ SSD-only: Curriculum, Portal Insights, Compliance, Lifecycle, AI Copilot, Templates, Question Bank, Settings) | Institution (9 sub-modules gated per user); SSD sees all |
| **Learner Daily Class Attendance Register** | Daily Mark Register (date/time, grade/form, stream, learner list, present/absent/sick, mark all, class teacher comment), Register History (print/download) | Institution — feeds Institution Dashboard attendance |
| **Staff Daily Register** | Daily Mark Register, Register History | Institution |

---

## 7. Human Resource Management

| Module | Sub-modules | Role |
|--------|-------------|------|
| **HR Management** | Leave management workspace | Institution |
| **HR Recruitment** | Vacancy request review (from public vacancies portal), applicant tracking | Institution |
| **Institutional Letters** | Letter generation and templates | Institution |

---

## 8. Finance

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Finance** | Fee Status, Fee Structure, Fee Payments, Payroll, Salary Advances, Procurement | Institution |

---

## 9. Institution Register

| Module | Register types (select + upload) | Role |
|--------|----------------------------------|------|
| **Registers & Records** | Registration certificate; Books of accounts; Movable/immovable assets register; Admissions register; Parents register; Visitors book; Daily learner attendance registers; Learner progress reports; Transfers/drop-out/completion register; Title deed / land allotment; Disciplinary register; Instructional materials inventory; Syllabi; Approved textbooks list; Other ESQAC records | Institution |

---

## 10. Library, Hostels & Transport

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Library, Hostel & Transport** | Digital Library, Barcode Tracking, Borrowing Engine, Bed Allocation, Hostel Attendance, Dormitory Management, Route Management, Bus Allocation, Fuel Monitoring | Institution |

---

## 11. Communication

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Communication** | Announcements, SMS/Communication, **Requests / Communication** (institution applications, vacancy & admission queues — flashes red on dashboard), Parents/BOM Results, Learner Materials | Institution; Requests hub shows SSD-wide institution apps |

---

## 12. Welfare

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Welfare** | Welfare Members, Welfare Contributions, Welfare Loans | Institution |

---

## 13. Subscription & Billing (SSD)

| Module | Sub-modules | Role |
|--------|-------------|------|
| **Subscription & Billing** | Free / Premium / Enterprise plans, Institution Billing, Renewal Management | SSD |

---

## 14. Governance

| Module | Role |
|--------|------|
| **Laws & Policies** | Institution policy document store |

---

## Public portals (right index on login page)

| Portal | Post-login workflow | Role |
|--------|---------------------|------|
| **Institution Application** | Application type, institution level (Primary, JSS, SSS, International, Comprehensive), description → review → submit → status (Submitted / SSD response) | Public account after email/password login |
| **Vacancies** | Institution picker, category-driven fields (TSC, job type, learning areas + ALL), document uploads, submit → tracking number; **Track Applications** by ID or tracking no. + email | Public applicant account |
| **Admission Portal** | New/Transfer application, grade or transfer fields, submit, track status | Public (email-based tracking) |
| **Login** | Portal role, Institution ID (when required), username, password, OTP (hidden until requested — sent to phone/email only) | All dashboard users |
| **Forgot password / username** | Recovery flows | Public |

### Login error messages (exact)

- Wrong portal role  
- Wrong username  
- Wrong institution ID  
- Wrong password  
- Wrong OTP  

---

## API endpoints for request queues

| Endpoint | Purpose |
|----------|---------|
| `GET /api/institution-applications?status=SUBMITTED` | SSD institution application queue |
| `GET /api/vacancy-requests?status=SUBMITTED` | Institution vacancy queue |
| `GET /api/admission/online-requests?status=PENDING` | Online admission queue |
| `POST /api/public/vacancies/status` | Track by `request_id` **or** `tracking_number` + email |

---

## Multi-tenant rules

1. Institution Dashboard data is **never** visible across institutions.  
2. SSD sees enterprise-wide views and selects institution when drilling down.  
3. Uploads use secured `/api/secure-uploads/` (not public static `/uploads`).  
4. Deleted registers follow Recycle Bin retention policy before permanent purge.

---

## Verification checklist

After deploy, hard-refresh (`Ctrl+F5`) and confirm `/api/build-info` matches `ui-deploy-rev111-exam-access`. Exercise each sidebar group, open sub-module tiles, and run one create/read action per portal.

### Examination sub-module keys (Access Control)

| Sub-module | Module key |
|------------|------------|
| Exam Generation | `exam-generation` |
| Exam Entry | `exam-entry` |
| Exam Scripts | `exam-scripts` |
| Assessment Reports | `assessment-reports` |
| Progress Reports | `progress-reports` |
| Gradebook | `gradebook` |
| Assessment Tracking | `assessment-tracking` |
| Analytics | `exam-analytics` |
| Archives | `exam-archives` |

**Visibility:** No sidebar module appears until explicitly granted (deny-by-default). Super System Developer bypasses all gates. Super System Developer accounts cannot be deleted (frontend + API).
