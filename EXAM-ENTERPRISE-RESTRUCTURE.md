# IMIS Examination & Assessment Enterprise Restructure (rev299)

## Overview

Enterprise restructure of the IMIS Examination & Assessment module into **10 visible menu groups**, with backend-only services hidden from the sidebar but still routable. Dashboard focus tabs render live widget cards with demo fallbacks.

## 10 Menu Groups

| # | Group | Focus key |
|---|-------|-----------|
| 1 | Dashboard | `dashboard` |
| 2 | Exam Planning | `exam-planning` |
| 3 | Exam Creation | `exam-creation` |
| 4 | Marking & Entry | `marking-entry` |
| 5 | Results Processing | `results-processing` |
| 6 | CBC Assessment | `cbc-assessment` |
| 7 | Communication | `communication` |
| 8 | Analytics | `analytics` |
| 9 | AI Academic Intelligence | `ai-intelligence` |
| 10 | Exam Archives | `exam-archives` |

Source: `public/js/imis-exam-engine-registry.js` (`FOCUS_ORDER`, `MODULES`).

## Hidden Backend Services

Operational modules with `backendOnly: true` / `BACKEND_ONLY_TABS` — hidden from sidebar, still API-routable:

- dashboard-integration, settings, workflow, approval-matrix, workflow-orchestration
- assessment-lifecycle, competency-evidence, dependency-engine, event-bus, collaboration
- paper-balancing, security-classification, api-center, integration, security-center
- backup-center, recovery, audit-center, marketplace, configuration, curriculum-mapping
- assessment-framework, data-quality, operations-center, enterprise-search, exposure-control
- intervention-management, learner-growth, report-templates, document-generation
- print-management, workflow-governance, version-control, offline-assessment, external-exam-integration

## Dashboard Widgets

**API:** `GET /api/exam-engine/dashboard-widgets?institution_id=N`

**Metrics:** exams generated/conducted, assessments conducted, marks entered, results published, CBC competencies assessed, learners at risk, average score, top/weakest subject.

**Fallback:** When live DB counts are zero/sparse, `buildLiveDashboardWidgets` merges with `buildDashboardWidgetsDemo()` (`source: demo_fallback` or `live+demo`).

**Hub tabs with widget cards:** `dashboard`, `outcome-engine`, `cbc-competency-dashboard`, `examination-analytics-dashboard`, `assessment-analytics-dashboard`, `exam-command-center`.

Client never displays 0 / N/A / No Data in demo mode — `sanitizeWidgetCards` uses demo fallback values.

## Demo Data Scope

**Exam types (14):** CAT, Weekly Test, Monthly Test, Mid-Term, End-Term, End-Year, Mock, KCSE Practice, KPSEA Practice, KJSEA Practice, CBC Assessment, Oral Assessment, Practical Assessment, Project Assessment.

**Subjects:** English, Kiswahili, Mathematics, Integrated Science, Social Studies, Pre-Technical Studies, Agriculture, CRE, Business Studies, Computer Science.

**Approval workflow:** Draft → Submitted → Returned → Approved → Published → Archived.

**Key tab payloads:** bulk-exam-generator, blueprint-engine, exam-malpractice, assessment-calendar, bulk-marks-upload, merit-list, parent-results-portal, exam-command-center, plus all dashboard focus tabs.

**Endpoints:** `GET /api/exam-engine/demo-data/preview`, `POST /api/exam-engine/demo-data`, `POST /api/exam-engine/demo-data/seed-all`.

## Role Gating

County / National analytics (`county-analytics`, `national-analytics`, `national-benchmarking`) require `SUPER_SYSTEM_DEVELOPER`, `SYSTEM_DEVELOPER`, or `MOD`.

Filtered in:
- `IMIS_EXAM_ENGINE_REGISTRY.getSidebarSubmodules()` → `isModuleRoleAllowed()`
- `dashboard.js` → `isSidebarSubmoduleAllowed()`

## Multi-Tenant

All exam-engine routes resolve institution via `requireInstitutionScope()` / `resolveInstitution()`. Demo seed items include `institution_id`. DB queries filter `WHERE institution_id = ?`.

## Manifest

`config/exam-academic-module-manifest.js` (rev299) parses both registries via regex (`mod({` and `{` patterns). Run `node -e "const m=require('./config/exam-academic-module-manifest'); console.log(m.MANIFEST.counts)"` to verify counts.

## QA Checklist

| Item | Status |
|------|--------|
| 10 menu groups in registry | **PASS** |
| Backend-only modules hidden from sidebar | **PASS** |
| Dashboard widget cards on focus tabs | **PASS** |
| Demo fallback when live counts sparse | **PASS** |
| Generic panels (bulk/OCR/repo/AI/comm/analytics) | **PASS** |
| DEMO_EXAM_TYPES full list (14 types) | **PASS** |
| byTab demo payloads for new tabs | **PASS** |
| Approval workflow statuses in demo | **PASS** |
| Demo subjects list | **PASS** |
| County/national hidden for non-super roles | **PASS** |
| Manifest sync (rev299, parses registry) | **PASS** |
| institution_id on routes & seed items | **PASS** |
| Cache bumps (hub/registry v299) | **PASS** |

## Key Files

- `public/js/imis-exam-engine-registry.js` — menu registry rev299
- `public/js/imis-exam-workspace-hub.js` — hub panels & widget cards rev299
- `public/css/imis-exam-sidebar-rev299.css` — compact 16px sidebar
- `public/css/imis-exam-workspace-rev296.css` — widget grid styles
- `routes/exam-engine.js` — dashboard-widgets API, live+demo merge
- `src/services/cbcCurriculumCatalogService.js` — demo payloads
- `config/exam-academic-module-manifest.js` — manifest rev299
- `public/dashboard.html` — script/css v299 links
