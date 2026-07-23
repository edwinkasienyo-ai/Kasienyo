# IMIS Examination & Assessment Engine — Master Specification

**Version:** ENTERPRISE COMPLETE  
**Bundle:** `rev229-exam-assessment-engine`  
**Status:** Canonical academic core specification

---

## 1. Core Principle

The Examination & Assessment Engine is the **Academic Core Engine** of IMIS.

No academic activity shall exist outside this engine.

Everything related to:

- Examinations
- Assessments
- Homework
- Holiday Work
- Projects
- Practicals
- Oral Assessments
- Competency Assessments
- CBC Evaluations
- Learner Progress
- Learner Growth
- Promotion
- Graduation
- Analytics
- Academic Reports
- Report Cards
- Transcripts

must **originate, process, track, approve, publish, archive, analyze and report** through this engine.

---

## 2. Assessment Outcome Framework

### 2.1 Primary Achievement Levels (CBC)

| Code | Label |
|------|-------|
| EE | Exceeding Expectation |
| ME | Meeting Expectation |
| AE | Approaching Expectation |
| BE | Below Expectation |
| EM | Emerging |
| NA | Not Assessed |
| ABS | Absent |
| INC | Incomplete |
| EX | Exempted |
| TR | Transferred |
| DC | Deceased |

### 2.2 Achievement Level Configuration

Institution administrators configure percentage ranges:

| Level | Example Range |
|-------|---------------|
| EE | 80–100 |
| ME | 65–79 |
| AE | 50–64 |
| BE | 30–49 |
| EM | 0–29 |

Ranges are **institution-configurable** via `GET/PUT /api/exam-engine/achievement-levels`.

### 2.3 Grade Framework

Support: A, A-, B+, B, B-, C+, C, C-, D+, D, D-, E — plus institution custom grades.

### 2.4 Points Framework

- Grade Points
- CBC Achievement Points
- Promotion Points
- Weighted Points

All institution-configurable.

---

## 3. Expanded Examination Sessions

### Head Start
School Readiness · Baseline Assessment · Head Start Assessment · Diagnostic Assessment · Placement Assessment · Entry Behaviour Assessment

### Daily
Daily Classwork · Daily Assignment · Daily Oral Work · Daily Practical · Daily Observation

### Homework
Daily Homework · Weekend Homework · Holiday Homework · Research Homework · Remedial Homework

### Weekly
Weekly Test · Weekly Quiz · Weekly Competency Check

### Monthly
Monthly Assessment · Monthly Evaluation

### CATS
CAT 1 · CAT 2 · CAT 3 · CAT 4 · CAT 5

### Midterm
Midterm Exam · Midterm Assessment

### End Term
End Term Exam · End Term Assessment

### Annual
End Year Exam · Promotion Exam · Graduation Assessment

### CBC
Competency Assessment · Portfolio Assessment · Observation Schedule · Performance Task · Project Assessment · Practical Assessment · Peer Assessment · Self Assessment · Teacher Assessment

### Projects
Individual Project · Group Project · Community Project · Research Project · Innovation Project

### Practicals
Science Practical · ICT Practical · Agriculture Practical · Art Practical · Music Practical · Technical Practical

### Oral
Speech Assessment · Reading Assessment · Listening Assessment · Debate Assessment · Presentation Assessment

### Holiday
Holiday Assignment · Holiday Project · Holiday Research

### Revision
Revision Test · Revision Exam · Mock Revision

### Joint
Joint Exam · Cluster Exam · Zonal Exam · Sub County Exam · County Exam · Regional Exam · National Joint Exam

### External
KPSEA · KJSEA · KNEC · Olympiads · External Certification

### Special
Special Needs Assessment · Talent Assessment · Sports Assessment · Music Assessment · Drama Assessment · Leadership Assessment · Behaviour Assessment · Values Assessment

### Custom
Institution Defined Assessment · Teacher Defined Assessment · Custom Assessment

Catalog exposed via `GET /api/exam-engine/sessions`.

---

## 4. Examination Module Structure

| Submodule | Purpose |
|-----------|---------|
| Dashboard | KPIs, live charts, quick actions |
| Examination Configuration | Institution assessment policy |
| Curriculum Mapping | Strands, sub-strands, learning areas |
| Assessment Framework | Session types, weighting, policies |
| Assessment Outcome Engine | EE/ME/AE/BE/EM ranges, grade points |
| Achievement Tracking | Learner band progression |
| Competency Tracking | CBC competency evidence |
| Examination Planning | Timetable, allocation |
| Examination Generation | 11-step wizard |
| Question Bank | Item bank, moderation, versioning |
| Assessment Bank | Rubrics, observation schedules |
| Homework Management | Daily/weekend/holiday homework |
| Holiday Work Management | Holiday assignments & projects |
| Project Management | Individual/group projects |
| Practical Assessments | Lab & technical practicals |
| Oral Assessments | Speech, reading, presentation |
| Continuous Assessments | CATs, classwork, observation |
| Exam Processing | Batch processing pipeline |
| Exam Entry | Marks capture, serial/QR resolve |
| Exam Scripts | Script printing & reprint audit |
| Marking Center | Marking workflow |
| Moderation Center | Moderation & approval |
| Gradebook Center | Aggregated results |
| CBC Assessment Center | Competency rubrics & portfolios |
| Promotion Engine | Promote/retain/conditional |
| Graduation Engine | Eligibility, certificates |
| Performance Analytics | Institution & learner analytics |
| Academic Intelligence Center | AI insights & predictions |
| Report Generation Center | Report orchestration |
| Report Card Engine | CBC & academic report cards |
| Transcript Engine | Transcript generation |
| Examination Compliance | Regulatory compliance |
| Examination Archives | Historical archive |
| AI Examination Assistant | AI copilot for exams |
| Settings | Module settings |

Navigation group: **Examinations & Academic** (`system-cbc-editor`).

---

## 5. Exam Generation Wizard (11 Steps)

| Step | Name |
|------|------|
| 1 | Assessment Profile |
| 2 | Curriculum Mapping |
| 3 | Blueprint |
| 4 | Question Sources |
| 5 | Question Types |
| 6 | Difficulty Allocation |
| 7 | Mark Allocation |
| 8 | Approval Workflow |
| 9 | Preview |
| 10 | Generate |
| 11 | Publish |

Shell navigable in `imis-exam-engine.js`; production generation remains in legacy `renderExamGenerationTab`.

---

## 6. Question Types

Multiple Choice · Short Answer · Long Answer · Essay · True False · Matching · Fill Blank · Composition · Summary · Letter Writing · Practical · Project · Observation · Rubric · Portfolio · Drawing · Diagram · Audio · Video · Programming · Spreadsheet · Research · File Upload · AI Assessment

---

## 7. Question Bank

Question Categories · Difficulty · Tags · Ownership · Approval · Versioning · Moderation · Analytics · Performance · History · Usage Tracking · AI Generated Questions

---

## 8. Exam Security

Serial Number · Barcode · QR Code · Watermark · Institution Logo · Version Number · Security Hash · Generated By · Generated Date · Generated Time · Audit Trail · Tamper Detection

---

## 9. Print Center

Preview · Print · Batch Print · Mass Print · Secure Print · Reprint · Archive Print

### Print Modes
Per Learner · Per Stream · Per Grade · Per Subject · Per Learning Area · Per Institution · Per Teacher · Per Department

### Download Modes
PDF · Word · Excel · HTML · ZIP · Encrypted PDF · Teacher Copy · Learner Copy · Archive Copy · Moderation Copy · Marking Copy

---

## 10. Result Processing Engine

Raw Marks · Converted Marks · Weighted Marks · Grades · Points · Achievement Levels · Competencies · Values · PCIs · Mean Scores · Ranks · Positions · Remarks

---

## 11. CBC Assessment Engine

Learning Areas · Strands · Sub-Strands · Competencies · Values · PCIs · Learning Outcomes · Evidence Records · Observations · Rubrics · Portfolios · Competency Tracking

---

## 12. Promotion Engine

Promoted · Retained · Transferred · Graduated · Conditional Promotion · Automatic Promotion · Manual Promotion · Bulk Promotion · Promotion Appeals · Promotion Audit

---

## 13. Graduation Engine

Graduation Eligibility · Graduation Approval · Graduation Reports · Graduation Certificates · Graduation Archives

---

## 14. Report Card Engine

CBC Report Card · Academic Report Card · Progress Report · Transcript · Promotion Report · Graduation Report · Learner Profile · Portfolio Report

---

## 15. Academic Analytics Engine

Learner · Grade · Stream · Teacher · Subject · Institution · County · National · Competency · Values · PCI · Promotion · Graduation · Attendance Correlation · Finance Correlation · Discipline Correlation

---

## 16. AI Academic Intelligence

AI Exam Generator · AI Homework Generator · AI Project Generator · AI Rubric Generator · AI Marking Assistant · AI Moderation Assistant · AI Analytics · AI Risk Detection · AI Performance Prediction · AI Promotion Prediction · AI Dropout Prediction · AI Parent Comments · AI Teacher Remarks · AI Report Writer

---

## 17. Dashboard Integration

All dashboards consume data from this engine:

- Enterprise Dashboard
- MOE Dashboard
- TSC Dashboard
- Institution Dashboard
- Teacher Dashboard
- Parent Dashboard
- HR Dashboard
- Finance Dashboard
- BOM Dashboard

The engine feeds:

- KPI Cards
- Live Charts
- Performance Trends
- Competency Trends
- Promotion Trends
- Graduation Trends
- Subject Analytics
- Attendance Correlations
- Risk Alerts
- AI Insights

Primary API: `GET /api/exam-engine/overview` (tenant-scoped).

---

## 18. Audit Requirement

Every examination action must generate:

- User ID
- Institution ID
- Timestamp
- IP Address
- Device
- Action
- Old Value
- New Value
- Approval History
- Workflow Status

No examination transaction shall occur without audit logging (`activity_logs` + `audit_logs`).

Helper: `examEngineAuditLog()` in `src/app.js`; client hook in `imis-exam-engine.js`.

---

## 19. Final Rule

No examination, assessment, project, homework, holiday work, competency evaluation, report card, transcript, promotion decision, graduation decision, learner ranking, learner analytics, CBC evaluation, AI academic analysis, or academic report shall exist **outside** this Examination & Assessment Engine.

This engine is the **single source of truth** for all academic operations throughout IMIS.

---

## 20. Implementation Map (rev229)

| Asset | Role |
|-------|------|
| `public/js/imis-exam-engine.js` | Hub dashboard, wizard shell, outcome config, submodule routers |
| `public/dashboard.js` | Sidebar submodules, `renderCbcCurriculumEditor` delegation |
| `src/app.js` | `/api/exam-engine/*` tenant-scoped endpoints |
| `EXAMINATION-ENGINE-COMPLIANCE-REPORT.md` | Honest completion audit |
