# IMIS Academic Engine Submodule — Cursor Implementation Instructions
**Generated:** 2026-06-06 | **Scope:** rev242 | **Author:** Edwin Onyango-Mwendegu

---

## OVERVIEW

The Academic Engine complements the Examination Engine with curriculum, teaching, learner management, analytics, AI, and governance submodules. All modules use the same **Enterprise Enforcement Layer** as examination modules.

### Key Files

```
imis-exam-academic-engine-registry.js   → 39 academic submodules
imis-exam-dedicated-renderers.js        → dedicated renderer per archetype
imis-exam-enterprise-layer.js           → lifecycle, panels, dependency validation
imis-exam-module-specs.js               → enrichWithEnterprise() for all specs
imis-exam-engine.js                     → routeSubmodule + validateBeforeAction
```

---

## ACADEMIC MODULE GROUPS

### Curriculum (8 modules)
Curriculum Management, Learning Areas, Strands, Sub-Strands, Competencies, Values, PCIs, Curriculum Coverage

### Teaching (7 modules)
Schemes of Work, Lesson Plans, Teaching Resources, Teacher Notes, Learner Notes, Reference Materials, Academic Digital Library

### Academic Operations (4 modules)
Class Management, Subject Allocation, Academic Timetabling, Academic Calendar

### Learner Academic Management (5 modules)
Learner Academic Profiles, Academic Enrollment, Academic Attendance, Progress Tracking, Academic Interventions

### Academic Analytics (4 modules)
Academic Analytics Center, Academic CBC Analytics, Academic Competency Analytics, Academic Performance Reports

### Academic AI (4 modules)
Academic AI Assistant, AI Lesson Planner, AI Competency Insights, Academic AI Risk Detector

### Academic Governance (7 modules)
Academic Governance Center, Academic Approval Matrix, Academic Audit Center, Academic Compliance, Academic Archive, Academic Recovery, Academic Dashboard

---

## ENTERPRISE ENFORCEMENT LAYER (MANDATORY)

- NO generic UI scaffolds — every submodule needs Dedicated Renderer with 7 enterprise panels
- Every module independently functional (CRUD+Approve+Audit+Archive+Recover+Report+Analyze)
- Every module 20+ flows across Functional, Governance, Workflow, Analytics, AI, Audit, Recovery, Security
- Event-driven architecture — `IMIS_EXAM_EVENT_BUS.publish/subscribe`
- Dependency validation before actions — `IMIS_EXAM_ENGINE.validateBeforeAction()`
- Lifecycle: Draft→Pending Review→Under Review→Approved→Rejected→Published→Executed→Completed→Archived→Recovered
- Workspace panels: Operations, Workflow, Analytics, AI, Audit, Archive, Recovery
- Dashboard hooks: kpis(), analytics(), events(), alerts(), risks(), notifications()
- Integration with Examination/Analytics/AI/Workflow/Security/Archive/Audit engines

---

## API STUBS

Base: `/api/exam-engine/{module-id}/health` and `/list` — see `routes/exam-engine.js`

---

## AUDIT

Run: `node scripts/generate-academic-audit.js` → `ACADEMIC-SUBMODULE-ROLE-AUDIT.md`

---

*End of Academic Cursor Instructions | rev242*
