# THE-IMIS Exam Entry & Result Processing — Read-Only Code Map (for review)

Generated for Joel Omino batch-hang / marks-entry investigation. **Export index only — no code rewritten.**

---

## STEP 0 Evidence (production, 25 Jul 2026 ~16:30 EAT)

| Check | Result |
|-------|--------|
| `listBatches` API (inst=3) | **13 rows in 40ms** — NOT hanging server-side |
| VPS RAM | 5.2 GiB available, **0 swap used** |
| Disk | 47% used (52G free) |
| Container CPU | ~1.4% idle |
| App logs (30m) | No ERROR 1038 / OOM in recent window |
| G9 marks batch #56 (before restore run) | 274 learners, 731 rows |

**Conclusion:** Batch-list **API is healthy**. Hang is **browser main-thread blocking** (dashboard `/performance` 13.9s, `/status` 7.25s competing with workflow JS) + prior merit render bug (`isScoped` TDZ, fixed v272). Not current RAM exhaustion.

---

## Part 1 — Batch Status

| File | Lines | Initial-load functions |
|------|-------|------------------------|
| `public/js/imis-exam-workflow-pipeline.js` | ~30,700 | `loadBatches()`, `warmCache()`, `renderBatchStatus()`, `wire()` |
| `src/services/examWorkflowPipelineService.js` | ~9,460 | `listBatches()` (L1865), `loadBatchWorkflowStatusBulk()` |
| `routes/exam-workflow-pipeline.js` | ~800 | `GET /api/exam-engine/workflow/batches` |

**Joel-specific branches:** YES — `isJoelOminoInstitution()`, `filterJoelOminoBatches()`, batch seed guard (L18537+)

---

## Part 2 — Exam Malpractice Management

| File | Lines | Initial-load functions |
|------|-------|------------------------|
| `public/js/imis-exam-workflow-pipeline.js` | (same) | `renderMalpractice()`, `loadMalpracticeRecords()` |
| `src/services/examWorkflowPipelineService.js` | | malpractice CRUD handlers |

**Joel-specific branches:** NO dedicated `isJoel` in malpractice panel (uses shared institution scope)

---

## Part 3 — Marks Entry

| File | Lines | Initial-load functions |
|------|-------|------------------------|
| `public/js/imis-marks-entry-wizard.js` | ~320 | `wireWizard()`, `populateLearningAreas()`, `warmCache()` via wf API |
| `public/js/imis-exam-workflow-pipeline.js` | | `renderMarksEntry()`, `fastRefreshMarksEntryLearners()`, `queueMarksEntryMarksLoad()`, `joelMarksEntryNeedsWizard()`, `resolveWizardLearningAreasList()` |
| `src/services/examWorkflowPipelineService.js` | | marks entry API, `saveMarksEntry()` |

**Joel-specific branches:** YES — `joelOminoOpenMarksEntry()`, `joelMarksEntryNeedsWizard()`, chunked paint, scoped nominal roll

---

## Part 4 — Exam Moderation

| File | Lines | Initial-load functions |
|------|-------|------------------------|
| `public/js/imis-exam-workflow-pipeline.js` | | `renderModeration()`, `syncEntryMarksModerationPreview()`, `applyMeritPreviewFromModerationState()` |
| `src/services/examWorkflowPipelineService.js` | | `processModeration()`, `loadModerationBatch()` |
| `scripts/vps-g9-process-moderation-batch56.js` | 26 | batch rebuild script |

**Joel-specific branches:** YES — composite mark synthesis, `buildSyntheticModerationFromEntry()`

---

## Part 5 — Merit List Processing

| File | Lines | Initial-load functions |
|------|-------|------------------------|
| `public/js/imis-merit-list-report.js` | ~5,050 | `renderMeritPage()`, `buildFromMeritListJson()` |
| `public/js/imis-exam-workflow-pipeline.js` | | `renderMeritList()`, `syncLiveMeritViewsQuick()` |
| `src/services/meritReportHtmlRenderer.js` | ~420 | server-side HTML renderer |

**Joel-specific branches:** YES — `joelCompositeLayout`, `JOEL_JS_COLUMN_GROUPS`, institution id=3 checks

---

## Share with Claude — paste this + request specific file sections

Ask Claude to review these entry points in order:
1. `listBatches` L1865–1920 (`examWorkflowPipelineService.js`)
2. `loadBatches` / `warmCache` L18504–18608 (`imis-exam-workflow-pipeline.js`)
3. `wireWizard` / `populateLearningAreas` (`imis-marks-entry-wizard.js`)
4. `renderMeritPage` L2381+ (`imis-merit-list-report.js`) — isScoped fix at L2428

Full files available in repo at paths above; too large for single paste (~45k lines total across 5 parts).
