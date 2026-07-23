# IMIS Exam Module — Blueprint Alignment (Rev 280)

**Author blueprint:** `IMIS-EXAM-MODULE-CURSOR-BLUEPRINT.docx` (also in project root)  
**Submodule reference:** `EXAMINATION-ASSESSMENT-SUBMODULE-REPORT.docx`  
**Registry source:** `public/js/imis-exam-engine-registry.js` (rev299)

---

## Blueprint headline numbers

| Metric | Count |
|--------|-------|
| Total submodules (visible) | 88 |
| Backend services (Appendix A) | 29 |
| Status: MISSING (to build) | 65 |
| Status: PARTIAL (extend) | 15 |
| Status: LIVE (preserve) | 8 |

**LIVE modules (do not break):** `exam-generation`, `question-bank`, `exam-entry`, `gradebook`, `report-cards` (assessment-reports), `archives`, `analytics`, `ai-copilot` / `ai-assistant`

---

## Critical architectural rules (from blueprint §1)

1. **Navigation:** 10 categorised groups — not a flat 18-tab chip bar. Sidebar registry (`IMIS_EXAM_ENGINE_REGISTRY`) already defines 10 groups; blueprint also specifies `EXAM_NAV_CATEGORIES` inside `renderCbcCurriculumEditor` for legacy tab navigation.
2. **Layout:** Horizontal-first — KPI strip, chart row side-by-side, gap ≤ 0.5rem. Exam Generation = 3-panel (metadata | questions | scheme/preview).
3. **Pipeline:** Every module exposes `upstreamDeps`, `downstreamDeps`, `workflowStatus`, `approvalStage`, `institutionId`.
4. **Approval chain:** Teacher → HoD → Deputy Principal → Principal (horizontal UI).
5. **Never rewrite** legacy Exam Generation paper engine — extend only (QR, serial, watermark).

---

## Current implementation vs blueprint

| Blueprint requirement | Current state |
|----------------------|---------------|
| 10 sidebar groups, 88 items | ✅ Registry + sidebar (rev299) |
| Backend-only engines hidden | ✅ `backendOnly` in registry |
| Legacy exam-generation UI | ✅ Routed via `openLegacyExamTab` (rev301) |
| Enterprise shell for other modules | ⚠️ Partial — universal workspace fallback (rev300) |
| 6 dashboard submodules enterprise-grade | ⚠️ Hub widgets exist; blueprint wants dedicated `imis-exam-dashboards.js` |
| `EXAM_NAV_CATEGORIES` in dashboard.js | ❌ Still uses legacy `tabDefs` (~18 tabs) inside `renderCbcCurriculumEditor` |
| Phase 2–6 module renderers | ❌ Mostly MISSING per blueprint gap table |
| DB tables (registrations, seating, etc.) | ❌ Blueprint Phase 2 schema not fully migrated |

---

## Phased roadmap (blueprint §7)

| Phase | Focus | Timeline |
|-------|--------|----------|
| **P1** | Navigation shell, layout CSS, 6 dashboards | Week 1–2 |
| **P2** | Exam Planning (8) + Marking & Entry (9) + Results (13) | Week 3–6 |
| **P3** | CBC Assessment (7) + Communication (6) | Week 7–8 |
| **P4** | Analytics (12) + remaining Exam Creation | Week 9–10 |
| **P5** | AI Intelligence (10) + Archives (5) | Week 11–12 |
| **P6** | Backend services, optimization, QA gates | Week 13+ |

---

## Files blueprint expects (new)

- `public/js/imis-exam-engine-nav.js` — category + sub-tab nav
- `public/js/imis-exam-dashboards.js` — 6 dashboard builders
- `public/js/imis-exam-planning.js` — 8 planning renderers
- `public/js/imis-exam-marking.js` — 9 marking renderers
- `public/js/imis-exam-results.js` — 13 results renderers
- `routes/exam-planning.js`, `exam-marking.js`, `exam-results.js`
- CSS append to `imis-dashboard-intel-rev270.css` (layout tokens, KPI strip, 3-panel workspace)

---

## How the two Word documents work together

| Document | Use for |
|----------|---------|
| **IMIS-EXAM-MODULE-CURSOR-BLUEPRINT.docx** | What to build, gap status, Cursor directives, phases, DB/API specs, layout rules |
| **EXAMINATION-ASSESSMENT-SUBMODULE-REPORT.docx** | What each submodule *means* — purpose, users, workflow, connections, edit notes |

**Workflow for you:** Edit purpose/behaviour in the Submodule Report → implement gaps using Blueprint Phase + file list → tick Quality Gates (§8) before merge.

---

## Recommended immediate next step (P1)

1. Add `EXAM_NAV_CATEGORIES` to `dashboard.js` (preserve all existing tab IDs in grouped structure).
2. Create `imis-exam-dashboards.js` with 6 horizontal dashboard renderers + demo fallback.
3. Append blueprint layout CSS (KPI strip, chart row, approval chain).
4. Keep `IMIS_EXAM_ENGINE_REGISTRY` sidebar as primary navigation; sync tab IDs with `EXAM_NAV_CATEGORIES`.

---

*Generated for alignment with Edwin Onyango blueprint Rev 280, June 2026.*
