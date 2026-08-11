# THE-IMIS — Consolidated Audit & Handoff (Share with Claude)
**Date:** 2026-07-25  
**Site:** https://www.theimis.com  
**School:** Joel Omino Comprehensive School (`institution_id=3`, code `042/CS/001`)  
**VPS:** `root@46.202.135.220` · Docker container `imis_app`  

---

## How to use this document

Copy this entire file (or attach it) when opening a new Claude/Cursor session for further analysis, Blue G9 PDF import, or exam module work. It consolidates the v263 performance report and v264 stabilization outcome.

**Related files in repo** (same folder as this project):

| File | Contents |
|------|----------|
| `THE-IMIS_Exam_Assessment_Performance_Report.md` | Root-cause analysis, Wave 0–1 checklist, v263 code fixes |
| `THE-IMIS_v264_Full_Stabilization_Outcome.md` | PM2 cluster, memory cleanup, batch #56 moderation result |
| `C:\Users\PSC-0013\Downloads\THE-IMIS_Comprehensive_Performance_Stabilization_Directive.md` | Original 14-phase audit directive |
| `C:\Users\PSC-0013\Downloads\THE-IMIS_Next_Step_PM2_Cluster_Docker_Directive.md` | PM2 cluster steps (completed) |

---

## 1. Problem summary

Examination & Assessment froze/hung for Joel Omino (~2,201 learners, 41,038 mark rows) because:

1. **Single Node worker** blocked on large API payloads (full-batch marks GET).
2. **Duplicate VPS services** — host MySQL (~2.9 GB) + host PM2 IMIS (~257 MB) ran alongside Docker.
3. **Post-save full refetch** reloaded 2,200+ learners after every Save All.
4. **Huge moderation JSON** caused MySQL sort-buffer errors.
5. **11 GB backup SQL files** filled disk.

---

## 2. What was fixed (rectified)

### Code (v263 + v264)

- Chunked `listMarksForEntry` DB queries (400 IDs/chunk).
- Redis **marks-entry cache** (90s TTL), invalidates on bulk save.
- Scoped incremental moderation SQL (affected learners only).
- Moderation fetch: `ORDER BY id DESC LIMIT 1` (avoids JSON sort crash).
- Client: scoped entry GET (grade/stream/LA); skip full refetch after Save All on Joel.
- Asset rev: `264-pm2-cluster-stabilize`.

### Infrastructure (v264)

- **PM2 cluster:** 2 workers in Docker (`imis:0`, `imis:1`), 400M restart limit.
- **Stopped host MySQL** (duplicate of `imis_db`).
- **Removed host PM2 IMIS** duplicate.
- **MySQL buffer:** 768M → **384M**.
- **Backups pruned:** 11 GB → ~2.6 GB.
- **Swap:** 88% → **0%** after cleanup.
- **Load test:** 2/10/50 concurrent health checks — PASS.

### Data (batch #56 End Term 2)

- Batch `26-27-02-ET-SEL-001` (#56): **4,530** mark rows.
- **Moderation + merit processed:** **287 G9 learners**.
- G9 duplicate learners (`JOC/G9/*`): merged/deactivated.
- CRE LA groups fixed (`joelOminoLearningAreaGroups.js`).

---

## 3. Upload cleanup policy (PDF / photo)

**After marks are saved to production DB, staging uploads are deleted automatically** to free disk/memory.

| Location | Policy |
|----------|--------|
| `/tmp/whole-school-g9.pdf` (VPS) | Deleted after successful import |
| `/var/www/imis/uploads/` staging PDFs | Deleted after successful import |
| Local Desktop/Downloads files | **Never deleted** (safe paths only) |

**Scripts with auto-purge:** `import-g9-blue-sst-cre-force.js`, `import-g9-pdf-fill-missing.js`, `import-joel-handwritten-marks-batch83.js` (when `--pdf=` / `--photo=` passed).

**Keep file for debugging:** add `--keep-source` to any import command.

**Utility:** `scripts/utils/purgeImportSourceFile.js`

### Recommended upload flow (Blue G9 SST/CRE)

```bash
# On VPS — PDF goes to /tmp only (auto-deleted after import)
docker cp "WHOLE SCHOOL MARKS.pdf" imis_app:/tmp/whole-school-g9.pdf
docker exec imis_app node scripts/import-g9-blue-sst-cre-force.js --pdf=/tmp/whole-school-g9.pdf
# → marks saved to DB → /tmp/whole-school-g9.pdf removed automatically
```

---

## 4. Current production state

| Item | Value |
|------|-------|
| PM2 | 2 cluster workers, online |
| Swap | 0% (after stabilization) |
| Dashboard JS | `v=264-pm2-cluster-stabilize` |
| Batch #56 moderation | 287 learners |
| Blue G9 SST/CRE gaps | Pending PDF upload |

---

## 5. Remaining for Claude / next session

1. **Blue G9 SST/CRE** — upload PDF, run import above.
2. **Backup cron** — keep `/var/www/imis/backups` under 3 GB (weekly prune).
3. **Confirm host MySQL stays off** — `systemctl status mysql` → inactive.
4. **Optional:** rebuild Docker image with `.dockerignore` (excludes backups) to replace `rev57-pm2` commit image.
5. **Staged load test** 100–200 concurrent (directive Phase 5) — not yet run.

---

## 6. Claude continuation prompt

```
THE-IMIS Joel Omino exam module — read THE-IMIS_Consolidated_Audit_For_Claude.md

Production: PM2 2-worker cluster, swap 0%, batch #56 moderation done (287 G9).
Upload imports auto-delete staging PDFs from /tmp after DB save.

Next: Blue G9 SST/CRE PDF import, verify merit list in UI, optional 200-user load test.

Key paths:
- src/services/examWorkflowPipelineService.js
- public/js/imis-exam-workflow-pipeline.js
- scripts/import-g9-blue-sst-cre-force.js
- scripts/utils/purgeImportSourceFile.js
```

---

*End of consolidated handoff.*
