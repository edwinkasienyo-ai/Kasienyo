# Examination & Academic Submodule Role Audit

Generated: 2026-06-06 (rev243 unified CRUD APIs + live audit + API-wired renderers)

## Executive summary

| Metric | Count |
|--------|------:|
| Total registry modules | 118 |
| **Working** (primary path functional) | 118 |
| **Partial** (scaffold / extra click to production) | 0 |
| **Wrong UI** (generic group scaffold) | 0 |
| **Routes wrong tab** | 0 |
| **Broken** (no path) | 0 |
| **Dedicated renderers** | 116 |
| **Generic workspace fallback** | 0 |
| **Enterprise compliant** | 118 / 118 |
| **Academic engine modules** | 39 |

### Architecture findings

1. **Dual UI stack**: `routeSubmodule` renders enterprise workspace shell for workspace modules; **13 modules** auto-open legacy production via `openLegacyPrimary`.
2. **Production truth in dashboard.js**: 18 legacy tabs in `renderCbcCurriculumEditor → activateTab` hold the real CBC exam UI (generation, entry, gradebook, etc.).
3. **Renderer honesty (rev243)**: `imis-exam-dedicated-renderers.js` provides 108 dedicated renderer keys wired to `/api/exam-engine/:module` and `/api/academic-engine/:module` CRUD.
4. **Enterprise layer**: `imis-exam-enterprise-layer.js` enforces lifecycle, 7 panels, dependency validation, dashboard hooks per module.
5. **Legacy routing**: `openLegacyPrimary` on 13 modules auto-opens production tabs via `routeSubmodule`.
6. **Context persistence (fixed rev238)**: Academic year/term/week/day persist to `localStorage` keyed by institution on Apply; restore on load without `EXAM_CONTEXT_CHANGED`.

### Context persistence fix summary

| Before | After |
|--------|-------|
| Apply did not write localStorage (`persist` only on Save) | Apply + header Apply persist institution-keyed context |
| Server `active_academic_year` could override saved values on init | Restore localStorage **before** render; server fills empty fields only |
| `EXAM_CONTEXT_CHANGED` fired on refresh/midnight/restore | Event fires only on manual apply, header-apply, save, reset |
| Single flat storage key | `imis_exam_academic_context_by_inst` map + legacy migration |

---

## Top 10 priority fixes


---

## Per-module audit (118 modules)

### Dashboard

| Field | Content |
|-------|---------|
| **Module ID** | `exam-dashboard` |
| **examTab** | `dashboard` |
| **Label** | Dashboard |
| **Group** | Core |
| **Intended role** | Operational command centre — monitor pipeline, KPIs, bottlenecks; not a static report. |
| **Current archetype** | `command-centre` (handler: `workspace`) |
| **Renderer** | `command-centre-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Filter by year/term/grade → Refresh KPIs → Drill workflow stage → Open target module |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration, academic-calendar · Downstream: operations-center, all modules via event bus |
| **Issues found** | Command centre wired to /api/exam-engine/dashboard/command-center |
| **Recommended amendments** | None critical — enhance drill-through to bottleneck modules |

### Examination Configuration

| Field | Content |
|-------|---------|
| **Module ID** | `exam-configuration` |
| **examTab** | `configuration` |
| **Label** | Examination Configuration |
| **Group** | Core |
| **Intended role** | Master policy — sessions, types, grading, promotion, graduation, workflow, security rules. |
| **Current archetype** | `policy-config` (handler: `workspace`) |
| **Renderer** | `policy-config-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | settings (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Define session catalog → Set term weights → Configure achievement bands → Publish policy |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: — · Downstream: exam-generation, results-processing, promotion, outcome-engine |
| **Issues found** | routeSubmodule auto-opens production 'settings' (wireExamSettingsPanel) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Curriculum Mapping

| Field | Content |
|-------|---------|
| **Module ID** | `exam-curriculum-mapping` |
| **examTab** | `curriculum-mapping` |
| **Label** | Curriculum Mapping |
| **Group** | Core |
| **Intended role** | CBC curriculum intelligence — learning areas, strands, sub-strands, competencies, values, PCIs, coverage. |
| **Current archetype** | `curriculum-editor` (handler: `legacy`) |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | curriculum (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Add LA → Map strands → Link competencies → Run coverage scan |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration · Downstream: exam-generation, assessment-factory, question-bank |
| **Issues found** | routeSubmodule auto-opens production 'curriculum' (renderCurriculumTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Assessment Framework

| Field | Content |
|-------|---------|
| **Module ID** | `exam-assessment-framework` |
| **examTab** | `assessment-framework` |
| **Label** | Assessment Framework |
| **Group** | Core |
| **Intended role** | Assessment weightings, blueprints, rubrics, templates — not curriculum content. |
| **Current archetype** | `framework-matrix` (handler: `workspace`) |
| **Renderer** | `framework-matrix-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Set CAT % → Set project % → Link blueprint → Save framework |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: curriculum-mapping, configuration · Downstream: exam-generation, results-processing, gradebook |
| **Issues found** | Dedicated renderer 'framework-matrix-renderer' wired to CRUD API /api/exam-engine/assessment-framework (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Assessment Factory

| Field | Content |
|-------|---------|
| **Module ID** | `exam-assessment-factory` |
| **examTab** | `assessment-factory` |
| **Label** | Assessment Factory |
| **Group** | Content |
| **Intended role** | Generate 16 CBC-aligned artifact types in one batch — homework, CAT, notes, schemes. |
| **Current archetype** | `artifact-factory` (handler: `factory`) |
| **Renderer** | `artifact-factory-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Pick 1–16 artifacts → Factory generate → Persist versions |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: curriculum-mapping · Downstream: digital-library, teacher-notes, exam-generation |
| **Issues found** | Factory generates 16 artifacts, persists to DB + digital-library file store (rev243) |
| **Recommended amendments** | Surface artifact preview inline before persist |

### Examination Registration

| Field | Content |
|-------|---------|
| **Module ID** | `exam-registration` |
| **examTab** | `exam-registration` |
| **Label** | Examination Registration |
| **Group** | Planning |
| **Intended role** | Examination Registration — Planning role workspace (registration-desk); not a generic exam-generation clone. |
| **Current archetype** | `registration-desk` (handler: `workspace`) |
| **Renderer** | `registration-desk-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Examination Registration operations scoped to institution policy |
| **Workflow position** | Registration → Planning → Timetable → Rooms → Invigilation → Administration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'registration-desk-renderer' wired to CRUD API /api/exam-engine/exam-registration (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Examination Planning

| Field | Content |
|-------|---------|
| **Module ID** | `exam-planning` |
| **examTab** | `exam-planning` |
| **Label** | Examination Planning |
| **Group** | Planning |
| **Intended role** | Examination Planning — Planning role workspace (planning-calendar); not a generic exam-generation clone. |
| **Current archetype** | `planning-calendar` (handler: `workspace`) |
| **Renderer** | `planning-calendar-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Examination Planning operations scoped to institution policy |
| **Workflow position** | Registration → Planning → Timetable → Rooms → Invigilation → Administration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'planning-calendar-renderer' wired to CRUD API /api/exam-engine/exam-planning (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Timetabling Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-timetabling` |
| **examTab** | `timetabling` |
| **Label** | Timetabling Center |
| **Group** | Planning |
| **Intended role** | Timetabling Center — Planning role workspace (schedule-grid); not a generic exam-generation clone. |
| **Current archetype** | `schedule-grid` (handler: `external`) |
| **Renderer** | `schedule-grid-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Timetabling Center operations scoped to institution policy |
| **Workflow position** | Registration → Planning → Timetable → Rooms → Invigilation → Administration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Exam-scoped embed in exam shell (rev243) — context passthrough + return to Exam Engine |
| **Recommended amendments** | None critical — enhance iframe isolation if needed |

### Room & Seating Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-room-seating` |
| **examTab** | `room-seating` |
| **Label** | Room & Seating Management |
| **Group** | Planning |
| **Intended role** | Room & Seating Management — Planning role workspace (seating-map); not a generic exam-generation clone. |
| **Current archetype** | `seating-map` (handler: `workspace`) |
| **Renderer** | `seating-map-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Room & Seating Management operations scoped to institution policy |
| **Workflow position** | Registration → Planning → Timetable → Rooms → Invigilation → Administration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'seating-map-renderer' wired to CRUD API /api/exam-engine/room-seating (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Invigilation Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-invigilation` |
| **examTab** | `invigilation` |
| **Label** | Invigilation Management |
| **Group** | Planning |
| **Intended role** | Invigilation Management — Planning role workspace (invigilation-roster); not a generic exam-generation clone. |
| **Current archetype** | `invigilation-roster` (handler: `workspace`) |
| **Renderer** | `invigilation-roster-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Invigilation Management operations scoped to institution policy |
| **Workflow position** | Registration → Planning → Timetable → Rooms → Invigilation → Administration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'invigilation-roster-renderer' wired to CRUD API /api/exam-engine/invigilation (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Examination Generation

| Field | Content |
|-------|---------|
| **Module ID** | `exam-generation` |
| **examTab** | `exam-generation` |
| **Label** | Examination Generation |
| **Group** | Content |
| **Intended role** | Produce examination papers — session, blueprint, strands, structure, serial, print. |
| **Current archetype** | `paper-generation` (handler: `legacy`) |
| **Renderer** | `paper-generation-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | exam-generation (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Select profile → Map strands → Auto-generate → Watermark → Export PDF |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: curriculum-mapping, question-bank, assessment-framework · Downstream: exam-administration, exam-entry, marking |
| **Issues found** | routeSubmodule auto-opens production 'exam-generation' (renderExamGenerationTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Question Bank

| Field | Content |
|-------|---------|
| **Module ID** | `exam-question-bank` |
| **examTab** | `question-bank` |
| **Label** | Question Bank |
| **Group** | Content |
| **Intended role** | Question repository — create, import, moderate, tag, exposure control. |
| **Current archetype** | `item-repository` (handler: `legacy`) |
| **Renderer** | `item-repository-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | question-bank (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Create item → Tag difficulty → Submit moderation → Approve → Available for generation |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: curriculum-mapping · Downstream: exam-generation, assessment-factory, exposure-control |
| **Issues found** | routeSubmodule auto-opens production 'question-bank' (wireExamQuestionBankPanel) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Assessment Bank

| Field | Content |
|-------|---------|
| **Module ID** | `exam-assessment-bank` |
| **examTab** | `assessment-bank` |
| **Label** | Assessment Bank |
| **Group** | Content |
| **Intended role** | Assessment Bank — Content role workspace (assessment-repository); not a generic exam-generation clone. |
| **Current archetype** | `assessment-repository` (handler: `workspace`) |
| **Renderer** | `assessment-repository-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Assessment Bank operations scoped to institution policy |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'assessment-repository-renderer' wired to CRUD API /api/exam-engine/assessment-bank (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Marking Scheme Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-marking-scheme` |
| **examTab** | `marking-scheme` |
| **Label** | Marking Scheme Center |
| **Group** | Content |
| **Intended role** | Marking Scheme Center — Content role workspace (scheme-builder); not a generic exam-generation clone. |
| **Current archetype** | `scheme-builder` (handler: `workspace`) |
| **Renderer** | `scheme-builder-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Marking Scheme Center operations scoped to institution policy |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'scheme-builder-renderer' wired to CRUD API /api/exam-engine/marking-scheme (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Teacher Notes Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-teacher-notes` |
| **examTab** | `teacher-notes` |
| **Label** | Teacher Notes Center |
| **Group** | Content |
| **Intended role** | Teacher Notes Center — Content role workspace (notes-editor); not a generic exam-generation clone. |
| **Current archetype** | `notes-editor` (handler: `workspace`) |
| **Renderer** | `notes-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Teacher Notes Center operations scoped to institution policy |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'notes-editor-renderer' wired to CRUD API /api/exam-engine/teacher-notes (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Learner Notes Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-learner-notes` |
| **examTab** | `learner-notes` |
| **Label** | Learner Notes Center |
| **Group** | Content |
| **Intended role** | Learner Notes Center — Content role workspace (notes-editor); not a generic exam-generation clone. |
| **Current archetype** | `notes-editor` (handler: `workspace`) |
| **Renderer** | `notes-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Learner Notes Center operations scoped to institution policy |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'notes-editor-renderer' wired to CRUD API /api/exam-engine/learner-notes (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Reference Materials Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-reference-materials` |
| **examTab** | `reference-materials` |
| **Label** | Reference Materials Center |
| **Group** | Content |
| **Intended role** | Reference Materials Center — Content role workspace (resource-library); not a generic exam-generation clone. |
| **Current archetype** | `resource-library` (handler: `workspace`) |
| **Renderer** | `resource-library-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Reference Materials Center operations scoped to institution policy |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'resource-library-renderer' wired to CRUD API /api/exam-engine/reference-materials (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Digital Content Library

| Field | Content |
|-------|---------|
| **Module ID** | `exam-digital-library` |
| **examTab** | `digital-library` |
| **Label** | Digital Content Library |
| **Group** | Content |
| **Intended role** | Digital Content Library — Content role workspace (resource-library); not a generic exam-generation clone. |
| **Current archetype** | `resource-library` (handler: `workspace`) |
| **Renderer** | `resource-library-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Digital Content Library operations scoped to institution policy |
| **Workflow position** | Curriculum mapping → Framework → Factory → Question bank → Paper generation |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | GET /api/exam-engine/digital-library/list returns persisted factory + module records |
| **Recommended amendments** | Add download and version supersede actions |

### Homework Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-homework` |
| **examTab** | `homework` |
| **Label** | Homework Management |
| **Group** | Assessment Types |
| **Intended role** | Homework lifecycle — assign, submit, mark, aggregate to CAT weight. |
| **Current archetype** | `assessment-type-homework` (handler: `workspace`) |
| **Renderer** | `homework-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Define HW → Publish → Collect marks → Roll to continuous assessment |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: assessment-framework · Downstream: gradebook, results-processing |
| **Issues found** | Dedicated renderer 'homework-renderer' wired to CRUD API /api/exam-engine/homework (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Holiday Work Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-holiday-work` |
| **examTab** | `holiday-work` |
| **Label** | Holiday Work Management |
| **Group** | Assessment Types |
| **Intended role** | Holiday Work Management — Assessment Types role workspace (assessment-type-assignment); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-assignment` (handler: `workspace`) |
| **Renderer** | `assignment-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Holiday Work Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'assignment-renderer' wired to CRUD API /api/exam-engine/holiday-work (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Assignment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-assignment` |
| **examTab** | `assignment-mgmt` |
| **Label** | Assignment Management |
| **Group** | Assessment Types |
| **Intended role** | Assignment Management — Assessment Types role workspace (assessment-type-assignment); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-assignment` (handler: `workspace`) |
| **Renderer** | `assignment-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Assignment Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'assignment-renderer' wired to CRUD API /api/exam-engine/assignment-mgmt (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Project Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-project` |
| **examTab** | `project-mgmt` |
| **Label** | Project Management |
| **Group** | Assessment Types |
| **Intended role** | Project Management — Assessment Types role workspace (assessment-type-project); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-project` (handler: `workspace`) |
| **Renderer** | `project-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Project Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'project-renderer' wired to CRUD API /api/exam-engine/project-mgmt (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Practical Assessment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-practical` |
| **examTab** | `practical-mgmt` |
| **Label** | Practical Assessment Management |
| **Group** | Assessment Types |
| **Intended role** | Practical Assessment Management — Assessment Types role workspace (assessment-type-practical); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-practical` (handler: `workspace`) |
| **Renderer** | `practical-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Practical Assessment Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'practical-renderer' wired to CRUD API /api/exam-engine/practical-mgmt (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Oral Assessment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-oral` |
| **examTab** | `oral-mgmt` |
| **Label** | Oral Assessment Management |
| **Group** | Assessment Types |
| **Intended role** | Oral Assessment Management — Assessment Types role workspace (assessment-type-oral); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-oral` (handler: `workspace`) |
| **Renderer** | `oral-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Oral Assessment Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'oral-renderer' wired to CRUD API /api/exam-engine/oral-mgmt (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Observation Assessment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-observation` |
| **examTab** | `observation-mgmt` |
| **Label** | Observation Assessment Management |
| **Group** | Assessment Types |
| **Intended role** | Observation Assessment Management — Assessment Types role workspace (assessment-type-observation); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-observation` (handler: `workspace`) |
| **Renderer** | `observation-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Observation Assessment Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'observation-renderer' wired to CRUD API /api/exam-engine/observation-mgmt (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Portfolio Assessment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-portfolio` |
| **examTab** | `portfolio-mgmt` |
| **Label** | Portfolio Assessment Management |
| **Group** | Assessment Types |
| **Intended role** | Portfolio Assessment Management — Assessment Types role workspace (assessment-type-portfolio); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-portfolio` (handler: `workspace`) |
| **Renderer** | `portfolio-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Portfolio Assessment Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'portfolio-renderer' wired to CRUD API /api/exam-engine/portfolio-mgmt (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Continuous Assessment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-continuous` |
| **examTab** | `continuous-assessment` |
| **Label** | Continuous Assessment Management |
| **Group** | Assessment Types |
| **Intended role** | Continuous Assessment Management — Assessment Types role workspace (assessment-type-continuous); not a generic exam-generation clone. |
| **Current archetype** | `assessment-type-continuous` (handler: `workspace`) |
| **Renderer** | `continuous-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Continuous Assessment Management operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'continuous-renderer' wired to CRUD API /api/exam-engine/continuous-assessment (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### CBC Assessment Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-cbc-center` |
| **examTab** | `cbc-center` |
| **Label** | CBC Assessment Center |
| **Group** | Assessment Types |
| **Intended role** | CBC Assessment Center — Assessment Types role workspace (cbc-assessment-hub); not a generic exam-generation clone. |
| **Current archetype** | `cbc-assessment-hub` (handler: `workspace`) |
| **Renderer** | `cbc-assessment-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute CBC Assessment Center operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'cbc-assessment-renderer' wired to CRUD API /api/exam-engine/cbc-center (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Competency Tracking Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-competency-tracking` |
| **examTab** | `competency-tracking` |
| **Label** | Competency Tracking Center |
| **Group** | Assessment Types |
| **Intended role** | Competency Tracking Center — Assessment Types role workspace (competency-tracker); not a generic exam-generation clone. |
| **Current archetype** | `competency-tracker` (handler: `legacy`) |
| **Renderer** | `competency-tracker-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | assessment-tracking (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Execute Competency Tracking Center operations scoped to institution policy |
| **Workflow position** | Homework/CAT/project/practical → Continuous → CBC center → Competency tracking |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | routeSubmodule auto-opens production 'assessment-tracking' (renderAssessmentTrackingTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Achievement Level Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-outcome-engine` |
| **examTab** | `outcome-engine` |
| **Label** | Achievement Level Engine |
| **Group** | Core |
| **Intended role** | CBC achievement levels EE/ME/AE/BE/EM and special codes — bands, comments, interventions. |
| **Current archetype** | `achievement-bands` (handler: `workspace`) |
| **Renderer** | `achievement-bands-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Configure ranges → Map competencies → Set comment templates |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration · Downstream: marking, gradebook, report-cards, moderation |
| **Issues found** | Dedicated achievement-level form saves via PUT API |
| **Recommended amendments** | Surface band preview in marking modules |

### Workflow Governance Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-workflow-governance` |
| **examTab** | `workflow` |
| **Label** | Workflow Governance Center |
| **Group** | Core |
| **Intended role** | Workflow governance — status catalog, gates, transitions, ownership. |
| **Current archetype** | `governance-gates` (handler: `workspace`) |
| **Renderer** | `governance-gates-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Define gates → Test assessment transition → Audit log |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration · Downstream: all processing modules |
| **Issues found** | Dedicated renderer 'governance-gates-renderer' wired to CRUD API /api/exam-engine/workflow (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Approval Matrix Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-approval-matrix` |
| **examTab** | `approval-matrix` |
| **Label** | Approval Matrix Center |
| **Group** | Core |
| **Intended role** | Approval chains per assessment type — who approves what. |
| **Current archetype** | `approval-matrix` (handler: `workspace`) |
| **Renderer** | `approval-matrix-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Map Teacher→HoD→HOI chains per assessment type |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration · Downstream: exam-generation, question-bank |
| **Issues found** | Dedicated renderer 'approval-matrix-renderer' wired to CRUD API /api/exam-engine/approval-matrix (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Examination Operations Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-operations-center` |
| **examTab** | `operations-center` |
| **Label** | Examination Operations Center |
| **Group** | Core |
| **Intended role** | Operations command — pipeline SLA, bottlenecks, pending queues. |
| **Current archetype** | `operations-command` (handler: `workspace`) |
| **Renderer** | `operations-command-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Monitor SLA → Escalate overdue → Reassign |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: all modules · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'operations-command-renderer' wired to CRUD API /api/exam-engine/operations-center (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Academic Audit Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-academic-audit` |
| **examTab** | `audit-command-center` |
| **Label** | Academic Audit Center |
| **Group** | Core |
| **Intended role** | Full examination audit — all mutations, actors, institutions. |
| **Current archetype** | `audit-trail` (handler: `workspace`) |
| **Renderer** | `audit-trail-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Search audit → Generate compliance report |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: all modules · Downstream: compliance |
| **Issues found** | Live audit stream from /api/exam-engine/audit (audit_logs + file store, rev243) |
| **Recommended amendments** | Add export and filter UI for mutation types |

### Examination Administration

| Field | Content |
|-------|---------|
| **Module ID** | `exam-administration` |
| **examTab** | `exam-administration` |
| **Label** | Examination Administration |
| **Group** | Planning |
| **Intended role** | Examination Administration — Planning role workspace (administration-checklist); not a generic exam-generation clone. |
| **Current archetype** | `administration-checklist` (handler: `workspace`) |
| **Renderer** | `administration-checklist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Examination Administration operations scoped to institution policy |
| **Workflow position** | Registration → Planning → Timetable → Rooms → Invigilation → Administration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'administration-checklist-renderer' wired to CRUD API /api/exam-engine/exam-administration (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Workflow Orchestration Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-workflow-orchestration` |
| **examTab** | `workflow-orchestration` |
| **Label** | Workflow Orchestration Engine |
| **Group** | Operations |
| **Intended role** | Workflow Orchestration Engine — Operations role workspace (orchestration-log); not a generic exam-generation clone. |
| **Current archetype** | `orchestration-log` (handler: `workspace`) |
| **Renderer** | `orchestration-log-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Workflow Orchestration Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'orchestration-log-renderer' wired to CRUD API /api/exam-engine/workflow-orchestration (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Assessment Lifecycle Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-assessment-lifecycle` |
| **examTab** | `assessment-lifecycle` |
| **Label** | Assessment Lifecycle Engine |
| **Group** | Operations |
| **Intended role** | Assessment Lifecycle Engine — Operations role workspace (lifecycle-tracker); not a generic exam-generation clone. |
| **Current archetype** | `lifecycle-tracker` (handler: `workspace`) |
| **Renderer** | `lifecycle-tracker-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Assessment Lifecycle Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'lifecycle-tracker-renderer' wired to CRUD API /api/exam-engine/assessment-lifecycle (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Competency Evidence Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-competency-evidence` |
| **examTab** | `competency-evidence` |
| **Label** | Competency Evidence Engine |
| **Group** | Operations |
| **Intended role** | Competency Evidence Engine — Operations role workspace (evidence-portfolio); not a generic exam-generation clone. |
| **Current archetype** | `evidence-portfolio` (handler: `workspace`) |
| **Renderer** | `evidence-portfolio-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Competency Evidence Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'evidence-portfolio-renderer' wired to CRUD API /api/exam-engine/competency-evidence (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Intervention Management Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-intervention-management` |
| **examTab** | `intervention-management` |
| **Label** | Intervention Management Engine |
| **Group** | Operations |
| **Intended role** | Intervention Management Engine — Operations role workspace (intervention-planner); not a generic exam-generation clone. |
| **Current archetype** | `intervention-planner` (handler: `workspace`) |
| **Renderer** | `intervention-planner-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Intervention Management Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'intervention-planner-renderer' wired to CRUD API /api/exam-engine/intervention-management (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Learner Growth Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-learner-growth` |
| **examTab** | `learner-growth` |
| **Label** | Learner Growth Engine |
| **Group** | Operations |
| **Intended role** | Learner Growth Engine — Operations role workspace (growth-tracker); not a generic exam-generation clone. |
| **Current archetype** | `growth-tracker` (handler: `workspace`) |
| **Renderer** | `growth-tracker-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Learner Growth Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'growth-tracker-renderer' wired to CRUD API /api/exam-engine/learner-growth (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Report Template Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-report-templates` |
| **examTab** | `report-templates` |
| **Label** | Report Template Engine |
| **Group** | Operations |
| **Intended role** | Report Template Engine — Operations role workspace (template-editor); not a generic exam-generation clone. |
| **Current archetype** | `template-editor` (handler: `workspace`) |
| **Renderer** | `template-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Report Template Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'template-editor-renderer' wired to CRUD API /api/exam-engine/report-templates (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Document Generation Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-document-generation` |
| **examTab** | `document-generation` |
| **Label** | Document Generation Engine |
| **Group** | Operations |
| **Intended role** | Document Generation Engine — Operations role workspace (document-generator); not a generic exam-generation clone. |
| **Current archetype** | `document-generator` (handler: `workspace`) |
| **Renderer** | `document-generator-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Document Generation Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'document-generator-renderer' wired to CRUD API /api/exam-engine/document-generation (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Print Management Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-print-management` |
| **examTab** | `print-management` |
| **Label** | Print Management Center |
| **Group** | Operations |
| **Intended role** | Print Management Center — Operations role workspace (print-queue); not a generic exam-generation clone. |
| **Current archetype** | `print-queue` (handler: `workspace`) |
| **Renderer** | `print-queue-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Print Management Center operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'print-queue-renderer' wired to CRUD API /api/exam-engine/print-management (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Enterprise Search Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-enterprise-search` |
| **examTab** | `enterprise-search` |
| **Label** | Enterprise Search Engine |
| **Group** | Operations |
| **Intended role** | Enterprise Search Engine — Operations role workspace (search-console); not a generic exam-generation clone. |
| **Current archetype** | `search-console` (handler: `workspace`) |
| **Renderer** | `search-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Enterprise Search Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'search-console-renderer' wired to CRUD API /api/exam-engine/enterprise-search (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Data Quality Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-data-quality` |
| **examTab** | `data-quality` |
| **Label** | Data Quality Engine |
| **Group** | Operations |
| **Intended role** | Data Quality Engine — Operations role workspace (data-quality-dashboard); not a generic exam-generation clone. |
| **Current archetype** | `data-quality-dashboard` (handler: `workspace`) |
| **Renderer** | `data-quality-dashboard-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Data Quality Engine operations scoped to institution policy |
| **Workflow position** | Orchestration → Lifecycle → Documents → Print → Search → Data quality |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'data-quality-dashboard-renderer' wired to CRUD API /api/exam-engine/data-quality (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Attendance During Exams

| Field | Content |
|-------|---------|
| **Module ID** | `exam-attendance` |
| **examTab** | `exam-attendance` |
| **Label** | Attendance During Exams |
| **Group** | Processing |
| **Intended role** | Attendance During Exams — Processing role workspace (attendance-roster); not a generic exam-generation clone. |
| **Current archetype** | `attendance-roster` (handler: `workspace`) |
| **Renderer** | `attendance-roster-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Attendance During Exams operations scoped to institution policy |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'attendance-roster-renderer' wired to CRUD API /api/exam-engine/exam-attendance (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Exam Scripts Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-scripts` |
| **examTab** | `exam-scripts` |
| **Label** | Exam Scripts Center |
| **Group** | Processing |
| **Intended role** | Exam Scripts Center — Processing role workspace (script-inventory); not a generic exam-generation clone. |
| **Current archetype** | `script-inventory` (handler: `legacy`) |
| **Renderer** | `script-inventory-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | exam-scripts (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Execute Exam Scripts Center operations scoped to institution policy |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | routeSubmodule auto-opens production 'exam-scripts' (renderExamScriptsTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Script Security Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-script-security` |
| **examTab** | `script-security` |
| **Label** | Script Security Center |
| **Group** | Processing |
| **Intended role** | Script Security Center — Processing role workspace (security-monitor); not a generic exam-generation clone. |
| **Current archetype** | `security-monitor` (handler: `workspace`) |
| **Renderer** | `security-monitor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Script Security Center operations scoped to institution policy |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'security-monitor-renderer' wired to CRUD API /api/exam-engine/script-security (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Mark Entry Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-entry` |
| **examTab** | `exam-entry` |
| **Label** | Mark Entry Center |
| **Group** | Processing |
| **Intended role** | Capture learner marks per assessment — batch create, grid entry, validate. |
| **Current archetype** | `mark-capture` (handler: `legacy`) |
| **Renderer** | `mark-capture-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | exam-entry (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Create batch → Import marks → Validate range → Lock for moderation |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: exam-generation, exam-administration · Downstream: moderation, verification, gradebook |
| **Issues found** | routeSubmodule auto-opens production 'exam-entry' (renderExamEntryTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Marking Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-marking` |
| **examTab** | `marking` |
| **Label** | Marking Center |
| **Group** | Processing |
| **Intended role** | Marking operations — queue scripts, apply rubrics, assign bands, forward to moderation. |
| **Current archetype** | `marking-queue` (handler: `workspace`) |
| **Renderer** | `marking-queue-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Assign marker → Score criteria → Flag outliers → Submit queue |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: exam-entry, outcome-engine · Downstream: moderation |
| **Issues found** | Dedicated renderer 'marking-queue-renderer' wired to CRUD API /api/exam-engine/marking (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Moderation Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-moderation` |
| **examTab** | `moderation` |
| **Label** | Moderation Center |
| **Group** | Processing |
| **Intended role** | Moderate marks — reviewer assignment, corrections, recommendations. |
| **Current archetype** | `moderation-queue` (handler: `workspace`) |
| **Renderer** | `moderation-queue-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Pull batch → Review outliers → Apply corrections → Approve forward |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: marking · Downstream: verification |
| **Issues found** | Dedicated renderer 'moderation-queue-renderer' wired to CRUD API /api/exam-engine/moderation (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Verification Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-verification` |
| **examTab** | `verification` |
| **Label** | Verification Center |
| **Group** | Processing |
| **Intended role** | Verify moderated marks — cross-check, CBC bands, principal review. |
| **Current archetype** | `verification-checklist` (handler: `workspace`) |
| **Renderer** | `verification-checklist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Verify arithmetic → Confirm bands → Approve for processing |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: moderation · Downstream: results-processing |
| **Issues found** | Dedicated renderer 'verification-checklist-renderer' wired to CRUD API /api/exam-engine/verification (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Results Processing Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-results-processing` |
| **examTab** | `results-processing` |
| **Label** | Results Processing Center |
| **Group** | Processing |
| **Intended role** | Process verified results — means, CBC processing, release to portals. |
| **Current archetype** | `results-engine` (handler: `workspace`) |
| **Renderer** | `results-engine-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Run process → Calculate means → Assign bands → Release to parent portal |
| **Workflow position** | Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results |
| **Dependencies** | Upstream: verification · Downstream: gradebook, report-cards, promotion, dashboard |
| **Issues found** | Dedicated renderer 'results-engine-renderer' wired to CRUD API /api/exam-engine/results-processing (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Gradebook Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-gradebook` |
| **examTab** | `gradebook` |
| **Label** | Gradebook Center |
| **Group** | Results |
| **Intended role** | Class gradebook — subjects, learners, term aggregates, CBC bands. |
| **Current archetype** | `gradebook-matrix` (handler: `legacy`) |
| **Renderer** | `gradebook-matrix-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | gradebook (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Load overview → Drill learner → Print class summary |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: results-processing · Downstream: report-cards, analytics |
| **Issues found** | routeSubmodule auto-opens production 'gradebook' (renderGradebookTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Ranking Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ranking` |
| **examTab** | `ranking` |
| **Label** | Ranking Engine |
| **Group** | Results |
| **Intended role** | Ranking Engine — Results role workspace (ranking-engine); not a generic exam-generation clone. |
| **Current archetype** | `ranking-engine` (handler: `workspace`) |
| **Renderer** | `ranking-engine-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Ranking Engine operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'ranking-engine-renderer' wired to CRUD API /api/exam-engine/ranking (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Position Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-position` |
| **examTab** | `position` |
| **Label** | Position Engine |
| **Group** | Results |
| **Intended role** | Position Engine — Results role workspace (position-engine); not a generic exam-generation clone. |
| **Current archetype** | `position-engine` (handler: `workspace`) |
| **Renderer** | `position-engine-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Position Engine operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'position-engine-renderer' wired to CRUD API /api/exam-engine/position (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Report Card Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-report-cards` |
| **examTab** | `report-cards` |
| **Label** | Report Card Engine |
| **Group** | Results |
| **Intended role** | CBC report cards — learner selection, bands, comments, parent release. |
| **Current archetype** | `report-builder` (handler: `legacy`) |
| **Renderer** | `report-builder-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | assessment-reports (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Generate PDFs → Queue print → Parent portal push |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: gradebook, outcome-engine · Downstream: parent-engagement, print-management |
| **Issues found** | routeSubmodule auto-opens production 'assessment-reports' (renderAssessmentReportsTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Transcript Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-transcripts` |
| **examTab** | `transcripts` |
| **Label** | Transcript Engine |
| **Group** | Results |
| **Intended role** | Transcript Engine — Results role workspace (transcript-builder); not a generic exam-generation clone. |
| **Current archetype** | `transcript-builder` (handler: `workspace`) |
| **Renderer** | `transcript-builder-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Transcript Engine operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'transcript-builder-renderer' wired to CRUD API /api/exam-engine/transcripts (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Promotion Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-promotion` |
| **examTab** | `promotion` |
| **Label** | Promotion Engine |
| **Group** | Results |
| **Intended role** | Promotion decisions — eligibility, performance, principal approval. |
| **Current archetype** | `promotion-decisions` (handler: `workspace`) |
| **Renderer** | `promotion-decisions-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Load eligibility → Record decision → Export list |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: results-processing · Downstream: graduation, analytics |
| **Issues found** | Dedicated renderer 'promotion-decisions-renderer' wired to CRUD API /api/exam-engine/promotion (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Graduation Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-graduation` |
| **examTab** | `graduation` |
| **Label** | Graduation Engine |
| **Group** | Results |
| **Intended role** | Graduation eligibility, certificates, transcript triggers. |
| **Current archetype** | `graduation-decisions` (handler: `workspace`) |
| **Renderer** | `graduation-decisions-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Verify requirements → Record eligibility → Trigger certificates |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: promotion, results-processing · Downstream: certificates, transcripts |
| **Issues found** | Dedicated renderer 'graduation-decisions-renderer' wired to CRUD API /api/exam-engine/graduation (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Certificate Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-certificates` |
| **examTab** | `certificates` |
| **Label** | Certificate Engine |
| **Group** | Results |
| **Intended role** | Certificate Engine — Results role workspace (certificate-generator); not a generic exam-generation clone. |
| **Current archetype** | `certificate-generator` (handler: `workspace`) |
| **Renderer** | `certificate-generator-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Certificate Engine operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'certificate-generator-renderer' wired to CRUD API /api/exam-engine/certificates (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Awards Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-awards` |
| **examTab** | `awards` |
| **Label** | Awards Engine |
| **Group** | Results |
| **Intended role** | Awards Engine — Results role workspace (awards-registry); not a generic exam-generation clone. |
| **Current archetype** | `awards-registry` (handler: `workspace`) |
| **Renderer** | `awards-registry-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Awards Engine operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'awards-registry-renderer' wired to CRUD API /api/exam-engine/awards (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Appeals & Remarking Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-appeals` |
| **examTab** | `appeals` |
| **Label** | Appeals & Remarking Center |
| **Group** | Results |
| **Intended role** | Appeals & Remarking Center — Results role workspace (appeals-queue); not a generic exam-generation clone. |
| **Current archetype** | `appeals-queue` (handler: `workspace`) |
| **Renderer** | `appeals-queue-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Appeals & Remarking Center operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'appeals-queue-renderer' wired to CRUD API /api/exam-engine/appeals (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Parent Communication Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-parent-comm` |
| **examTab** | `parent-comm` |
| **Label** | Parent Communication Center |
| **Group** | Results |
| **Intended role** | Parent Communication Center — Results role workspace (comm-hub); not a generic exam-generation clone. |
| **Current archetype** | `comm-hub` (handler: `workspace`) |
| **Renderer** | `comm-hub-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Parent Communication Center operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'comm-hub-renderer' wired to CRUD API /api/exam-engine/parent-comm (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Learner Communication Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-learner-comm` |
| **examTab** | `learner-comm` |
| **Label** | Learner Communication Center |
| **Group** | Results |
| **Intended role** | Learner Communication Center — Results role workspace (comm-hub); not a generic exam-generation clone. |
| **Current archetype** | `comm-hub` (handler: `workspace`) |
| **Renderer** | `comm-hub-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Learner Communication Center operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'comm-hub-renderer' wired to CRUD API /api/exam-engine/learner-comm (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Teacher Communication Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-teacher-comm` |
| **examTab** | `teacher-comm` |
| **Label** | Teacher Communication Center |
| **Group** | Results |
| **Intended role** | Teacher Communication Center — Results role workspace (comm-hub); not a generic exam-generation clone. |
| **Current archetype** | `comm-hub` (handler: `workspace`) |
| **Renderer** | `comm-hub-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Teacher Communication Center operations scoped to institution policy |
| **Workflow position** | Gradebook → Ranking → Report cards → Promotion → Graduation → Communication |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: parent-comm, analytics, dashboard |
| **Issues found** | Dedicated renderer 'comm-hub-renderer' wired to CRUD API /api/exam-engine/teacher-comm (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Academic Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-analytics` |
| **examTab** | `analytics` |
| **Label** | Academic Analytics Center |
| **Group** | Analytics |
| **Intended role** | Institution academic analytics — trends, weak areas, drill-down. |
| **Current archetype** | `analytics-dashboard` (handler: `legacy`) |
| **Renderer** | `analytics-dashboard-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | analytics (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Apply filters → Load trends → Identify weak LA |
| **Workflow position** | Institution → CBC → Competency → County → National rollups |
| **Dependencies** | Upstream: results-processing, gradebook · Downstream: dashboard, AI modules |
| **Issues found** | routeSubmodule auto-opens production 'analytics' (wireExamAnalyticsPanel) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### CBC Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-cbc-analytics` |
| **examTab** | `cbc-analytics` |
| **Label** | CBC Analytics Center |
| **Group** | Analytics |
| **Intended role** | CBC Analytics Center — Analytics role workspace (cbc-analytics); not a generic exam-generation clone. |
| **Current archetype** | `cbc-analytics` (handler: `workspace`) |
| **Renderer** | `cbc-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute CBC Analytics Center operations scoped to institution policy |
| **Workflow position** | Institution → CBC → Competency → County → National rollups |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'cbc-analytics-renderer' wired to CRUD API /api/exam-engine/cbc-analytics (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Competency Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-competency-analytics` |
| **examTab** | `competency-analytics` |
| **Label** | Competency Analytics Center |
| **Group** | Analytics |
| **Intended role** | Competency Analytics Center — Analytics role workspace (competency-analytics); not a generic exam-generation clone. |
| **Current archetype** | `competency-analytics` (handler: `workspace`) |
| **Renderer** | `competency-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Competency Analytics Center operations scoped to institution policy |
| **Workflow position** | Institution → CBC → Competency → County → National rollups |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'competency-analytics-renderer' wired to CRUD API /api/exam-engine/competency-analytics (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Institutional Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-institutional-analytics` |
| **examTab** | `institutional-analytics` |
| **Label** | Institutional Analytics Center |
| **Group** | Analytics |
| **Intended role** | Institutional Analytics Center — Analytics role workspace (institutional-analytics); not a generic exam-generation clone. |
| **Current archetype** | `institutional-analytics` (handler: `workspace`) |
| **Renderer** | `institutional-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Institutional Analytics Center operations scoped to institution policy |
| **Workflow position** | Institution → CBC → Competency → County → National rollups |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'institutional-analytics-renderer' wired to CRUD API /api/exam-engine/institutional-analytics (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### County Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-county-analytics` |
| **examTab** | `county-analytics` |
| **Label** | County Analytics Center |
| **Group** | Analytics |
| **Intended role** | County-level aggregation across institutions. |
| **Current archetype** | `rollup-analytics` (handler: `workspace`) |
| **Renderer** | `rollup-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Aggregate institution KPIs to county |
| **Workflow position** | Institution → CBC → Competency → County → National rollups |
| **Dependencies** | Upstream: institutional-analytics · Downstream: national-analytics |
| **Issues found** | Dedicated renderer 'rollup-analytics-renderer' wired to CRUD API /api/exam-engine/county-analytics (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### National Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-national-analytics` |
| **examTab** | `national-analytics` |
| **Label** | National Analytics Center |
| **Group** | Analytics |
| **Intended role** | National-level benchmarking and rollups. |
| **Current archetype** | `rollup-analytics` (handler: `workspace`) |
| **Renderer** | `rollup-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (55 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Aggregate county to national |
| **Workflow position** | Institution → CBC → Competency → County → National rollups |
| **Dependencies** | Upstream: county-analytics · Downstream: dashboard-moe |
| **Issues found** | Dedicated renderer 'rollup-analytics-renderer' wired to CRUD API /api/exam-engine/national-analytics (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Academic Intelligence Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-assistant` |
| **examTab** | `ai-assistant` |
| **Label** | AI Academic Intelligence Center |
| **Group** | AI |
| **Intended role** | AI Academic Intelligence Center — AI role workspace (ai-assistant); not a generic exam-generation clone. |
| **Current archetype** | `ai-assistant` (handler: `legacy`) |
| **Renderer** | `ai-assistant-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | ai-copilot (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Execute AI Academic Intelligence Center operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | routeSubmodule auto-opens production 'ai-copilot' (wireExamAiCopilotPanel) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### AI Exam Generator

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-exam-generator` |
| **examTab** | `ai-exam-generator` |
| **Label** | AI Exam Generator |
| **Group** | AI |
| **Intended role** | AI Exam Generator — AI role workspace (ai-paper-assist); not a generic exam-generation clone. |
| **Current archetype** | `ai-paper-assist` (handler: `workspace`) |
| **Renderer** | `ai-paper-assist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Exam Generator operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-paper-assist-renderer' wired to CRUD API /api/exam-engine/ai-exam-generator (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Marking Assistant

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-marking` |
| **examTab** | `ai-marking` |
| **Label** | AI Marking Assistant |
| **Group** | AI |
| **Intended role** | AI Marking Assistant — AI role workspace (ai-marking-assist); not a generic exam-generation clone. |
| **Current archetype** | `ai-marking-assist` (handler: `workspace`) |
| **Renderer** | `ai-marking-assist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Marking Assistant operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-marking-assist-renderer' wired to CRUD API /api/exam-engine/ai-marking (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Moderation Assistant

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-moderation` |
| **examTab** | `ai-moderation` |
| **Label** | AI Moderation Assistant |
| **Group** | AI |
| **Intended role** | AI Moderation Assistant — AI role workspace (ai-moderation-assist); not a generic exam-generation clone. |
| **Current archetype** | `ai-moderation-assist` (handler: `workspace`) |
| **Renderer** | `ai-moderation-assist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Moderation Assistant operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-moderation-assist-renderer' wired to CRUD API /api/exam-engine/ai-moderation (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Performance Predictor

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-predictor` |
| **examTab** | `ai-predictor` |
| **Label** | AI Performance Predictor |
| **Group** | AI |
| **Intended role** | AI Performance Predictor — AI role workspace (ai-predictor); not a generic exam-generation clone. |
| **Current archetype** | `ai-predictor` (handler: `workspace`) |
| **Renderer** | `ai-predictor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Performance Predictor operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-predictor-renderer' wired to CRUD API /api/exam-engine/ai-predictor (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Risk Learner Detector

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-risk` |
| **examTab** | `ai-risk` |
| **Label** | AI Risk Learner Detector |
| **Group** | AI |
| **Intended role** | AI Risk Learner Detector — AI role workspace (ai-risk-detector); not a generic exam-generation clone. |
| **Current archetype** | `ai-risk-detector` (handler: `workspace`) |
| **Renderer** | `ai-risk-detector-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Risk Learner Detector operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-risk-detector-renderer' wired to CRUD API /api/exam-engine/ai-risk (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Comment Generator

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-comments` |
| **examTab** | `ai-comments` |
| **Label** | AI Comment Generator |
| **Group** | AI |
| **Intended role** | AI Comment Generator — AI role workspace (ai-comment-gen); not a generic exam-generation clone. |
| **Current archetype** | `ai-comment-gen` (handler: `workspace`) |
| **Renderer** | `ai-comment-gen-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Comment Generator operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-comment-gen-renderer' wired to CRUD API /api/exam-engine/ai-comments (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### AI Report Writer

| Field | Content |
|-------|---------|
| **Module ID** | `exam-ai-report-writer` |
| **examTab** | `ai-report-writer` |
| **Label** | AI Report Writer |
| **Group** | AI |
| **Intended role** | AI Report Writer — AI role workspace (ai-report-gen); not a generic exam-generation clone. |
| **Current archetype** | `ai-report-gen` (handler: `workspace`) |
| **Renderer** | `ai-report-gen-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute AI Report Writer operations scoped to institution policy |
| **Workflow position** | Generation, marking, moderation, prediction, risk, comments, reports |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'ai-report-gen-renderer' wired to CRUD API /api/exam-engine/ai-report-writer (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Compliance Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-compliance` |
| **examTab** | `compliance` |
| **Label** | Compliance Center |
| **Group** | Compliance |
| **Intended role** | Compliance Center — Compliance role workspace (compliance-checklist); not a generic exam-generation clone. |
| **Current archetype** | `compliance-checklist` (handler: `legacy`) |
| **Renderer** | `compliance-checklist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | compliance (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Execute Compliance Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | routeSubmodule auto-opens production 'compliance' (renderComplianceTab) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Audit Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-audit-center` |
| **examTab** | `audit-center` |
| **Label** | Audit Center |
| **Group** | Compliance |
| **Intended role** | Audit Center — Compliance role workspace (audit-trail); not a generic exam-generation clone. |
| **Current archetype** | `audit-trail` (handler: `workspace`) |
| **Renderer** | `audit-trail-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Audit Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'audit-trail-renderer' wired to CRUD API /api/exam-engine/audit-center (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Archives Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-archives` |
| **examTab** | `archives` |
| **Label** | Archives Center |
| **Group** | Compliance |
| **Intended role** | Archives Center — Compliance role workspace (archive-browser); not a generic exam-generation clone. |
| **Current archetype** | `archive-browser` (handler: `legacy`) |
| **Renderer** | `archive-browser-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | archives (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Execute Archives Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | routeSubmodule auto-opens production 'archives' (wireExamArchivePanel) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Recovery Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-recovery` |
| **examTab** | `recovery` |
| **Label** | Recovery Center |
| **Group** | Compliance |
| **Intended role** | Recovery Center — Compliance role workspace (recovery-console); not a generic exam-generation clone. |
| **Current archetype** | `recovery-console` (handler: `workspace`) |
| **Renderer** | `recovery-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Recovery Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'recovery-console-renderer' wired to CRUD API /api/exam-engine/recovery (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Backup Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-backup` |
| **examTab** | `backup-center` |
| **Label** | Backup Center |
| **Group** | Compliance |
| **Intended role** | Backup Center — Compliance role workspace (backup-console); not a generic exam-generation clone. |
| **Current archetype** | `backup-console` (handler: `workspace`) |
| **Renderer** | `backup-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Backup Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'backup-console-renderer' wired to CRUD API /api/exam-engine/backup-center (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### API Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-api-center` |
| **examTab** | `api-center` |
| **Label** | API Center |
| **Group** | Compliance |
| **Intended role** | API Center — Compliance role workspace (api-console); not a generic exam-generation clone. |
| **Current archetype** | `api-console` (handler: `workspace`) |
| **Renderer** | `api-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute API Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'api-console-renderer' wired to CRUD API /api/exam-engine/api-center (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Mobile Assessment Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-mobile` |
| **examTab** | `mobile-assessment` |
| **Label** | Mobile Assessment Center |
| **Group** | Compliance |
| **Intended role** | Mobile Assessment Center — Compliance role workspace (mobile-config); not a generic exam-generation clone. |
| **Current archetype** | `mobile-config` (handler: `workspace`) |
| **Renderer** | `mobile-config-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Mobile Assessment Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'mobile-config-renderer' wired to CRUD API /api/exam-engine/mobile-assessment (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Offline Assessment Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-offline` |
| **examTab** | `offline-assessment` |
| **Label** | Offline Assessment Center |
| **Group** | Compliance |
| **Intended role** | Offline Assessment Center — Compliance role workspace (offline-config); not a generic exam-generation clone. |
| **Current archetype** | `offline-config` (handler: `workspace`) |
| **Renderer** | `offline-config-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Offline Assessment Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'offline-config-renderer' wired to CRUD API /api/exam-engine/offline-assessment (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Integration Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-integration` |
| **examTab** | `integration` |
| **Label** | Integration Center |
| **Group** | Compliance |
| **Intended role** | Integration Center — Compliance role workspace (integration-console); not a generic exam-generation clone. |
| **Current archetype** | `integration-console` (handler: `workspace`) |
| **Renderer** | `integration-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Integration Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'integration-console-renderer' wired to CRUD API /api/exam-engine/integration (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Security Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-security-center` |
| **examTab** | `security-center` |
| **Label** | Security Center |
| **Group** | Compliance |
| **Intended role** | Security Center — Compliance role workspace (security-console); not a generic exam-generation clone. |
| **Current archetype** | `security-console` (handler: `workspace`) |
| **Renderer** | `security-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Security Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'security-console-renderer' wired to CRUD API /api/exam-engine/security-center (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Notifications Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-notifications` |
| **examTab** | `notifications` |
| **Label** | Notifications Center |
| **Group** | Compliance |
| **Intended role** | Notifications Center — Compliance role workspace (compliance); not a generic exam-generation clone. |
| **Current archetype** | `compliance` (handler: `external`) |
| **Renderer** | `compliance` (generic/legacy) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Notifications Center operations scoped to institution policy |
| **Workflow position** | Audit → Archives → Recovery → Backup → API → Security → Integration |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Exam-scoped embed in exam shell (rev243) — context passthrough + return to Exam Engine |
| **Recommended amendments** | None critical — enhance iframe isolation if needed |

### Dashboard Integration Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-dashboard-integration` |
| **examTab** | `dashboard-integration` |
| **Label** | Dashboard Integration Center |
| **Group** | Core |
| **Intended role** | Dashboard Integration Center — Core role workspace (integration-hub); not a generic exam-generation clone. |
| **Current archetype** | `integration-hub` (handler: `workspace`) |
| **Renderer** | `integration-hub-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Dashboard Integration Center operations scoped to institution policy |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'integration-hub-renderer' wired to CRUD API /api/exam-engine/dashboard-integration (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Settings Center

| Field | Content |
|-------|---------|
| **Module ID** | `exam-settings` |
| **examTab** | `settings` |
| **Label** | Settings Center |
| **Group** | Core |
| **Intended role** | Settings Center — Core role workspace (policy-config); not a generic exam-generation clone. |
| **Current archetype** | `policy-config` (handler: `legacy`) |
| **Renderer** | `policy-config-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | settings (handler exists) |
| **openLegacyPrimary** | yes |
| **Functional flow** | Execute Settings Center operations scoped to institution policy |
| **Workflow position** | Policy & governance foundation |
| **Dependencies** | Upstream: configuration · Downstream: dashboard |
| **Issues found** | routeSubmodule auto-opens production 'settings' (wireExamSettingsPanel) |
| **Recommended amendments** | Remove redundant workspace hop for primary path |

### Academic Calendar Integration

| Field | Content |
|-------|---------|
| **Module ID** | `exam-academic-calendar` |
| **examTab** | `academic-calendar` |
| **Label** | Academic Calendar Integration |
| **Group** | Extended |
| **Intended role** | Academic Calendar Integration — Extended role workspace (calendar-sync); not a generic exam-generation clone. |
| **Current archetype** | `calendar-sync` (handler: `workspace`) |
| **Renderer** | `calendar-sync-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Academic Calendar Integration operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'calendar-sync-renderer' wired to CRUD API /api/academic-engine/academic-calendar (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Learner Academic Profile Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-learner-profile` |
| **examTab** | `learner-profile` |
| **Label** | Learner Academic Profile Engine |
| **Group** | Extended |
| **Intended role** | Learner Academic Profile Engine — Extended role workspace (learner-profile); not a generic exam-generation clone. |
| **Current archetype** | `learner-profile` (handler: `workspace`) |
| **Renderer** | `learner-profile-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Learner Academic Profile Engine operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'learner-profile-renderer' wired to CRUD API /api/exam-engine/learner-profile (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Teacher Assessment Workbench

| Field | Content |
|-------|---------|
| **Module ID** | `exam-teacher-workbench` |
| **examTab** | `teacher-workbench` |
| **Label** | Teacher Assessment Workbench |
| **Group** | Extended |
| **Intended role** | Teacher Assessment Workbench — Extended role workspace (teacher-workbench); not a generic exam-generation clone. |
| **Current archetype** | `teacher-workbench` (handler: `workspace`) |
| **Renderer** | `teacher-workbench-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Teacher Assessment Workbench operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'teacher-workbench-renderer' wired to CRUD API /api/exam-engine/teacher-workbench (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### HOD Assessment Management

| Field | Content |
|-------|---------|
| **Module ID** | `exam-hod-assessment` |
| **examTab** | `hod-assessment` |
| **Label** | HOD Assessment Management |
| **Group** | Extended |
| **Intended role** | HOD Assessment Management — Extended role workspace (hod-dashboard); not a generic exam-generation clone. |
| **Current archetype** | `hod-dashboard` (handler: `workspace`) |
| **Renderer** | `hod-dashboard-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute HOD Assessment Management operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'hod-dashboard-renderer' wired to CRUD API /api/exam-engine/hod-assessment (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Principal Academic Oversight

| Field | Content |
|-------|---------|
| **Module ID** | `exam-principal-oversight` |
| **examTab** | `principal-oversight` |
| **Label** | Principal Academic Oversight |
| **Group** | Extended |
| **Intended role** | Principal Academic Oversight — Extended role workspace (principal-dashboard); not a generic exam-generation clone. |
| **Current archetype** | `principal-dashboard` (handler: `workspace`) |
| **Renderer** | `principal-dashboard-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Principal Academic Oversight operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'principal-dashboard-renderer' wired to CRUD API /api/exam-engine/principal-oversight (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Parent Academic Engagement

| Field | Content |
|-------|---------|
| **Module ID** | `exam-parent-engagement` |
| **examTab** | `parent-engagement` |
| **Label** | Parent Academic Engagement |
| **Group** | Extended |
| **Intended role** | Parent Academic Engagement — Extended role workspace (extended); not a generic exam-generation clone. |
| **Current archetype** | `extended` (handler: `external`) |
| **Renderer** | `extended` (generic/legacy) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Parent Academic Engagement operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Exam-scoped embed in exam shell (rev243) — context passthrough + return to Exam Engine |
| **Recommended amendments** | None critical — enhance iframe isolation if needed |

### Learner Academic Workspace

| Field | Content |
|-------|---------|
| **Module ID** | `exam-learner-workspace` |
| **examTab** | `learner-workspace` |
| **Label** | Learner Academic Workspace |
| **Group** | Extended |
| **Intended role** | Learner Academic Workspace — Extended role workspace (learner-portal); not a generic exam-generation clone. |
| **Current archetype** | `learner-portal` (handler: `workspace`) |
| **Renderer** | `learner-portal-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Learner Academic Workspace operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'learner-portal-renderer' wired to CRUD API /api/exam-engine/learner-workspace (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### National Benchmarking Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-national-benchmarking` |
| **examTab** | `national-benchmarking` |
| **Label** | National Benchmarking Engine |
| **Group** | Extended |
| **Intended role** | National Benchmarking Engine — Extended role workspace (benchmarking-engine); not a generic exam-generation clone. |
| **Current archetype** | `benchmarking-engine` (handler: `workspace`) |
| **Renderer** | `benchmarking-engine-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute National Benchmarking Engine operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'benchmarking-engine-renderer' wired to CRUD API /api/exam-engine/national-benchmarking (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Academic Risk Management Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-risk-management` |
| **examTab** | `risk-management` |
| **Label** | Academic Risk Management Engine |
| **Group** | Extended |
| **Intended role** | Academic Risk Management Engine — Extended role workspace (risk-dashboard); not a generic exam-generation clone. |
| **Current archetype** | `risk-dashboard` (handler: `workspace`) |
| **Renderer** | `risk-dashboard-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Academic Risk Management Engine operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'risk-dashboard-renderer' wired to CRUD API /api/exam-engine/risk-management (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Examination Disaster Recovery

| Field | Content |
|-------|---------|
| **Module ID** | `exam-disaster-recovery` |
| **examTab** | `disaster-recovery` |
| **Label** | Examination Disaster Recovery |
| **Group** | Extended |
| **Intended role** | Examination Disaster Recovery — Extended role workspace (disaster-recovery); not a generic exam-generation clone. |
| **Current archetype** | `disaster-recovery` (handler: `workspace`) |
| **Renderer** | `disaster-recovery-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Examination Disaster Recovery operations scoped to institution policy |
| **Workflow position** | Calendar, profiles, teacher/HOD/principal/parent/learner workspaces |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'disaster-recovery-renderer' wired to CRUD API /api/exam-engine/disaster-recovery (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Assessment Factory Marketplace

| Field | Content |
|-------|---------|
| **Module ID** | `exam-marketplace` |
| **examTab** | `marketplace` |
| **Label** | Assessment Factory Marketplace |
| **Group** | Enterprise+ |
| **Intended role** | Assessment Factory Marketplace — Enterprise+ role workspace (marketplace-hub); not a generic exam-generation clone. |
| **Current archetype** | `marketplace-hub` (handler: `workspace`) |
| **Renderer** | `marketplace-hub-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Assessment Factory Marketplace operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'marketplace-hub-renderer' wired to CRUD API /api/exam-engine/marketplace (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Exam Version Control

| Field | Content |
|-------|---------|
| **Module ID** | `exam-version-control` |
| **examTab** | `version-control` |
| **Label** | Exam Version Control |
| **Group** | Enterprise+ |
| **Intended role** | Exam Version Control — Enterprise+ role workspace (version-control); not a generic exam-generation clone. |
| **Current archetype** | `version-control` (handler: `workspace`) |
| **Renderer** | `version-control-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Exam Version Control operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'version-control-renderer' wired to CRUD API /api/exam-engine/version-control (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Assessment Dependency Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-dependency-engine` |
| **examTab** | `dependency-engine` |
| **Label** | Assessment Dependency Engine |
| **Group** | Enterprise+ |
| **Intended role** | Assessment Dependency Engine — Enterprise+ role workspace (dependency-graph); not a generic exam-generation clone. |
| **Current archetype** | `dependency-graph` (handler: `workspace`) |
| **Renderer** | `dependency-graph-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Assessment Dependency Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'dependency-graph-renderer' wired to CRUD API /api/exam-engine/dependency-engine (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Smart Paper Balancing

| Field | Content |
|-------|---------|
| **Module ID** | `exam-paper-balancing` |
| **examTab** | `paper-balancing` |
| **Label** | Smart Paper Balancing |
| **Group** | Enterprise+ |
| **Intended role** | Smart Paper Balancing — Enterprise+ role workspace (paper-balancer); not a generic exam-generation clone. |
| **Current archetype** | `paper-balancer` (handler: `workspace`) |
| **Renderer** | `paper-balancer-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Smart Paper Balancing operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'paper-balancer-renderer' wired to CRUD API /api/exam-engine/paper-balancing (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Question Exposure Control

| Field | Content |
|-------|---------|
| **Module ID** | `exam-exposure-control` |
| **examTab** | `exposure-control` |
| **Label** | Question Exposure Control |
| **Group** | Enterprise+ |
| **Intended role** | Question Exposure Control — Enterprise+ role workspace (exposure-monitor); not a generic exam-generation clone. |
| **Current archetype** | `exposure-monitor` (handler: `workspace`) |
| **Renderer** | `exposure-monitor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Question Exposure Control operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'exposure-monitor-renderer' wired to CRUD API /api/exam-engine/exposure-control (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Learner Response Analytics

| Field | Content |
|-------|---------|
| **Module ID** | `exam-response-analytics` |
| **examTab** | `response-analytics` |
| **Label** | Learner Response Analytics |
| **Group** | Enterprise+ |
| **Intended role** | Learner Response Analytics — Enterprise+ role workspace (response-analytics); not a generic exam-generation clone. |
| **Current archetype** | `response-analytics` (handler: `workspace`) |
| **Renderer** | `response-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Learner Response Analytics operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'response-analytics-renderer' wired to CRUD API /api/exam-engine/response-analytics (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Item Analysis Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-item-analysis` |
| **examTab** | `item-analysis` |
| **Label** | Item Analysis Engine |
| **Group** | Enterprise+ |
| **Intended role** | Item Analysis Engine — Enterprise+ role workspace (item-analysis); not a generic exam-generation clone. |
| **Current archetype** | `item-analysis` (handler: `workspace`) |
| **Renderer** | `item-analysis-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Item Analysis Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'item-analysis-renderer' wired to CRUD API /api/exam-engine/item-analysis (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Exam Quality Assurance Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-quality-assurance` |
| **examTab** | `quality-assurance` |
| **Label** | Exam Quality Assurance Engine |
| **Group** | Enterprise+ |
| **Intended role** | Exam Quality Assurance Engine — Enterprise+ role workspace (qa-checklist); not a generic exam-generation clone. |
| **Current archetype** | `qa-checklist` (handler: `workspace`) |
| **Renderer** | `qa-checklist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Exam Quality Assurance Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'qa-checklist-renderer' wired to CRUD API /api/exam-engine/quality-assurance (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Exam Security Classification

| Field | Content |
|-------|---------|
| **Module ID** | `exam-security-classification` |
| **examTab** | `security-classification` |
| **Label** | Exam Security Classification |
| **Group** | Enterprise+ |
| **Intended role** | Exam Security Classification — Enterprise+ role workspace (classification-matrix); not a generic exam-generation clone. |
| **Current archetype** | `classification-matrix` (handler: `workspace`) |
| **Renderer** | `classification-matrix-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Exam Security Classification operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'classification-matrix-renderer' wired to CRUD API /api/exam-engine/security-classification (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Assessment Collaboration Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-collaboration` |
| **examTab** | `collaboration` |
| **Label** | Assessment Collaboration Engine |
| **Group** | Enterprise+ |
| **Intended role** | Assessment Collaboration Engine — Enterprise+ role workspace (collaboration-hub); not a generic exam-generation clone. |
| **Current archetype** | `collaboration-hub` (handler: `workspace`) |
| **Renderer** | `collaboration-hub-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Assessment Collaboration Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'collaboration-hub-renderer' wired to CRUD API /api/exam-engine/collaboration (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Digital Examination Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-digital-exam` |
| **examTab** | `digital-exam` |
| **Label** | Digital Examination Engine |
| **Group** | Enterprise+ |
| **Intended role** | Secure CBT — session start, lockdown, submit, marks integration. |
| **Current archetype** | `cbt-runtime` (handler: `workspace`) |
| **Renderer** | `cbt-runtime-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Validate lockdown → Run session → Push marks |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: exam-generation · Downstream: exam-entry, marking |
| **Issues found** | Dedicated renderer 'cbt-runtime-renderer' wired to CRUD API /api/exam-engine/digital-exam (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Question Randomization Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-randomization` |
| **examTab** | `randomization` |
| **Label** | Question Randomization Engine |
| **Group** | Enterprise+ |
| **Intended role** | Question Randomization Engine — Enterprise+ role workspace (randomization-config); not a generic exam-generation clone. |
| **Current archetype** | `randomization-config` (handler: `workspace`) |
| **Renderer** | `randomization-config-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Question Randomization Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'randomization-config-renderer' wired to CRUD API /api/exam-engine/randomization (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Academic Intervention Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-intervention` |
| **examTab** | `intervention` |
| **Label** | Academic Intervention Engine |
| **Group** | Enterprise+ |
| **Intended role** | Academic Intervention Engine — Enterprise+ role workspace (intervention-engine); not a generic exam-generation clone. |
| **Current archetype** | `intervention-engine` (handler: `workspace`) |
| **Renderer** | `intervention-engine-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Academic Intervention Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'intervention-engine-renderer' wired to CRUD API /api/exam-engine/intervention (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Comment Bank Engine

| Field | Content |
|-------|---------|
| **Module ID** | `exam-comment-bank` |
| **examTab** | `comment-bank` |
| **Label** | Comment Bank Engine |
| **Group** | Enterprise+ |
| **Intended role** | Comment Bank Engine — Enterprise+ role workspace (comment-bank); not a generic exam-generation clone. |
| **Current archetype** | `comment-bank` (handler: `workspace`) |
| **Renderer** | `comment-bank-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Comment Bank Engine operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'comment-bank-renderer' wired to CRUD API /api/exam-engine/comment-bank (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

### Examination Event Bus

| Field | Content |
|-------|---------|
| **Module ID** | `exam-event-bus` |
| **examTab** | `event-bus` |
| **Label** | Examination Event Bus |
| **Group** | Enterprise+ |
| **Intended role** | Examination Event Bus — Enterprise+ role workspace (event-bus-console); not a generic exam-generation clone. |
| **Current archetype** | `event-bus-console` (handler: `workspace`) |
| **Renderer** | `event-bus-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (56 flows, 0 panels) |
| **UI status** | **working** |
| **Production tab** | — |
| **openLegacyPrimary** | no |
| **Functional flow** | Execute Examination Event Bus operations scoped to institution policy |
| **Workflow position** | Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus |
| **Dependencies** | Upstream: configuration, dashboard · Downstream: dashboard |
| **Issues found** | Dedicated renderer 'event-bus-console-renderer' wired to CRUD API /api/exam-engine/event-bus (list/create/approve/archive, rev243) |
| **Recommended amendments** | Deepen module-specific business rules beyond file-store CRUD |

