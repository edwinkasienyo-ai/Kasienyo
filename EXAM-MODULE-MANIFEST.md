# EXAM-MODULE-MANIFEST

Generated: 2026-06-15T21:03:07.790Z
Revision: rev297

## Curriculum catalog (KICD-aligned CBC Kenya)

| Metric | Count |
|--------|------:|
| Learning areas | 65 |
| Strands | 214 |
| Sub-strands / entries | 5230 |
| CBC levels | 5 |

### All learning areas

- Advanced English
- Agriculture
- Arabic
- Aviation Technology
- Biology
- Building and Construction
- Business Studies
- Chemistry
- Christian Religious Education Activities
- Christian Religious Education/ Islamic Religious Education/Hindu Religious Education
- Community Service Learning
- Computer Studies
- Creative Activities
- Creative Arts
- Creative Arts and Sports
- Drawing and Design
- Electrical Technology
- English
- English Language Activities
- English Number
- Environmental Activities
- Fasihi ya Kiswahili
- Fine Arts
- French
- General Science
- Geography
- German
- History and Citizenship
- Home Science
- Indigenous Language
- Indigenous Language Activities
- Integrated Science
- Kiswahili Kipevu/Kenya Sign Language
- Kiswahili Language Activities/Kenya Sign Language Activities
- Kiswahili/KSL
- Kiswahili/Kenya Sign Language
- Language Activities
- Literature in English
- Mandarin
- Mandarin Chinese
- Marine and Fisheries Technology
- Mathematical Activities
- Mathematics
- Mathematics/Advanced Mathematics
- Media Technology
- Metal Technology
- Music and Dance
- Pastoral Instruction Programme
- Pastoral/Religious Instruction Programme
- Pastoral/Religious Instructional Program
- Physical Education
- Physical Education (C)
- Physics
- Power Mechanics
- Pre-Technical Studies
- Psychomotor Activities
- Religious Activities
- Religious Education
- Religious Education (CRE, HRE, IRE)
- Science & Technology
- Sign Language
- Social Studies
- Sports and Recreation
- Theatre and Film
- Wood Technology

## Submodule wiring

| Engine | Submodules | Demo seed endpoint |
|--------|----------:|-------------------|
| Examination & Assessment (`system-cbc-editor`) | 111 | `POST /api/exam-engine/demo-data` |
| Academic Engine (`system-academic-engine`) | 41 | `POST /api/exam-engine/demo-data` |
| **Total** | **152** | `POST /api/exam-engine/demo-data/seed-all` |

## Focus groups — Examination & Assessment

### core
- Dashboard (`dashboard`)
- Examination Configuration (`configuration`)
- Achievement Level Engine (`outcome-engine`)
- Workflow Governance Center (`workflow`)
- Approval Matrix Center (`approval-matrix`)
- Settings Center (`settings`)

### plan
- Examination Planning (`exam-planning`)
- Examination Registration (`exam-registration`)
- Room & Seating Management (`room-seating`)
- Invigilation Management (`invigilation`)
- Examination Administration (`exam-administration`)

### generate
- Assessment Factory (`assessment-factory`)
- Document Generation Engine (`document-generation`)
- AI Exam Generator (`ai-exam-generator`)

### upload-entry
- Mark Entry Center (`exam-entry`)
- Marking Center (`marking`)
- Moderation Center (`moderation`)
- Verification Center (`verification`)
- Attendance During Exams (`exam-attendance`)

### exam-generation
- Examination Generation (`exam-generation`)
- Live Exam Generation (`digital-exam`)

### printed-exams
- Print Management Center (`print-management`)
- Exam Scripts Center (`exam-scripts`)
- Script Security Center (`script-security`)

### exam-session
- Examination Configuration (`configuration`)
- Assessment Framework (`assessment-framework`)

### process
- Results Processing Center (`results-processing`)

### exam-database
- Examination Operations Center (`operations-center`)
- Enterprise Search Engine (`enterprise-search`)
- Archives Center (`archives`)

### curriculum
- Curriculum Mapping (`curriculum-mapping`)
- Question Bank (`question-bank`)
- Assessment Bank (`assessment-bank`)
- Marking Scheme Center (`marking-scheme`)

### content
- Assessment Factory (`assessment-factory`)
- Question Bank (`question-bank`)
- Assessment Bank (`assessment-bank`)
- Marking Scheme Center (`marking-scheme`)
- Homework Management (`homework`)
- Holiday Work Management (`holiday-work`)
- Assignment Management (`assignment-mgmt`)
- Project Management (`project-mgmt`)
- Practical Assessment Management (`practical-mgmt`)
- Oral Assessment Management (`oral-mgmt`)
- Observation Assessment Management (`observation-mgmt`)
- Portfolio Assessment Management (`portfolio-mgmt`)
- Continuous Assessment Management (`continuous-assessment`)
- CBC Assessment Center (`cbc-center`)
- Competency Tracking Center (`competency-tracking`)

### results
- Gradebook Center (`gradebook`)
- Ranking Engine (`ranking`)
- Position Engine (`position`)
- Report Card Engine (`report-cards`)
- Transcript Engine (`transcripts`)
- Promotion Engine (`promotion`)
- Graduation Engine (`graduation`)
- Certificate Engine (`certificates`)
- Awards Engine (`awards`)
- Appeals & Remarking Center (`appeals`)
- Parent Communication Center (`parent-comm`)
- Learner Communication Center (`learner-comm`)
- Teacher Communication Center (`teacher-comm`)

### analytics
- Examination Analytics Center (`analytics`)
- Examination CBC Analytics (`cbc-analytics`)
- Examination Competency Analytics (`competency-analytics`)
- Institutional Analytics Center (`institutional-analytics`)
- County Analytics Center (`county-analytics`)
- National Analytics Center (`national-analytics`)

### operations
- Workflow Orchestration Engine (`workflow-orchestration`)
- Assessment Lifecycle Engine (`assessment-lifecycle`)
- Competency Evidence Engine (`competency-evidence`)
- Intervention Management Engine (`intervention-management`)
- Learner Growth Engine (`learner-growth`)
- Report Template Engine (`report-templates`)
- Document Generation Engine (`document-generation`)
- Print Management Center (`print-management`)
- Enterprise Search Engine (`enterprise-search`)
- Data Quality Engine (`data-quality`)

### ai
- AI Academic Intelligence Center (`ai-assistant`)
- AI Exam Generator (`ai-exam-generator`)
- AI Marking Assistant (`ai-marking`)
- AI Moderation Assistant (`ai-moderation`)
- AI Performance Predictor (`ai-predictor`)
- AI Risk Learner Detector (`ai-risk`)
- AI Comment Generator (`ai-comments`)
- AI Report Writer (`ai-report-writer`)

### compliance
- Compliance Center (`compliance`)
- Examination Audit Center (`audit-center`)
- Archives Center (`archives`)
- Recovery Center (`recovery`)
- Backup Center (`backup-center`)
- API Center (`api-center`)
- Mobile Assessment Center (`mobile-assessment`)
- Offline Assessment Center (`offline-assessment`)
- Integration Center (`integration`)
- Security Center (`security-center`)
- Notifications Center (`notifications`)

### extended
- Teacher Assessment Workbench (`teacher-workbench`)
- HOD Assessment Management (`hod-assessment`)
- Principal Academic Oversight (`principal-oversight`)
- Parent Academic Engagement (`parent-engagement`)
- Learner Academic Workspace (`learner-workspace`)
- National Benchmarking Engine (`national-benchmarking`)
- Academic Risk Management Engine (`risk-management`)
- Examination Disaster Recovery (`disaster-recovery`)

### enterprise
- Assessment Factory Marketplace (`marketplace`)
- Exam Version Control (`version-control`)
- Assessment Dependency Engine (`dependency-engine`)
- Smart Paper Balancing (`paper-balancing`)
- Question Exposure Control (`exposure-control`)
- Learner Response Analytics (`response-analytics`)
- Item Analysis Engine (`item-analysis`)
- Exam Quality Assurance Engine (`quality-assurance`)
- Exam Security Classification (`security-classification`)
- Assessment Collaboration Engine (`collaboration`)
- Question Randomization Engine (`randomization`)
- Academic Intervention Engine (`intervention`)
- Comment Bank Engine (`comment-bank`)
- Examination Event Bus (`event-bus`)

## Focus groups — Academic Engine

### curriculum-editor
- Curriculum Management (`curriculum-management`)
- Learning Areas (`learning-areas`)
- Strands (`strands`)
- Sub-Strands (`sub-strands`)
- Competencies (`competencies`)
- Values (`values`)
- PCIs (`pcis`)
- Curriculum Coverage (`curriculum-coverage`)

### teaching
- Schemes of Work (`schemes-of-work`)
- Lesson Plans (`lesson-plans`)
- Teaching Resources (`teaching-resources`)
- Teacher Notes (`academic-teacher-notes`)
- Learner Notes (`academic-learner-notes`)
- Reference Materials (`academic-reference-materials`)
- Academic Digital Library (`academic-digital-library`)

### operations
- Academic Dashboard (`academic-dashboard`)
- Class Management (`class-management`)
- Subject Allocation (`subject-allocation`)
- Class Timetabling (`academic-timetabling`)
- Academic Calendar (`academic-calendar-mgmt`)

### learner
- Learner Academic Profiles (`academic-learner-profiles`)
- Academic Enrollment (`academic-enrollment`)
- Academic Attendance (`academic-attendance`)
- Lesson Attendance (`academic-lesson-attendance`)
- Lesson Clock In/Out (`academic-lesson-clock`)
- Progress Tracking (`academic-progress-tracking`)
- Academic Interventions (`academic-interventions`)

### analytics
- Academic Analytics Center (`academic-analytics-center`)
- Academic CBC Analytics (`academic-cbc-analytics`)
- Academic Competency Analytics (`academic-competency-analytics`)
- Academic Performance Reports (`academic-performance-reports`)

### ai
- Academic AI Assistant (`academic-ai-assistant`)
- AI Lesson Planner (`academic-ai-lesson-planner`)
- AI Competency Insights (`academic-ai-competency-insights`)
- Academic AI Risk Detector (`academic-ai-risk-detector`)

### governance
- Academic Governance Center (`academic-governance`)
- Academic Approval Matrix (`academic-approval-matrix`)
- Academic Audit Center (`academic-audit-center`)
- Academic Compliance (`academic-compliance`)
- Academic Archive (`academic-archive`)
- Academic Recovery (`academic-recovery`)

## Demo record counts

- Per submodule: **1** readable Published demo record (via Load demo data button)
- Batch seed-all: **152** records across all submodules
- Curriculum catalog seed: **5230** mapping + curriculum entries

## API endpoints

- `GET /api/cbc/curriculum/catalog` — full KICD-aligned curriculum
- `GET /api/cbc/curriculum/catalog/summary` — counts and learning areas
- `POST /api/cbc/curriculum/catalog/seed` — seed institution mappings + entries
- `POST /api/exam-engine/demo-data` — seed single submodule
- `POST /api/exam-engine/demo-data/seed-all` — seed all submodules
- `GET /api/exam-engine/demo-data/preview` — readable demo preview
- `POST /api/academic/exams/allocate-serials` — QR + serial per learner
- `POST /api/academic/exams/auto-generate` — exam generation (existing, preserved)

## Assets reused

- `QuestionBank/Pre-Technical-Studies/` — strand structure
- `src/config/cbcLibrary.js` — Social Studies + Pre-Technical JSS
- `public/js/imis-exam-*.js` — workspace hub, engine, registries
- Legacy production tabs preserved: exam-generation, exam-entry, exam-database, gradebook

## Catalog data file

`data/kicd-cbc-curriculum-catalog.json`