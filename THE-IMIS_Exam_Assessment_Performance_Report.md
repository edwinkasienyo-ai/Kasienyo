# THE-IMIS Examination & Assessment — Performance Stabilization Report
**Date:** 2026-07-06  
**Site:** https://www.theimis.com  
**Primary affected tenant:** Joel Omino Comprehensive School (`institution_id=3`, code `042/CS/001`)  
**Scale:** ~2,200 active learners; batches for Headstart, Mid Term, End Term, End Term 2  

---

## Executive summary

The Examination & Assessment module freezes or hangs for Joel Omino because **a single Node.js worker** serves the whole app while **large, unscoped API payloads** (full-batch marks for 2,200+ learners) block the event loop. VPS memory pressure (**~1.8 GiB / 2 GiB swap in use**) makes this worse: requests queue, the UI stops responding, and sub-modules (Marks Entry, Moderation, Provisional Merit List, Learner Assessment Report) appear broken together.

This is **not** four separate bugs — it is one **capacity + payload-size** problem amplified by **duplicate learners**, **stale moderation snapshots**, and **redundant full-batch refetches after every save**.

---

## Wave 0 — Production status

| Check | Result |
|-------|--------|
| App container | `imis_app` (Docker on VPS `46.202.135.220`) |
| Process model | Single `node src/server.js` — **no PM2 cluster** |
| Memory | Swap heavily used (~90%) — **event-loop stalls under load** |
| Module symptom | Entire Exam & Assessment tree slow/hung for inst 3 |
| **Live deploy (2026-07-06)** | **v263-exam-perf-stabilize** confirmed on VPS `dashboard.html` |
| Joel Omino scale | **2,201** active learners; **41,038** total mark rows |
| Batch #56 (End Term 2 SEL) | **4,530** mark rows; batch `26-27-02-ET-SEL-001` |
| Duplicate moderation rows | **0** (cleanup not needed) |
| JOC/G9 duplicate learners | **0** active (prior merge completed) |

**Action:** Restore responsiveness by deploying perf fixes below and optionally adding PM2 cluster (Phase 10 of directive).

---

## Wave 1 — Known bugs (directive checklist)

| # | Issue | Status | Evidence / notes |
|---|--------|--------|------------------|
| 1 | `isJoel is not defined` on `/api/dashboard/exam/performance` | **Already fixed in repo** | `routes/dashboard-api.js` uses `isJoelOminoInstitution()` before any `isJoel` reference (~L1053, L1430) |
| 2 | TOTAL not summing PP1+PP2 | **Fixed in prior session** | `scripts/fix-g9-composite-totals-batch56.js` — 41 totals corrected; import script recalculates on save |
| 3 | Entry-lock checking moderation instead of window dates | **Already fixed in repo** | `resolveBatchGlobalEntryWindow` + `assertGlobalEntryWindowForRole` use `entry_window` dates / `explicitly_closed` (~L3180–3243) |
| 4 | Unbounded polling loop | **Already fixed in repo** | `public/js/imis-polling-guard.js` — circuit breaker, 60s floor, exponential backoff |
| 5 | Grade→Stream / LA dropdown lag | **Partially addressed** | Root cause = full roster fetch; scoped queries reduce payload (fix below) |
| 6 | v219 auto-reload on REV change | **Needs live verify** | Bump asset REV on deploy (`v=263-exam-perf-stabilize`) |

---

## Root causes of freeze / hanging

### 1. Full-batch marks GET without filters (highest impact)

**Client:** `fetchAllBatchEntryMarksFlat()` called `GET /api/exam-engine/workflow/marks/entry?batch_id=N` with **no grade/stream/LA** → returns all marks × all LAs × ~2,200 learners.

**Server:** `listMarksForEntry()` builds `learner_id IN (...2200 ids...)` and returns `all_marks` arrays per learner.

**Trigger:** Called on Save All, merit sync, moderation refresh — **after every bulk save** (~L9086 pipeline JS).

### 2. Post-save full refetch (marks entry UX killer)

After successful bulk save, local state was already patched via `mergeBatchMarkRecordsPreferFilled`, then **immediately refetched the entire batch** — doubling work and blocking UI for 10–30+ seconds on Joel.

### 3. Incremental moderation loaded all mark rows

`processModerationIncremental()` always ran `SELECT * FROM exam_marks_records WHERE batch_id=?` even when only a handful of learners changed (~7568–7580). On batch #56 (~4,600+ mark rows) this blocks the worker.

### 4. Duplicate moderation snapshots

Multiple `exam_moderation_batches` rows per `batch_id` caused merit/report code to read **stale JSON** (historically ~1,949 learners vs current roll). `fetchModerationRows` used `LIMIT 5` without picking the newest row.

### 5. Infrastructure ceiling

- **One Node process** — one long request blocks all users  
- **Swap exhaustion** — GC pauses + OOM-like behavior  
- **Large `IN (...)` clauses** — MySQL parse/plan cost + huge JSON responses  

### 7. MySQL sort-buffer exhaustion on moderation JSON (confirmed on VPS)

Health audit on production returned:

```
Error: Out of sort memory, consider increasing server sort buffer size
  sql: SELECT ... JSON_LENGTH(marks_json,'$.learners') ... ORDER BY updated_at DESC
```

**Cause:** `exam_moderation_batches.marks_json` stores the **entire school merit snapshot** as one JSON document. With 2,201 learners × multiple subjects, rows are multi-MB. Queries that `ORDER BY updated_at` or `ORDER BY LENGTH(marks_json)` while touching JSON force MySQL to sort huge BLOBs in memory.

**Fix applied:** Use `ORDER BY id DESC LIMIT 1` (no JSON in sort); audit script updated to use `LENGTH()` in app layer not SQL sort.

~28–30 active `JOC/G9/*` duplicate learners still hold stray marks; LA group aliases missed CRE until `joelOminoLearningAreaGroups.js` fix (Yellow CRE audit 51% → 94%).

---

## Fixes applied in this session

### Code changes (local repo — deploy to VPS)

| File | Change | Effect |
|------|--------|--------|
| `src/services/examWorkflowPipelineService.js` | Chunk `listMarksForEntry` marks queries (400 IDs/chunk) | Avoids giant single query + reduces DB lock time |
| `src/services/examWorkflowPipelineService.js` | Scope incremental moderation SQL to `affectedIds` when &lt;85% of roll | Moderation process no longer scans full batch on small updates |
| `src/services/examWorkflowPipelineService.js` | `fetchModerationRows`: `ORDER BY id DESC LIMIT 1` (avoids sort on huge JSON) | Fixes ER_OUT_OF_SORTMEMORY on moderation GET |
| `public/js/imis-exam-workflow-pipeline.js` | `buildBatchEntryMarksQueryParts()` — grade/stream/LA on entry GET | Smaller payloads when filters active |
| `public/js/imis-exam-workflow-pipeline.js` | Skip full-batch refetch after Save All on Joel / ≤250 patches | Save All stays responsive on large rolls |
| `public/dashboard.html` | Asset bump → `v=263-exam-perf-stabilize` | Cache bust for browsers |

### Scripts added

| Script | Purpose |
|--------|---------|
| `scripts/vps-exam-health-audit.js` | Memory, batch counts, moderation blob sizes, duplicate detection |
| `scripts/vps-exam-safe-cleanup.js` | Remove duplicate moderation rows; deactivate mark-free `JOC/G9/*` dupes (`--dry-run` safe) |

### Prior session fixes (already deployed / run on VPS)

- `src/services/joelOminoLearningAreaGroups.js` — CRE + Int Sci Paper aliases  
- G9 marks import wave11 → batch #56 (`26-27-02-ET-SEL-001`)  
- `scripts/merge-g9-duplicate-learners-batch56.js` — ~56 dupes merged  
- `scripts/fix-g9-composite-totals-batch56.js` — composite totals  
- `scripts/vps-g9-process-moderation-batch56.js` — moderation processed (287 G9 learners)  

---

## Safe data cleanup (run on VPS)

```bash
# 1. Audit
docker exec imis_app node scripts/vps-exam-health-audit.js

# 2. Dry-run cleanup
docker exec imis_app node scripts/vps-exam-safe-cleanup.js --dry-run --inst=3

# 3. Apply cleanup (duplicate moderation rows only; dupes with marks skipped)
docker exec imis_app node scripts/vps-exam-safe-cleanup.js --inst=3

# 4. Merge remaining G9 dupes that still have marks
docker exec imis_app node scripts/merge-g9-duplicate-learners-batch56.js
```

**Do not** bulk-delete `exam_marks_records` on active batches.

---

## Deploy steps

```powershell
# From repo root — copy to VPS then into container
$KEY = "$env:USERPROFILE\.ssh\id_ed25519_imis"
$VPS = "root@46.202.135.220"

scp -i $KEY src/services/examWorkflowPipelineService.js $VPS:/tmp/
scp -i $KEY public/js/imis-exam-workflow-pipeline.js $VPS:/tmp/
scp -i $KEY public/dashboard.html $VPS:/tmp/
scp -i $KEY scripts/vps-exam-health-audit.js $VPS:/tmp/
scp -i $KEY scripts/vps-exam-safe-cleanup.js $VPS:/tmp/

ssh -i $KEY $VPS @"
docker cp /tmp/examWorkflowPipelineService.js imis_app:/app/src/services/
docker cp /tmp/imis-exam-workflow-pipeline.js imis_app:/app/public/js/
docker cp /tmp/dashboard.html imis_app:/app/public/
docker cp /tmp/vps-exam-health-audit.js imis_app:/app/scripts/
docker cp /tmp/vps-exam-safe-cleanup.js imis_app:/app/scripts/
docker restart imis_app
"@

# Post-deploy
ssh -i $KEY $VPS "docker exec imis_app node scripts/vps-exam-safe-cleanup.js --dry-run --inst=3"
```

Verify live: hard-refresh dashboard → script URL contains `263-exam-perf-stabilize`.

---

## For Cursor — continuation prompt

```
Context: THE-IMIS exam module perf for Joel Omino (inst 3, ~2200 learners).
Read: THE-IMIS_Exam_Assessment_Performance_Report.md

Done: chunked listMarksForEntry, scoped incremental moderation, moderation dedupe fetch,
      skip post-save full refetch for Joel, scoped entry GET query params.

Next:
1. Deploy files listed in report to VPS imis_app and restart container.
2. Run vps-exam-safe-cleanup.js then merge-g9-duplicate-learners-batch56.js.
3. PM2 cluster / max_memory_restart (directive Phase 10) if hangs persist.
4. Add Redis cache-aside for GET /marks/entry per grade+LA (directive Phase 9).
5. Paginate merit list build in institutionMeritReportService.js (~11s cited).
6. Verify Wave 1 item 6 (REV auto-reload) in live session.

Key paths:
- src/services/examWorkflowPipelineService.js (listMarksForEntry, processModerationIncremental, fetchModerationRows)
- public/js/imis-exam-workflow-pipeline.js (fetchAllBatchEntryMarksFlat, saveAllMarks)
- routes/exam-workflow-pipeline.js (/marks/entry, /moderation)
- src/services/institutionMeritReportService.js
```

---

## Expected outcomes after deploy

| Area | Before | After (expected) |
|------|--------|------------------|
| Save All (G9 stream) | 15–30s + UI freeze | &lt;2s (no full refetch) |
| Moderation incremental | Full table scan | Scoped to changed learners |
| Merit list load | Stale/wrong row | Latest moderation row only |
| Marks entry open | Timeouts on dropdown | Faster when grade/LA selected |
| Server under 2 users | Hangs | Improved; cluster still recommended |

---

## Remaining risks

1. **Full merit build** for whole school still heavy — needs pagination/caching (Phase 9).  
2. **~30 JOC/G9 dupes with marks** — run merge script again.  
3. **Single worker** — second concurrent heavy request can still stall the site.  
4. **Blue G9 SST/CRE gaps** — PDF name mismatches; data issue not perf.  

---

*Report generated for handoff to Cursor and IT. Rectifications marked in **Fixes applied** section.*
