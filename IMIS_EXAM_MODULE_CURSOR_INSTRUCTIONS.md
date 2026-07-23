# IMIS Examination & Academic Submodule — Cursor Implementation Instructions
**Generated:** 2026-06-06 | **Scope:** rev238–rev242 | **Author:** Edwin Onyango-Mwendegu

---

## OVERVIEW & ARCHITECTURE CONTEXT

You are working inside an IMIS (Integrated Management Information System) that manages
CBC/CBE curriculum for Kenyan basic learning institutions. The examination engine has
**118 registered modules** across 10 groups. The core problem is:

- **3 modules** are fully working
- **40 modules** are partial (show workspace shell first; production tab needs extra click)
- **74 modules** show wrong UI (generic group scaffold via ARCHETYPE_ALIASES)
- **1 module** routes to wrong tab

### Key Files to Know
```
dashboard.js                        → renderCbcCurriculumEditor() + activateTab() — 18 legacy tabs
imis-exam-workspace-shell.js        → outer shell wrapper
imis-exam-module-renderer.js        → ARCHETYPE_ALIASES map (50+ archetypes → ~12 templates)
routeSubmodule.js                   → entry point; only exam-generation calls openLegacyPrimary
openLegacyExamTab.js                → calls renderCbcCurriculumEditor({ examTab: legacyTab })
```

### Two UI Stacks
1. **Legacy production tabs** → real CBC exam UI (exam-generation, gradebook, entry, etc.)
2. **Enterprise workspace shell** → `imis-exam-workspace-shell` + `imis-exam-module-renderer`

---

## GLOBAL FIX PATTERNS (Apply These First)

### FIX A — Convert "partial" modules (extra click) to auto-open legacy

For every module with `handler: legacy` and `openLegacyPrimary` NOT set:

```javascript
// In routeSubmodule.js, for each affected module:
// BEFORE:
case 'exam-gradebook':
  routeSubmodule({ moduleId, examTab: 'gradebook' });
  break;

// AFTER:
case 'exam-gradebook':
  openLegacyExamTab({ examTab: 'gradebook', openLegacyPrimary: true });
  break;
```

**Affected modules (40 total — set openLegacyPrimary: true for all):**

| Module ID | examTab | Legacy Handler Function |
|-----------|---------|------------------------|
| exam-curriculum-mapping | curriculum | renderCurriculumTab |
| exam-question-bank | question-bank | wireExamQuestionBankPanel |
| exam-competency-tracking | assessment-tracking | renderAssessmentTrackingTab |
| exam-scripts | exam-scripts | renderExamScriptsTab |
| exam-entry | exam-entry | renderExamEntryTab |
| exam-gradebook | gradebook | renderGradebookTab |
| exam-report-cards | assessment-reports | renderAssessmentReportsTab |
| exam-analytics | analytics | wireExamAnalyticsPanel |
| exam-ai-assistant | ai-copilot | wireExamAiCopilotPanel |
| exam-compliance | compliance | renderComplianceTab |
| exam-archives | archives | wireExamArchivePanel |
| exam-settings | settings | wireExamSettingsPanel |

**Implementation:**
```javascript
// In openLegacyExamTab.js — add openLegacyPrimary support:
function openLegacyExamTab({ examTab, openLegacyPrimary = false }) {
  renderCbcCurriculumEditor({ examTab });
  if (openLegacyPrimary) {
    // Skip workspace shell entirely — go straight to production tab
    activateTab(examTab);
  }
}
```

---

### FIX B — Context Persistence (rev238 — verify this is applied)

```javascript
// imis-exam-context-manager.js
const STORAGE_KEY = 'imis_exam_academic_context_by_inst';

function applyContext({ institutionId, academicYear, term, week, day }) {
  // 1. Write to localStorage keyed by institution
  const map = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  map[institutionId] = { academicYear, term, week, day, updatedAt: Date.now() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));

  // 2. Fire EXAM_CONTEXT_CHANGED only on manual apply
  document.dispatchEvent(new CustomEvent('EXAM_CONTEXT_CHANGED', {
    detail: { institutionId, academicYear, term, week, day }
  }));
}

function restoreContext(institutionId) {
  // Restore BEFORE render — server fills empty fields only
  const map = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  return map[institutionId] || null;
}

// On init:
const saved = restoreContext(currentInstitutionId);
if (saved) {
  populateContextFields(saved); // set dropdowns/inputs from saved values
}
// Then fetch server active_academic_year — only fill fields that are still empty
```

---

### FIX C — ARCHETYPE_ALIASES Expansion (imis-exam-module-renderer.js)

The root cause of 74 wrong-UI modules. Currently ~50 archetypes collapse to ~12 templates.
Each archetype must get its own renderer or at minimum a dedicated template.

```javascript
// BEFORE (causes wrong-ui for most modules):
const ARCHETYPE_ALIASES = {
  'registration-desk': 'planning',
  'planning-calendar': 'planning',
  'seating-map': 'planning',
  'invigilation-roster': 'planning',
  // ... all collapse to generic group template
};

// AFTER — each archetype maps to its own dedicated renderer:
const ARCHETYPE_ALIASES = {
  'registration-desk':     'registration-desk-renderer',
  'planning-calendar':     'planning-calendar-renderer',
  'seating-map':           'seating-map-renderer',
  'invigilation-roster':   'invigilation-roster-renderer',
  'scheme-builder':        'scheme-builder-renderer',
  'notes-editor':          'notes-editor-renderer',
  'resource-library':      'resource-library-renderer',
  'ranking-engine':        'ranking-engine-renderer',
  'position-engine':       'position-engine-renderer',
  'transcript-builder':    'transcript-builder-renderer',
  'certificate-generator': 'certificate-generator-renderer',
  'awards-registry':       'awards-registry-renderer',
  'appeals-queue':         'appeals-queue-renderer',
  'comm-hub':              'comm-hub-renderer',
  // ... continue for all 74 wrong-ui archetypes
};
```

---

## MODULE-BY-MODULE COMPLETE SPECIFICATION

### GROUP 1: CORE (Policy & Governance Foundation)

---

#### 1.1 Dashboard [`exam-dashboard`] ✅ WORKING
**examTab:** `dashboard` | **Archetype:** `command-centre` | **Handler:** workspace

**Workflow:** Filter by year/term/grade → Refresh KPIs → Drill workflow stage → Open target module

**Enhancement needed:**
```javascript
// Add drill-through from KPI cards to bottleneck modules:
kpiCard.addEventListener('click', (e) => {
  const targetModule = e.target.dataset.moduleId;
  routeSubmodule({ moduleId: targetModule });
});
```

---

#### 1.2 Examination Configuration [`exam-configuration`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `configuration` | **Archetype:** `policy-config` | **Handler:** workspace → should be legacy

**Problem:** Workspace policy-config scaffold shown; real settings live in legacy `settings` tab.

**Fix:**
```javascript
// routeSubmodule.js:
case 'exam-configuration':
  openLegacyExamTab({ examTab: 'settings', openLegacyPrimary: true });
  break;
```

**Functional Flow:**
1. Define session catalog (session name, dates, type: Formative/Summative/KCPE)
2. Set term weights (Term 1: 30%, Term 2: 30%, Term 3: 40%)
3. Configure CBC achievement bands (EE/ME/AE/BE ranges per grade)
4. Set promotion/graduation policy rules
5. Configure workflow security rules (who approves what)
6. **Save → Publish policy** (fires policy-published event to downstream modules)

**API:** `PUT /api/exam-engine/configuration/policy`

**Dependencies:**
- Upstream: none (foundation module)
- Downstream: exam-generation, results-processing, promotion, outcome-engine

---

#### 1.3 Curriculum Mapping [`exam-curriculum-mapping`] ⚠️ PARTIAL → FIX REQUIRED
**examTab:** `curriculum-mapping` | **Archetype:** `curriculum-editor` | **Handler:** legacy

**Fix:** `openLegacyPrimary: true` → route directly to `renderCurriculumTab`

**Functional Flow:**
1. Select Grade/Form from dropdown
2. Add Learning Area (e.g. Mathematics, Kiswahili, English)
3. Map Strands under each Learning Area
4. Link Sub-Strands under each Strand
5. Tag Competencies (Knowledge, Skills, Attitudes)
6. Tag Values and PCIs (Patriotism, Social Cohesion, etc.)
7. Run Coverage Scan → highlight unmapped areas
8. **Save curriculum map** → available to exam-generation and assessment-factory

**API:** `GET/POST /api/exam-engine/curriculum/mapping`

---

#### 1.4 Assessment Framework [`exam-assessment-framework`] ⚠️ PARTIAL
**examTab:** `assessment-framework` | **Archetype:** `framework-matrix` | **Handler:** workspace

**Functional Flow:**
1. Select assessment type (CAT / Project / Homework / Practical / End-of-Term)
2. Set weight percentages:
   - CAT: e.g. 30%
   - Project: e.g. 20%
   - End-of-Term exam: e.g. 50%
3. Link assessment blueprint per Learning Area
4. Define rubric templates
5. **Save framework** → used by exam-generation and results-processing

**API:** `PUT /api/exam-engine/framework/weights`

**Fix needed:** Connect form submit to `/api/exam-engine/framework/weights` endpoint.

---

#### 1.5 Achievement Level Engine [`exam-outcome-engine`] ✅ WORKING
**examTab:** `outcome-engine` | **Archetype:** `achievement-bands`

**Functional Flow:**
1. Configure EE/ME/AE/BE/EM ranges per grade band
2. Map competency descriptors per band
3. Set comment templates per band
4. **Save** → publish to marking, gradebook, report-cards, moderation

**Enhancement:** Surface band preview in marking modules via shared event.

---

#### 1.6 Workflow Governance Center [`exam-workflow-governance`] ⚠️ PARTIAL
**examTab:** `workflow` | **Archetype:** `governance-gates`

**Functional Flow:**
1. Define status catalog (Draft, Submitted, Under Review, Approved, Published, Archived)
2. Set gates: which roles can transition between each status pair
3. Test assessment transition (simulate flow)
4. View audit log of all transitions

**API:** `PUT /api/exam-engine/workflow/gates`

---

#### 1.7 Approval Matrix Center [`exam-approval-matrix`] ⚠️ PARTIAL
**examTab:** `approval-matrix` | **Archetype:** `approval-matrix`

**Functional Flow:**
1. For each assessment type, define approval chain:
   - Teacher → submits
   - HoD → reviews → approves/rejects
   - HOI (Head of Institution) → final sign-off
2. Set escalation timeout (e.g. 48 hours before auto-escalate)
3. Map chain per Learning Area
4. **Save matrix** → triggers workflow governance checks

**API:** `PUT /api/exam-engine/approval/matrix`

---

#### 1.8 Examination Operations Center [`exam-operations-center`] ⚠️ PARTIAL
**examTab:** `operations-center` | **Archetype:** `operations-command`

**Functional Flow:**
1. View pipeline SLA dashboard (all in-flight assessments)
2. Filter by: status / learning area / class / teacher
3. Identify bottlenecks (items exceeding SLA)
4. Escalate overdue items (notify responsible role)
5. Reassign tasks if staff unavailable

**API:** `GET /api/exam-engine/operations/pipeline`

---

#### 1.9 Academic Audit Center [`exam-academic-audit`] ❌ ROUTES-WRONG-TAB → CRITICAL FIX
**examTab:** `audit-command-center` | **Archetype:** `audit-trail` | **Handler:** workspace

**Problem:** productionTab points to generic `compliance` tab — no audit stream viewer.

**Fix Option A (preferred):** Add dedicated `audit-command-center` tab:
```javascript
// In renderCbcCurriculumEditor → activateTab:
case 'audit-command-center':
  renderAuditCommandCenterTab({ institutionId, academicYear });
  break;
```

**Fix Option B:** Embed audit stream in workspace:
```javascript
// imis-exam-module-renderer.js — audit-trail archetype:
renderAuditTrailWorkspace({
  apiEndpoint: '/api/exam-engine/audit',
  institutionId,
  filters: ['actor', 'module', 'date-range', 'mutation-type']
});
```

**Functional Flow:**
1. Select audit scope: institution / county / national
2. Filter by: actor, module, date range, mutation type (create/update/delete/approve)
3. View mutation stream with full before/after diff
4. Flag suspicious mutations for compliance review
5. Export compliance report (PDF/CSV)

**API:** `GET /api/exam-engine/audit?institutionId=&fromDate=&toDate=&actor=`

---

#### 1.10 Dashboard Integration Center [`exam-dashboard-integration`] ❌ WRONG-UI
**examTab:** `dashboard-integration` | **Archetype:** `integration-hub`

**Fix:**
```javascript
// Implement dedicated integration hub renderer
renderIntegrationHub({
  connections: ['main-dashboard', 'academic-analytics', 'operations-center'],
  eventBus: examEventBus
});
```

**API:** `GET/PUT /api/exam-engine/dashboard-integration/config`

---

#### 1.11 Settings Center [`exam-settings`] ⚠️ PARTIAL → FIX REQUIRED
**examTab:** `settings` | **Handler:** legacy

**Fix:** `openLegacyPrimary: true` → route directly to `wireExamSettingsPanel`

**Functional Flow:**
1. Institution-level exam settings (paper size, watermark, serial format)
2. Notification preferences
3. Portal access settings (parent/learner portals)
4. Integration tokens management

---

### GROUP 2: PLANNING (Registration → Administration Pipeline)

**Workflow position:** Registration → Planning → Timetable → Rooms → Invigilation → Administration

---

#### 2.1 Examination Registration [`exam-registration`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `exam-registration` | **Archetype:** `registration-desk`

**Problem:** `registration-desk` resolves to generic `planning` renderer.

**Fix — Create dedicated renderer:**
```javascript
// imis-exam-module-renderer.js:
case 'registration-desk-renderer':
  return renderExamRegistrationDesk({
    institutionId,
    academicYear,
    term,
    apiBase: '/api/exam-engine/exam-registration'
  });
```

**Functional Flow:**
1. Open Registration Period (set from/to dates)
2. Select eligible learners by grade/stream/class
3. Register learners for specific exam sessions
4. Handle special cases (absentees, transfers, repeats)
5. Generate Registration Report
6. Close registration → trigger exam-planning

**API:** `POST /api/exam-engine/exam-registration/open` | `POST .../register-learner`

---

#### 2.2 Examination Planning [`exam-planning`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `exam-planning` | **Archetype:** `planning-calendar`

**Functional Flow:**
1. Load registered learner counts from exam-registration
2. Map subjects to exam slots on planning calendar
3. Assign invigilators per session (pre-plan)
4. Identify resource conflicts (rooms, staff)
5. Generate examination timetable draft
6. Submit for HOI approval

**API:** `GET/POST /api/exam-engine/exam-planning/calendar`

---

#### 2.3 Timetabling Center [`exam-timetabling`] ⚠️ PARTIAL (external redirect)
**examTab:** `timetabling` | **Archetype:** `schedule-grid` | **Handler:** external

**Problem:** External redirect to `timetable-hub` — leaves exam engine shell.

**Fix:**
```javascript
// Pass academic context on deep-link:
const timetableUrl = `/timetable-hub?context=${encodeURIComponent(JSON.stringify({
  institutionId, academicYear, term, moduleReturn: 'exam-timetabling'
}))}`;
window.open(timetableUrl, '_blank'); // or embed in iframe
```

**Functional Flow:**
1. Import exam-planning calendar slots
2. Auto-generate conflict-free timetable (constraint solver)
3. Manual drag-drop adjustments
4. Preview learner timetable view
5. Publish timetable → notify learners/parents/teachers

---

#### 2.4 Room & Seating Management [`exam-room-seating`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `room-seating` | **Archetype:** `seating-map`

**Functional Flow:**
1. Load available rooms from institution registry
2. Set room capacity for exams (may differ from class capacity)
3. Auto-assign learners to rooms (alphabetical / random / special needs first)
4. Visual seating map editor (drag-drop seats)
5. Generate seating plan PDF per room
6. Print learner admit cards with room/seat assignment

**API:** `GET /api/exam-engine/room-seating/rooms` | `POST .../assign`

---

#### 2.5 Invigilation Management [`exam-invigilation`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `invigilation` | **Archetype:** `invigilation-roster`

**Functional Flow:**
1. Load teaching staff list
2. Assign chief invigilator per exam hall
3. Assign assistant invigilators (min 1 per 30 learners)
4. Set invigilation rules (no teacher invigilates own class)
5. Generate invigilation roster
6. Send invigilation duty notifications

**API:** `GET /api/exam-engine/invigilation/staff` | `POST .../assign-roster`

---

#### 2.6 Examination Administration [`exam-administration`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `exam-administration` | **Archetype:** `administration-checklist`

**Functional Flow:**
1. Pre-exam checklist: papers printed / sealed / distributed
2. Day-of-exam: confirm invigilation coverage
3. Record incidents (missing papers, suspected malpractice, medical emergencies)
4. Post-exam: seal and collect scripts
5. Script handover log (chain of custody)
6. Close administration → trigger exam-scripts

**API:** `POST /api/exam-engine/exam-administration/checklist`

---

### GROUP 3: CONTENT (Curriculum → Paper Generation)

**Workflow position:** Curriculum mapping → Framework → Factory → Question bank → Paper generation

---

#### 3.1 Assessment Factory [`exam-assessment-factory`] ⚠️ PARTIAL
**examTab:** `assessment-factory` | **Archetype:** `artifact-factory`

**16 CBC Artifact Types:**
1. Homework Sheet
2. CAT Paper
3. Assignment
4. Project Brief
5. Practical Assessment Form
6. Oral Assessment Form
7. Observation Checklist
8. Portfolio Evidence Form
9. Holiday Work Sheet
10. Scheme of Work
11. Lesson Plan
12. Teacher Notes
13. Learner Notes
14. Reference Materials
15. Marking Scheme
16. Assessment Report Template

**Functional Flow:**
1. Select artifact types (1–16 checkboxes)
2. Set parameters: Grade, Learning Area, Strand, Term, Week
3. **Factory Generate** → POST to `/api/exam-engine/factory/generate`
4. Preview generated artifacts
5. Persist versions (linked to digital-library)
6. Download/print batch

**Fix:** Complete artifact persistence → link to `exam-digital-library`
```javascript
// After generation:
const artifacts = await factoryGenerate(params);
await persistArtifacts(artifacts); // POST to digital-library API
notifyModule('exam-digital-library', { newArtifacts: artifacts.map(a => a.id) });
```

---

#### 3.2 Examination Generation [`exam-generation`] ✅ WORKING
**examTab:** `exam-generation` | **Archetype:** `paper-generation` | **Handler:** legacy

**Functional Flow:**
1. Select exam session profile (links to configuration)
2. Map learning areas and strands to include
3. Set paper structure (sections, question types, marks distribution)
4. Auto-generate questions from question-bank
5. Manual question override/swap
6. Apply watermark + serial number
7. Export PDF (print-ready)

**Enhancement:** Remove redundant workspace hop — already uses `openLegacyPrimary`.

---

#### 3.3 Question Bank [`exam-question-bank`] ⚠️ PARTIAL → FIX REQUIRED
**examTab:** `question-bank` | **Handler:** legacy

**Fix:** `openLegacyPrimary: true` → `wireExamQuestionBankPanel`

**Functional Flow:**
1. Create question item (type: MCQ / Short Answer / Essay / Practical)
2. Tag: Learning Area → Strand → Sub-Strand → Competency
3. Tag difficulty level (Easy / Medium / Hard) and cognitive level (Knowledge/Application/Analysis)
4. Submit for moderation → HoD reviews → Approves/Rejects with comments
5. Approved items become available for exam-generation
6. Exposure control: flag items used > N times for retirement

**API:** `POST /api/exam-engine/question-bank/item` | `PUT .../moderate`

---

#### 3.4 Assessment Bank [`exam-assessment-bank`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `assessment-bank` | **Archetype:** `assessment-repository`

**Functional Flow:**
1. Browse past assessments by year/term/grade/LA
2. Filter by type (CAT, Exam, Project, etc.)
3. Clone existing assessment for new term
4. Tag and categorize assessments
5. Version control (draft → approved → archived)

**API:** `GET /api/exam-engine/assessment-bank/list` | `POST .../clone`

---

#### 3.5 Marking Scheme Center [`exam-marking-scheme`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `marking-scheme` | **Archetype:** `scheme-builder`

**Functional Flow:**
1. Link to generated exam paper (select paper ID)
2. For each question: enter expected answer + mark allocation
3. Set tolerance rules (alternative answers, partial marks)
4. Add examiner notes
5. HoD review → approve scheme
6. Publish scheme → available to marking-center

**API:** `POST /api/exam-engine/marking-scheme/create` | `PUT .../approve`

---

#### 3.6 Teacher Notes Center [`exam-teacher-notes`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `teacher-notes` | **Archetype:** `notes-editor`

**Functional Flow:**
1. Select Grade / Learning Area / Strand / Week
2. Create/edit teacher notes (rich text editor)
3. Attach supporting resources (images, PDFs)
4. Version history
5. Share with specific teachers or all LA teachers
6. Link to digital-library

**API:** `POST /api/exam-engine/teacher-notes/create`

---

#### 3.7 Learner Notes Center [`exam-learner-notes`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `learner-notes` | **Archetype:** `notes-editor`

**Functional Flow:**
1. Select Grade / Learning Area / Topic
2. Create learner-facing notes (simplified language)
3. Include visual aids, examples, practice questions
4. Publish to learner portal
5. Track learner engagement (views, downloads)

**API:** `POST /api/exam-engine/learner-notes/create` | `GET .../engagement`

---

#### 3.8 Reference Materials Center [`exam-reference-materials`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `reference-materials` | **Archetype:** `resource-library`

**Functional Flow:**
1. Upload reference documents (PDF, DOCX, images)
2. Tag by: Grade, Learning Area, Topic, Type
3. Search/filter reference materials
4. Set access permissions (teachers only / all staff / learners)
5. Version management (supersede old versions)

**API:** `POST /api/exam-engine/reference-materials/upload` | `GET .../search`

---

#### 3.9 Digital Content Library [`exam-digital-library`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `digital-library` | **Archetype:** `resource-library`

**Functional Flow:**
1. Central repository for all generated artifacts from assessment-factory
2. Browse by type, grade, term, subject
3. Preview content inline
4. Download / print on demand
5. Usage analytics (most accessed content)
6. Archive outdated content

**API:** `GET /api/exam-engine/digital-library/list` | `GET .../content/:id`

---

### GROUP 4: ASSESSMENT TYPES (Continuous Assessment Lifecycle)

**Workflow position:** Homework/CAT/Project/Practical → Continuous → CBC center → Competency tracking

---

#### 4.1 Homework Management [`exam-homework`] ⚠️ PARTIAL
**Functional Flow:**
1. Define HW task: title, Learning Area, strand, due date, marks
2. Assign to class(es)
3. Collect marks (batch entry grid)
4. Auto-calculate % and band
5. Roll marks to continuous assessment aggregate
6. Generate HW completion report

---

#### 4.2 Holiday Work Management [`exam-holiday-work`] ⚠️ PARTIAL
**Functional Flow:**
1. Create holiday work brief (assignment during holiday period)
2. Assign to grade/class
3. Set submission deadline (first day back)
4. Mark on return (individual/batch)
5. Roll to continuous assessment

---

#### 4.3 Assignment Management [`exam-assignment`] ⚠️ PARTIAL
**Functional Flow:**
1. Create assignment with rubric
2. Assign to individual learner or class
3. Set submission mode (physical / digital upload)
4. Grade using rubric
5. Add teacher feedback
6. Roll marks to assessment aggregate

---

#### 4.4 Project Management [`exam-project`] ⚠️ PARTIAL
**Functional Flow:**
1. Define project: title, learning area, duration, group/individual
2. Set milestones and checkpoints
3. Record checkpoint scores
4. Final project presentation scoring
5. Group contribution weighting (for group projects)
6. Roll final score to assessment aggregate

---

#### 4.5 Practical Assessment Management [`exam-practical`] ⚠️ PARTIAL
**Functional Flow:**
1. Create practical task (lab experiment, field exercise, etc.)
2. Set up practical marking checklist
3. Record scores per checklist item during practical
4. Calculate total practical score
5. Roll to assessment aggregate

---

#### 4.6 Oral Assessment Management [`exam-oral`] ⚠️ PARTIAL
**Functional Flow:**
1. Create oral assessment task (reading aloud, recitation, interview, etc.)
2. Set oral marking criteria
3. Schedule learner oral slots
4. Record performance scores per criterion
5. Teacher comments
6. Roll to assessment aggregate

---

#### 4.7 Observation Assessment Management [`exam-observation`] ⚠️ PARTIAL
**Functional Flow:**
1. Create observation checklist (CBC values, PCIs, attitudes)
2. Assign to class for ongoing observation period
3. Record observations per learner per indicator
4. Aggregate observation scores
5. Generate observation report

---

#### 4.8 Portfolio Assessment Management [`exam-portfolio`] ⚠️ PARTIAL
**Functional Flow:**
1. Create portfolio requirement list per learner
2. Learner submits portfolio items (physical receipts / digital uploads)
3. Teacher reviews and rates each portfolio item
4. Calculate portfolio score
5. Link to report card and learner profile

---

#### 4.9 Continuous Assessment Management [`exam-continuous`] ⚠️ PARTIAL
**Functional Flow:**
1. Aggregate all assessment type marks (HW + Assignment + Project + Practical + Oral + Observation)
2. Apply weighting from assessment-framework
3. Calculate Continuous Assessment Total (CAT score)
4. Lock CAT score (requires HoD approval to unlock for correction)
5. Forward to results-processing

---

#### 4.10 CBC Assessment Center [`exam-cbc-center`] ⚠️ PARTIAL
**Functional Flow:**
1. View CBC assessment overview per learner per Learning Area
2. See breakdown by strand and sub-strand
3. Review competency evidence
4. Teacher CBC comments per Learning Area
5. Submit CBC report for term

---

#### 4.11 Competency Tracking Center [`exam-competency-tracking`] ⚠️ PARTIAL → FIX REQUIRED
**examTab:** `competency-tracking` | **Handler:** legacy

**Fix:** `openLegacyPrimary: true` → `renderAssessmentTrackingTab`

**Functional Flow:**
1. Select learner → view competency progress timeline
2. Track: Exceeds Expectation (EE) / Meets Expectation (ME) / Approaches Expectation (AE) / Below Expectation (BE)
3. Identify competency gaps
4. Link to intervention-management
5. Export competency transcript

---

### GROUP 5: PROCESSING (Attendance → Results)

**Workflow position:** Attendance → Scripts → Mark Entry → Marking → Moderation → Verification → Results

---

#### 5.1 Attendance During Exams [`exam-attendance`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Load registered learners per exam session per room
2. Mark attendance: Present / Absent / Late / Sick
3. Record reason for absence
4. Generate absentee report for potential special exam consideration
5. Lock attendance before marking starts

**API:** `POST /api/exam-engine/exam-attendance/record`

---

#### 5.2 Exam Scripts Center [`exam-scripts`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `renderExamScriptsTab`

**Functional Flow:**
1. Receive scripts from examination administration (chain of custody)
2. Count and verify scripts vs. attendance register
3. Assign anonymous serial numbers (blind marking)
4. Sort/batch scripts per marker
5. Log script distribution
6. After marking: collect and archive scripts

---

#### 5.3 Script Security Center [`exam-script-security`] ❌ WRONG-UI → FIX REQUIRED
**examTab:** `script-security` | **Archetype:** `security-monitor`

**Functional Flow:**
1. Seal verification log (tamper evidence)
2. CCTV/surveillance incident log
3. Malpractice incident recording (with offender details and nature of offence)
4. Script missing/damaged report
5. Escalation to exam board

**API:** `POST /api/exam-engine/script-security/incident`

---

#### 5.4 Mark Entry Center [`exam-entry`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `renderExamEntryTab`

**Functional Flow:**
1. Create mark batch (link to exam session + script batch)
2. Grid entry: one row per learner, columns per question/section
3. Real-time validation: flag out-of-range marks
4. Double-entry verification (two clerks enter independently, system flags discrepancies)
5. Lock batch for moderation

---

#### 5.5 Marking Center [`exam-marking`] ⚠️ PARTIAL
**Functional Flow:**
1. Assign marker to script batch
2. Load marking scheme (from marking-scheme-center)
3. Marker scores each criterion per script
4. System applies rubric and calculates total
5. Flag statistical outliers (scores ± 2SD from class mean)
6. Submit queue to moderation

**API:** `POST /api/exam-engine/marking/score`

---

#### 5.6 Moderation Center [`exam-moderation`] ⚠️ PARTIAL
**Functional Flow:**
1. Pull marking queue from marking-center
2. Reviewer checks outlier scripts
3. Apply corrections with justification (logged)
4. Statistical moderation (adjust class set if systemic marking error found)
5. Moderator recommendations report
6. Approve batch → forward to verification

**API:** `PUT /api/exam-engine/moderation/correct`

---

#### 5.7 Verification Center [`exam-verification`] ⚠️ PARTIAL
**Functional Flow:**
1. Cross-check moderated marks (arithmetic re-check)
2. Confirm CBC achievement bands are correctly assigned
3. Principal/HOI review dashboard
4. Flag any remaining discrepancies for resolution
5. Approve verification → release to results-processing

**API:** `PUT /api/exam-engine/verification/approve`

---

#### 5.8 Results Processing Center [`exam-results-processing`] ⚠️ PARTIAL
**Functional Flow:**
1. Run processing job: aggregate all verified marks
2. Calculate subject means, class means, grade means
3. Apply CBC achievement band calculations
4. Generate preliminary results report
5. HOI final approval
6. Release results to: gradebook / report-cards / parent portal / learner portal

**API:** `POST /api/exam-engine/results-processing/run`

---

### GROUP 6: RESULTS (Gradebook → Communication)

**Workflow position:** Gradebook → Ranking → Report Cards → Promotion → Graduation → Communication

---

#### 6.1 Gradebook Center [`exam-gradebook`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `renderGradebookTab`

**Functional Flow:**
1. Load class gradebook: rows = learners, columns = subjects/LAs
2. Show term marks + CBC bands per cell
3. Drill into learner for full assessment breakdown
4. Calculate class totals and averages
5. Print class summary report

---

#### 6.2 Ranking Engine [`exam-ranking`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Select scope: class / stream / grade / whole school
2. Select ranking basis: total marks / mean score / CBC performance
3. Generate ranking list with tie-breaking rules
4. Display merit list
5. Export ranking PDF for notice board / assembly

**API:** `POST /api/exam-engine/ranking/generate`

---

#### 6.3 Position Engine [`exam-position`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Calculate position per learner within class/stream/grade
2. Handle ties (same position, next position skipped)
3. Show position movement (vs previous term)
4. Feed position to report cards and parent portal

**API:** `POST /api/exam-engine/position/calculate`

---

#### 6.4 Report Card Engine [`exam-report-cards`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `renderAssessmentReportsTab`

**Functional Flow:**
1. Select term and class
2. Generate CBC report card per learner:
   - Subject marks + achievement bands
   - Competency descriptors per LA
   - Teacher comments
   - Class teacher general remarks
   - HOI signature field
3. Batch PDF generation
4. Queue for print (→ print-management)
5. Push to parent portal

---

#### 6.5 Transcript Engine [`exam-transcripts`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Select learner
2. Generate cumulative academic transcript (all years at institution)
3. Show: all subjects, all terms, marks, CBC bands, positions
4. HOI digital signature
5. Official school stamp/seal
6. Export as secure PDF with verification code

**API:** `POST /api/exam-engine/transcripts/generate`

---

#### 6.6 Promotion Engine [`exam-promotion`] ⚠️ PARTIAL
**Functional Flow:**
1. Load eligibility list (based on results-processing output)
2. Apply promotion criteria from configuration (pass mark, attendance %, CBC band minimums)
3. Record decision per learner: Promoted / Retained / Referred
4. Principal review and approval
5. Export promotion list for next grade enrollment
6. Feed decisions to graduation engine (for Grade 6 / Grade 9)

---

#### 6.7 Graduation Engine [`exam-graduation`] ⚠️ PARTIAL
**Functional Flow:**
1. Load Grade 6 / Grade 9 / Grade 12 completers
2. Verify graduation requirements (all CBCs met, attendance, fees clearance)
3. Record graduation eligibility
4. Trigger certificate generation
5. Trigger transcript generation
6. Export graduation register

---

#### 6.8 Certificate Engine [`exam-certificates`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Select graduation batch
2. Load certificate template (institution letterhead)
3. Auto-populate: learner name, grade completed, achievement summary, date
4. HOI signature field
5. Batch PDF generation + unique serial number per certificate
6. Print management queue

**API:** `POST /api/exam-engine/certificates/generate`

---

#### 6.9 Awards Engine [`exam-awards`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Define award categories (Academic Excellence, Best in Subject, Most Improved, etc.)
2. Set award criteria (e.g. position 1–3 in grade, EE in all LAs)
3. System auto-nominates qualifying learners from results data
4. HOI confirms awards
5. Generate award certificates
6. Announce at assembly (notification to parent portal)

---

#### 6.10 Appeals & Remarking Center [`exam-appeals`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Parent/learner submits appeal (via portal or physical form)
2. Institution receives and logs appeal
3. Retrieve script for remarking
4. Independent marker re-marks
5. Moderation panel reviews original vs. appeal mark
6. Decision: uphold original / revise mark
7. Notify parent of outcome
8. Update gradebook if mark changes

**API:** `POST /api/exam-engine/appeals/submit` | `PUT .../decision`

---

#### 6.11–6.13 Communication Centers [`exam-parent-comm`, `exam-learner-comm`, `exam-teacher-comm`] ❌ WRONG-UI

All three share `comm-hub` archetype. Each needs its own dedicated renderer.

**Parent Communication Flow:**
1. Trigger events: results released, report card ready, position published
2. SMS/Email/WhatsApp notification to parent
3. Portal link to view report card
4. Opt-in/out management

**Learner Communication Flow:**
1. Assessment reminders (upcoming CAT/exam)
2. Results notifications
3. Feedback on submitted work

**Teacher Communication Flow:**
1. Marking deadlines
2. Moderation meeting schedule
3. Results approval requests

**API:** `POST /api/exam-engine/[parent|learner|teacher]-comm/send`

---

### GROUP 7: ANALYTICS (Institution → National Rollups)

---

#### 7.1 Academic Analytics Center [`exam-analytics`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `wireExamAnalyticsPanel`

**Functional Flow:**
1. Select filters: year, term, grade, learning area
2. Load performance trends (line chart: terms over years)
3. Identify weak learning areas (heatmap: LA vs. grade vs. band distribution)
4. Learner cohort analysis
5. Teacher performance correlation
6. Export analytics report

---

#### 7.2 CBC Analytics Center [`exam-cbc-analytics`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. CBC-specific analytics: EE/ME/AE/BE/EM distribution per Learning Area
2. Strand-level performance breakdown
3. Competency achievement rates
4. PCI and Values tracking trends
5. Institution vs. county vs. national benchmarks

---

#### 7.3 Competency Analytics Center [`exam-competency-analytics`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Competency achievement rates by grade/LA
2. Gap analysis: which competencies have highest BE/AE rates
3. Teacher-level competency coverage rates
4. Learner competency progress timelines

---

#### 7.4 Institutional Analytics Center [`exam-institutional-analytics`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Institution KPI dashboard: enrollment, attendance, assessment completion, CBC compliance
2. Year-on-year comparison
3. Staff performance metrics
4. Resource utilization

---

#### 7.5 County Analytics Center [`exam-county-analytics`] ⚠️ PARTIAL
**Functional Flow:**
1. Aggregate institution KPIs to county level
2. County ranking by mean score / CBC compliance rate
3. Institution comparison within county
4. Feed to national analytics

---

#### 7.6 National Analytics Center [`exam-national-analytics`] ⚠️ PARTIAL
**Functional Flow:**
1. Aggregate county data to national level
2. National CBC implementation dashboard
3. County comparison
4. Export MoE (Ministry of Education) reports

---

### GROUP 8: AI (Intelligence & Automation)

---

#### 8.1 AI Academic Intelligence Center [`exam-ai-assistant`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `wireExamAiCopilotPanel`

**Functional Flow:**
1. Conversational AI copilot for exam staff
2. Natural language queries: "Show me learners at risk in Mathematics Grade 6"
3. AI-generated insights from analytics data
4. Suggested interventions based on performance patterns

---

#### 8.2 AI Exam Generator [`exam-ai-exam-generator`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Input: Grade, Learning Area, Strand, Difficulty, Paper type, Marks total
2. AI generates exam questions from question-bank + curriculum map
3. Human review: accept / modify / reject each question
4. Auto-format into paper structure
5. Export → exam-generation pipeline

**API:** `POST /api/exam-engine/ai-exam-generator/generate`

---

#### 8.3 AI Marking Assistant [`exam-ai-marking`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Load scripts (scanned PDFs or digital submissions)
2. AI reads handwriting / typed responses
3. AI scores against marking scheme
4. Confidence score per item (high confidence = auto-accept, low = human review)
5. Human override interface
6. Submit to marking-center

---

#### 8.4 AI Moderation Assistant [`exam-ai-moderation`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Load moderation queue from marking-center
2. AI detects statistical outliers automatically
3. AI flags potential marking inconsistencies
4. Suggests corrections with justification
5. Human moderator reviews AI suggestions
6. Accept / reject AI recommendations

---

#### 8.5 AI Performance Predictor [`exam-ai-predictor`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Select cohort (class / grade)
2. AI analyses historical performance + current continuous assessment
3. Predicts end-of-term performance per learner
4. Generates "at-risk" list
5. Links to intervention-management for flagged learners

---

#### 8.6 AI Risk Learner Detector [`exam-ai-risk`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Continuously monitors: attendance, submission rates, mark trends
2. Flags learners showing risk patterns (3+ consecutive drops, chronic absence)
3. Alert to class teacher + HOD + HOI
4. Risk severity levels: Low / Medium / High / Critical
5. Auto-create intervention plan draft

---

#### 8.7 AI Comment Generator [`exam-ai-comments`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Load learner CBC performance data
2. AI generates personalized report card comments per Learning Area
3. Comments reference specific strengths and improvement areas
4. Teacher reviews and edits comments
5. Approve → populate report card

---

#### 8.8 AI Report Writer [`exam-ai-report-writer`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Select report type (term report / annual report / CBC compliance report)
2. AI aggregates relevant data
3. AI drafts narrative report
4. HOI reviews and edits
5. Export as formatted PDF/DOCX

---

### GROUP 9: COMPLIANCE (Audit → Integration)

---

#### 9.1 Compliance Center [`exam-compliance`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `renderComplianceTab`

**Functional Flow:**
1. CBC compliance checklist (per MoE guidelines)
2. Assessment calendar compliance (all required assessments done on schedule)
3. Marking scheme compliance (all exams have approved schemes)
4. Report card release compliance (within mandated dates)
5. Generate compliance certificate

---

#### 9.2 Audit Center [`exam-audit-center`] ⚠️ PARTIAL
**Functional Flow:**
1. Full mutation audit trail (all creates/updates/deletes/approvals in exam engine)
2. Filter by actor, module, date range
3. Before/after diff viewer
4. Export audit log (PDF/CSV)
5. Non-repudiation report for exam board

---

#### 9.3 Archives Center [`exam-archives`] ⚠️ PARTIAL → FIX REQUIRED
**Fix:** `openLegacyPrimary: true` → `wireExamArchivePanel`

**Functional Flow:**
1. Archive completed exam sessions (after results published)
2. Browse archived papers, mark sheets, gradebooks by year
3. Retrieve archived items for appeals or audit
4. Export archived data for external archiving

---

#### 9.4 Recovery Center [`exam-recovery`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Recover deleted/corrupted exam data
2. Point-in-time recovery selection
3. Selective recovery (recover specific learner marks, not entire session)
4. Recovery log (who recovered what, when)

---

#### 9.5 Backup Center [`exam-backup`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Schedule automated backups (daily/weekly)
2. Manual backup trigger
3. Backup status dashboard (last successful, size, location)
4. Verify backup integrity
5. Off-site backup configuration

---

#### 9.6 API Center [`exam-api-center`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. API key management (generate, rotate, revoke)
2. API usage analytics (calls per endpoint, error rates)
3. Webhook configuration (results-published, report-card-ready)
4. Integration health monitoring
5. API documentation viewer

---

#### 9.7 Mobile Assessment Center [`exam-mobile`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Configure mobile app access for teachers
2. Set which modules are mobile-enabled (mark entry, attendance, etc.)
3. Sync settings (online/offline toggle)
4. Push notification configuration
5. Mobile session management

---

#### 9.8 Offline Assessment Center [`exam-offline`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Enable offline mode for specific modules
2. Configure sync schedule (auto-sync on network restore)
3. Conflict resolution rules (server wins / client wins / manual)
4. Offline session log
5. Pending sync queue viewer

---

#### 9.9 Integration Center [`exam-integration`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Configure external integrations (MoE NEMIS, KNEC, SMS gateways, email providers)
2. Integration health checks
3. Data mapping configuration (field mapping to external systems)
4. Sync log (successes/failures)
5. Manual sync trigger

---

#### 9.10 Security Center [`exam-security-center`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Role-based access control for exam engine (who can access which modules)
2. Two-factor authentication settings
3. Session management (active sessions, force logout)
4. IP whitelist/blacklist for exam access
5. Security incident log
6. Password policy settings

---

#### 9.11 Notifications Center [`exam-notifications`] ⚠️ PARTIAL (external redirect)
**Problem:** Redirects to `communication-announcements` — leaves exam engine shell.

**Fix:** Embed exam-scoped notification view:
```javascript
// Pass context on redirect:
redirectWithContext('communication-announcements', {
  scope: 'exam-engine',
  moduleReturn: 'exam-notifications',
  institutionId, academicYear, term
});
```

---

### GROUP 10: EXTENDED (Profiles & Workspaces)

**Workflow position:** Calendar → Profiles → Teacher/HOD/Principal/Parent/Learner workspaces

---

#### 10.1 Academic Calendar Integration [`exam-academic-calendar`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Sync exam dates with institutional academic calendar
2. Block out public holidays from exam scheduling
3. View exam timetable overlaid on academic calendar
4. Conflict detection (exam scheduled during holiday/event)
5. Export exam calendar (iCal format)

---

#### 10.2 Learner Academic Profile Engine [`exam-learner-profile`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Comprehensive learner academic profile:
   - All assessment results (all years at institution)
   - CBC competency achievement timeline
   - Attendance record
   - Behavioral/disciplinary notes (HOI only)
   - Intervention history
2. Print learner academic profile PDF
3. Feed to transcript-engine

---

#### 10.3 Teacher Assessment Workbench [`exam-teacher-workbench`] ❌ WRONG-UI → FIX REQUIRED
**Functional Flow:**
1. Teacher's personal dashboard: all pending tasks (marking, moderation, approvals)
2. Quick mark entry for own classes
3. CBC observation entry
4. Comment writing interface
5. Resource access (question bank, marking schemes, notes)
6. Performance summary for own classes

---

*(Additional Extended modules: HOD Workbench, Principal Workbench, Parent Engagement Portal, Learner Assessment Portal, Peer Assessment Center, Self Assessment Center, Exposure Control Center, Parent Engagement Engine, Learner Engagement Engine — follow same pattern: implement dedicated renderer + wire /api/exam-engine/[module-id] endpoint)*

---

## IMPLEMENTATION PRIORITY ROADMAP

### Sprint 1 — Critical Routing Fixes (1–2 days)
1. Apply FIX A (openLegacyPrimary) to all 12 partial/legacy modules
2. Fix Academic Audit Center routing (routes-wrong-tab)
3. Fix context persistence per FIX B (verify rev238 is complete)

### Sprint 2 — Planning Group (3–4 days)
4. Exam Registration — dedicated renderer + API wiring
5. Exam Planning — dedicated renderer + API wiring
6. Room & Seating Management — dedicated renderer + API wiring
7. Invigilation Management — dedicated renderer + API wiring
8. Exam Administration — dedicated renderer + API wiring

### Sprint 3 — Processing Group (3–4 days)
9. Exam Attendance — dedicated renderer + API wiring
10. Script Security Center — dedicated renderer + API wiring
11. Marking Center — complete backend integration
12. Moderation Center — complete backend integration
13. Verification Center — complete backend integration
14. Results Processing Center — complete backend integration

### Sprint 4 — Results Group (3–4 days)
15. Ranking Engine, Position Engine
16. Transcript Engine, Certificate Engine, Awards Engine
17. Appeals & Remarking Center
18. All 3 Communication Centers

### Sprint 5 — Content & Assessment Types (2–3 days)
19. Assessment Factory — complete 16-artifact persistence
20. Assessment Bank, Marking Scheme Center
21. Remaining assessment type modules (connect to spec endpoints)

### Sprint 6 — Analytics & AI (4–5 days)
22. CBC Analytics, Competency Analytics, Institutional Analytics
23. AI Exam Generator, AI Marking, AI Moderation, AI Predictor
24. AI Risk Detector, AI Comment Generator, AI Report Writer

### Sprint 7 — Compliance & Extended (2–3 days)
25. Recovery, Backup, API Center, Security Center, Integration Center
26. Extended profile/workbench modules

---

## ARCHETYPE_ALIASES MASTER MAP (imis-exam-module-renderer.js)

```javascript
// Replace entire ARCHETYPE_ALIASES with this expanded map:
const ARCHETYPE_ALIASES = {
  // Core
  'command-centre':          'command-centre-renderer',       // ✅ working
  'policy-config':           'policy-config-renderer',
  'curriculum-editor':       'curriculum-editor-renderer',
  'framework-matrix':        'framework-matrix-renderer',
  'achievement-bands':       'achievement-bands-renderer',    // ✅ working
  'governance-gates':        'governance-gates-renderer',
  'approval-matrix':         'approval-matrix-renderer',
  'operations-command':      'operations-command-renderer',
  'audit-trail':             'audit-trail-renderer',
  'integration-hub':         'integration-hub-renderer',

  // Planning
  'registration-desk':       'registration-desk-renderer',
  'planning-calendar':       'planning-calendar-renderer',
  'schedule-grid':           'schedule-grid-renderer',
  'seating-map':             'seating-map-renderer',
  'invigilation-roster':     'invigilation-roster-renderer',
  'administration-checklist':'administration-checklist-renderer',

  // Content
  'artifact-factory':        'artifact-factory-renderer',
  'paper-generation':        'paper-generation-renderer',     // ✅ working
  'item-repository':         'item-repository-renderer',
  'assessment-repository':   'assessment-repository-renderer',
  'scheme-builder':          'scheme-builder-renderer',
  'notes-editor':            'notes-editor-renderer',
  'resource-library':        'resource-library-renderer',

  // Assessment Types
  'assessment-type-homework':    'homework-renderer',
  'assessment-type-assignment':  'assignment-renderer',
  'assessment-type-project':     'project-renderer',
  'assessment-type-practical':   'practical-renderer',
  'assessment-type-oral':        'oral-renderer',
  'assessment-type-observation': 'observation-renderer',
  'assessment-type-portfolio':   'portfolio-renderer',
  'assessment-type-continuous':  'continuous-renderer',
  'cbc-assessment-hub':          'cbc-assessment-renderer',
  'competency-tracker':          'competency-tracker-renderer',

  // Processing
  'attendance-roster':       'attendance-roster-renderer',
  'script-inventory':        'script-inventory-renderer',
  'security-monitor':        'security-monitor-renderer',
  'mark-capture':            'mark-capture-renderer',
  'marking-queue':           'marking-queue-renderer',
  'moderation-queue':        'moderation-queue-renderer',
  'verification-checklist':  'verification-checklist-renderer',
  'results-engine':          'results-engine-renderer',

  // Results
  'gradebook-matrix':        'gradebook-matrix-renderer',
  'ranking-engine':          'ranking-engine-renderer',
  'position-engine':         'position-engine-renderer',
  'report-builder':          'report-builder-renderer',
  'transcript-builder':      'transcript-builder-renderer',
  'promotion-decisions':     'promotion-decisions-renderer',
  'graduation-decisions':    'graduation-decisions-renderer',
  'certificate-generator':   'certificate-generator-renderer',
  'awards-registry':         'awards-registry-renderer',
  'appeals-queue':           'appeals-queue-renderer',
  'comm-hub':                'comm-hub-renderer',

  // Analytics
  'analytics-dashboard':     'analytics-dashboard-renderer',
  'cbc-analytics':           'cbc-analytics-renderer',
  'competency-analytics':    'competency-analytics-renderer',
  'institutional-analytics': 'institutional-analytics-renderer',
  'rollup-analytics':        'rollup-analytics-renderer',

  // AI
  'ai-assistant':            'ai-assistant-renderer',
  'ai-paper-assist':         'ai-paper-assist-renderer',
  'ai-marking-assist':       'ai-marking-assist-renderer',
  'ai-moderation-assist':    'ai-moderation-assist-renderer',
  'ai-predictor':            'ai-predictor-renderer',
  'ai-risk-detector':        'ai-risk-detector-renderer',
  'ai-comment-gen':          'ai-comment-gen-renderer',
  'ai-report-gen':           'ai-report-gen-renderer',

  // Compliance
  'compliance-checklist':    'compliance-checklist-renderer',
  'archive-browser':         'archive-browser-renderer',
  'recovery-console':        'recovery-console-renderer',
  'backup-console':          'backup-console-renderer',
  'api-console':             'api-console-renderer',
  'mobile-config':           'mobile-config-renderer',
  'offline-config':          'offline-config-renderer',
  'integration-console':     'integration-console-renderer',
  'security-console':        'security-console-renderer',

  // Extended
  'calendar-sync':           'calendar-sync-renderer',
  'learner-profile':         'learner-profile-renderer',
  'teacher-workbench':       'teacher-workbench-renderer',
};
```

---

## API ENDPOINT REFERENCE (All 118 Modules)

```
Base: /api/exam-engine/

# Core
GET/PUT  configuration/policy
GET/POST curriculum/mapping
GET/PUT  framework/weights
GET/PUT  outcome-engine/bands
GET/PUT  workflow/gates
GET/PUT  approval/matrix
GET      operations/pipeline
GET      audit
GET/PUT  dashboard-integration/config
GET/PUT  settings

# Planning
GET/POST exam-registration/open
POST     exam-registration/register-learner
GET/POST exam-planning/calendar
GET/POST timetabling/schedule
GET/POST room-seating/rooms
POST     room-seating/assign
GET/POST invigilation/staff
POST     invigilation/assign-roster
POST     exam-administration/checklist

# Content
POST     factory/generate
POST     question-bank/item
PUT      question-bank/moderate
GET      assessment-bank/list
POST     assessment-bank/clone
POST     marking-scheme/create
PUT      marking-scheme/approve
POST     teacher-notes/create
POST     learner-notes/create
POST     reference-materials/upload
GET      reference-materials/search
GET      digital-library/list
GET      digital-library/content/:id

# Assessment Types
POST     homework/assign
POST     holiday-work/create
POST     assignment/create
POST     project/create
POST     practical/create
POST     oral/create
POST     observation/record
POST     portfolio/submit
GET/POST continuous-assessment/aggregate
GET/POST cbc-center/overview
GET      competency-tracking/learner/:id

# Processing
POST     exam-attendance/record
GET      exam-scripts/batch
POST     script-security/incident
POST     exam-entry/batch
POST     marking/score
PUT      moderation/correct
PUT      verification/approve
POST     results-processing/run

# Results
POST     ranking/generate
POST     position/calculate
POST     transcripts/generate
POST     certificates/generate
POST     awards/nominate
POST     appeals/submit
PUT      appeals/decision
POST     parent-comm/send
POST     learner-comm/send
POST     teacher-comm/send

# Analytics
GET      analytics/trends
GET      cbc-analytics/bands
GET      competency-analytics/rates
GET      institutional-analytics/kpi
GET      county-analytics/aggregate
GET      national-analytics/rollup

# AI
POST     ai-exam-generator/generate
POST     ai-marking/score
POST     ai-moderation/suggest
POST     ai-predictor/predict
POST     ai-risk/detect
POST     ai-comments/generate
POST     ai-report-writer/draft

# Compliance
GET      compliance/checklist
GET      audit-center/log
GET/POST archives/list
POST     recovery/restore
GET/POST backup/schedule
GET/POST api-center/keys
GET/PUT  mobile-assessment/config
GET/PUT  offline-assessment/config
GET/PUT  integration/config
GET/PUT  security-center/roles
```

---

## ENTERPRISE ENFORCEMENT LAYER (MANDATORY — rev242)

All exam and academic submodules MUST comply:

- **NO generic UI scaffolds** — every submodule needs Dedicated Renderer/Workspace/Operations/Workflow/Analytics/Audit/AI/Reporting/Archive/Recovery/Integration centers
- Every module independently functional (full CRUD+Approve+Audit+Archive+Recover+Report+Analyze)
- Every module **20+ flows** minimum across: Functional, Governance, Workflow, Analytics, AI, Audit, Recovery, Security flow categories
- **Event-driven architecture** mandatory — publish/subscribe events per module via `IMIS_EXAM_EVENT_BUS`
- **Dependency validation engine**: dependencies, requiredData, requiredApprovals, requiredWorkflows, requiredStatuses (`IMIS_EXAM_ENTERPRISE_LAYER.validateDependencies`)
- **Lifecycle management**: Draft→Pending Review→Under Review→Approved→Rejected→Published→Executed→Completed→Archived→Recovered (visible in UI)
- **Workspace standardization**: Operations, Workflow, Analytics, AI, Audit, Archive, Recovery panels in every module
- Real-time sync with Dashboard/Analytics/Notification/Audit/Archive/AI/Workflow/Security engines
- **Dashboard integration**: `kpis()`, `analytics()`, `events()`, `alerts()`, `risks()`, `notifications()` via `createDashboardHooks()`
- No island modules — integrate with Academic/Examination/Analytics/AI/Communication/Workflow/Security/Archive/Audit engines

### Implementation files (rev242)

| File | Role |
|------|------|
| `public/js/imis-exam-enterprise-layer.js` | Enforcement: dependency validation, lifecycle, event bus contracts, dashboard hooks |
| `public/js/imis-exam-dedicated-renderers.js` | Dedicated renderer per archetype (108 keys) |
| `public/js/imis-exam-academic-engine-registry.js` | Academic submodules registry (39 modules) |
| `public/js/imis-exam-module-specs.js` | Enterprise fields wired via `enrichWithEnterprise()` |
| `routes/exam-engine.js` | Module health stub endpoints |

---

*End of Cursor Instructions | rev242 | IMIS Examination & Academic Submodule*
*Edwin Onyango-Mwendegu Enterprise Limited — Super System Developer*
