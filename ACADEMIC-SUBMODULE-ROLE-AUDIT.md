# Academic Submodule Role Audit

Generated: 2026-06-06 (rev243 academic-engine CRUD APIs + wired renderers)

## Executive summary

| Metric | Count |
|--------|------:|
| Total academic modules | 39 |
| **Working** (API-wired dedicated renderers) | 39 |
| **Partial** | 0 |
| Dedicated renderers | 39 |
| Enterprise compliant | 39 / 39 |

## Per-module audit

### Academic Dashboard

| Field | Content |
|-------|---------|
| **Module ID** | `academic-dashboard` |
| **examTab** | `academic-dashboard` |
| **Group** | Academic Operations |
| **Archetype** | `command-centre` |
| **Renderer** | `command-centre-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-dashboard` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Curriculum Management

| Field | Content |
|-------|---------|
| **Module ID** | `academic-curriculum-management` |
| **examTab** | `curriculum-management` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/curriculum-management` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Learning Areas

| Field | Content |
|-------|---------|
| **Module ID** | `academic-learning-areas` |
| **examTab** | `learning-areas` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/learning-areas` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Strands

| Field | Content |
|-------|---------|
| **Module ID** | `academic-strands` |
| **examTab** | `strands` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/strands` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Sub-Strands

| Field | Content |
|-------|---------|
| **Module ID** | `academic-sub-strands` |
| **examTab** | `sub-strands` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/sub-strands` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Competencies

| Field | Content |
|-------|---------|
| **Module ID** | `academic-competencies` |
| **examTab** | `competencies` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/competencies` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Values

| Field | Content |
|-------|---------|
| **Module ID** | `academic-values` |
| **examTab** | `values` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/values` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### PCIs

| Field | Content |
|-------|---------|
| **Module ID** | `academic-pcis` |
| **examTab** | `pcis` |
| **Group** | Curriculum |
| **Archetype** | `curriculum-editor` |
| **Renderer** | `curriculum-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/pcis` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Curriculum Coverage

| Field | Content |
|-------|---------|
| **Module ID** | `academic-curriculum-coverage` |
| **examTab** | `curriculum-coverage` |
| **Group** | Curriculum |
| **Archetype** | `cbc-analytics` |
| **Renderer** | `cbc-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/curriculum-coverage` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Schemes of Work

| Field | Content |
|-------|---------|
| **Module ID** | `academic-schemes-of-work` |
| **examTab** | `schemes-of-work` |
| **Group** | Teaching |
| **Archetype** | `scheme-builder` |
| **Renderer** | `scheme-builder-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/schemes-of-work` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Lesson Plans

| Field | Content |
|-------|---------|
| **Module ID** | `academic-lesson-plans` |
| **examTab** | `lesson-plans` |
| **Group** | Teaching |
| **Archetype** | `notes-editor` |
| **Renderer** | `notes-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/lesson-plans` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Teaching Resources

| Field | Content |
|-------|---------|
| **Module ID** | `academic-teaching-resources` |
| **examTab** | `teaching-resources` |
| **Group** | Teaching |
| **Archetype** | `resource-library` |
| **Renderer** | `resource-library-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/teaching-resources` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Teacher Notes

| Field | Content |
|-------|---------|
| **Module ID** | `academic-teacher-notes` |
| **examTab** | `academic-teacher-notes` |
| **Group** | Teaching |
| **Archetype** | `notes-editor` |
| **Renderer** | `notes-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-teacher-notes` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Learner Notes

| Field | Content |
|-------|---------|
| **Module ID** | `academic-learner-notes` |
| **examTab** | `academic-learner-notes` |
| **Group** | Teaching |
| **Archetype** | `notes-editor` |
| **Renderer** | `notes-editor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-learner-notes` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Reference Materials

| Field | Content |
|-------|---------|
| **Module ID** | `academic-reference-materials` |
| **examTab** | `academic-reference-materials` |
| **Group** | Teaching |
| **Archetype** | `resource-library` |
| **Renderer** | `resource-library-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-reference-materials` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Digital Library

| Field | Content |
|-------|---------|
| **Module ID** | `academic-digital-library` |
| **examTab** | `academic-digital-library` |
| **Group** | Teaching |
| **Archetype** | `resource-library` |
| **Renderer** | `resource-library-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-digital-library` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Class Management

| Field | Content |
|-------|---------|
| **Module ID** | `academic-class-management` |
| **examTab** | `class-management` |
| **Group** | Academic Operations |
| **Archetype** | `operations-command` |
| **Renderer** | `operations-command-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/class-management` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Subject Allocation

| Field | Content |
|-------|---------|
| **Module ID** | `academic-subject-allocation` |
| **examTab** | `subject-allocation` |
| **Group** | Academic Operations |
| **Archetype** | `planning-calendar` |
| **Renderer** | `planning-calendar-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/subject-allocation` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Timetabling

| Field | Content |
|-------|---------|
| **Module ID** | `academic-timetabling` |
| **examTab** | `academic-timetabling` |
| **Group** | Academic Operations |
| **Archetype** | `schedule-grid` |
| **Renderer** | `schedule-grid-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-timetabling` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Calendar

| Field | Content |
|-------|---------|
| **Module ID** | `academic-calendar` |
| **examTab** | `academic-calendar-mgmt` |
| **Group** | Academic Operations |
| **Archetype** | `calendar-sync` |
| **Renderer** | `calendar-sync-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-calendar-mgmt` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Learner Academic Profiles

| Field | Content |
|-------|---------|
| **Module ID** | `academic-learner-profiles` |
| **examTab** | `academic-learner-profiles` |
| **Group** | Learner Academic Management |
| **Archetype** | `learner-profile` |
| **Renderer** | `learner-profile-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-learner-profiles` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Enrollment

| Field | Content |
|-------|---------|
| **Module ID** | `academic-enrollment` |
| **examTab** | `academic-enrollment` |
| **Group** | Learner Academic Management |
| **Archetype** | `registration-desk` |
| **Renderer** | `registration-desk-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-enrollment` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Attendance

| Field | Content |
|-------|---------|
| **Module ID** | `academic-attendance` |
| **examTab** | `academic-attendance` |
| **Group** | Learner Academic Management |
| **Archetype** | `attendance-roster` |
| **Renderer** | `attendance-roster-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-attendance` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Progress Tracking

| Field | Content |
|-------|---------|
| **Module ID** | `academic-progress-tracking` |
| **examTab** | `academic-progress-tracking` |
| **Group** | Learner Academic Management |
| **Archetype** | `competency-tracker` |
| **Renderer** | `competency-tracker-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-progress-tracking` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Interventions

| Field | Content |
|-------|---------|
| **Module ID** | `academic-interventions` |
| **examTab** | `academic-interventions` |
| **Group** | Learner Academic Management |
| **Archetype** | `intervention-engine` |
| **Renderer** | `intervention-engine-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-interventions` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Analytics Center

| Field | Content |
|-------|---------|
| **Module ID** | `academic-analytics-center` |
| **examTab** | `academic-analytics-center` |
| **Group** | Academic Analytics |
| **Archetype** | `institutional-analytics` |
| **Renderer** | `institutional-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-analytics-center` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic CBC Analytics

| Field | Content |
|-------|---------|
| **Module ID** | `academic-cbc-analytics` |
| **examTab** | `academic-cbc-analytics` |
| **Group** | Academic Analytics |
| **Archetype** | `cbc-analytics` |
| **Renderer** | `cbc-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-cbc-analytics` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Competency Analytics

| Field | Content |
|-------|---------|
| **Module ID** | `academic-competency-analytics` |
| **examTab** | `academic-competency-analytics` |
| **Group** | Academic Analytics |
| **Archetype** | `competency-analytics` |
| **Renderer** | `competency-analytics-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-competency-analytics` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Performance Reports

| Field | Content |
|-------|---------|
| **Module ID** | `academic-performance-reports` |
| **examTab** | `academic-performance-reports` |
| **Group** | Academic Analytics |
| **Archetype** | `report-builder` |
| **Renderer** | `report-builder-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-performance-reports` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic AI Assistant

| Field | Content |
|-------|---------|
| **Module ID** | `academic-ai-assistant` |
| **examTab** | `academic-ai-assistant` |
| **Group** | Academic AI |
| **Archetype** | `ai-assistant` |
| **Renderer** | `ai-assistant-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-ai-assistant` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### AI Lesson Planner

| Field | Content |
|-------|---------|
| **Module ID** | `academic-ai-lesson-planner` |
| **examTab** | `academic-ai-lesson-planner` |
| **Group** | Academic AI |
| **Archetype** | `ai-paper-assist` |
| **Renderer** | `ai-paper-assist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-ai-lesson-planner` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### AI Competency Insights

| Field | Content |
|-------|---------|
| **Module ID** | `academic-ai-competency-insights` |
| **examTab** | `academic-ai-competency-insights` |
| **Group** | Academic AI |
| **Archetype** | `ai-predictor` |
| **Renderer** | `ai-predictor-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-ai-competency-insights` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic AI Risk Detector

| Field | Content |
|-------|---------|
| **Module ID** | `academic-ai-risk-detector` |
| **examTab** | `academic-ai-risk-detector` |
| **Group** | Academic AI |
| **Archetype** | `ai-risk-detector` |
| **Renderer** | `ai-risk-detector-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-ai-risk-detector` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Governance Center

| Field | Content |
|-------|---------|
| **Module ID** | `academic-governance` |
| **examTab** | `academic-governance` |
| **Group** | Academic Governance |
| **Archetype** | `governance-gates` |
| **Renderer** | `governance-gates-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-governance` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Approval Matrix

| Field | Content |
|-------|---------|
| **Module ID** | `academic-approval-matrix` |
| **examTab** | `academic-approval-matrix` |
| **Group** | Academic Governance |
| **Archetype** | `approval-matrix` |
| **Renderer** | `approval-matrix-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-approval-matrix` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Audit Center

| Field | Content |
|-------|---------|
| **Module ID** | `academic-audit-center` |
| **examTab** | `academic-audit-center` |
| **Group** | Academic Governance |
| **Archetype** | `audit-trail` |
| **Renderer** | `audit-trail-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-audit-center` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Compliance

| Field | Content |
|-------|---------|
| **Module ID** | `academic-compliance` |
| **examTab** | `academic-compliance` |
| **Group** | Academic Governance |
| **Archetype** | `compliance-checklist` |
| **Renderer** | `compliance-checklist-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-compliance` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Archive

| Field | Content |
|-------|---------|
| **Module ID** | `academic-archive` |
| **examTab** | `academic-archive` |
| **Group** | Academic Governance |
| **Archetype** | `archive-browser` |
| **Renderer** | `archive-browser-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-archive` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

### Academic Recovery

| Field | Content |
|-------|---------|
| **Module ID** | `academic-recovery` |
| **examTab** | `academic-recovery` |
| **Group** | Academic Governance |
| **Archetype** | `recovery-console` |
| **Renderer** | `recovery-console-renderer` (dedicated) |
| **Enterprise compliance** | **PASS** (52 flows) |
| **API endpoints** | `GET/POST /api/academic-engine/academic-recovery` · list · kpis · approve · archive · restore |
| **UI status** | **working** |

