# THE-IMIS v265 — Marks Entry Wizard + Disk Audit (25 Jul 2026)

## 1. Joel Omino active batch (priority)

**Issue:** End Term 2 batch `26-27-02-ET-SEL-001` (#56) was missing from Marks Entry dropdown.

**Fix deployed (v265):**
- Added `26-27-02-ET-SEL-001` to `src/services/joelOminoBatchRegistry.js`
- `entryActiveBatchesOnly()` now lists **all active Term 2 batches** (ET-SEL sorted first) — no single-batch collapse
- `loadBatches()` auto-seeds MT-ALL + ET-SEL via `POST /api/exam-engine/workflow/batches/ensure-sel`
- `ensure-sel-batch-and-timetable.js` ran on VPS — confirmed `sel_batch_number: 26-27-02-ET-SEL-001`, timetable_id 6, 79 slots

**Verify:** Log in as Joel Omino → Examination → Marks Entry → wizard step 1 should show **26-27-02-ET-SEL-001** among active batches.

---

## 2. Marks Entry wizard flow

When opening Marks Entry, users now see a **setup wizard**:

| Step | Choice |
|------|--------|
| 1 | Active batch |
| 2 | Grade |
| 3 | Stream (`All` = all streams, or specific stream) |
| 4 | Learning area |
| 5 | Mode: **Manual entry** or **Upload mark sheet** |

- **Manual** → opens normal marks grid; learners load immediately after Continue
- **Upload** → opens OCR/Excel/CSV upload modal with preview, editable confirm, save to production DB
- **Change setup** button on toolbar resets wizard

**Upload pipeline:** Photo/PDF/Excel/CSV → extract → match learners → preview (editable) → confirm → production DB → marks entry / moderation / merit list refresh. Email confirmation sent on successful OCR confirm (when user email is on account).

**Assets live:** `dashboard.html` cache-bust `v=265-marks-entry-wizard`

---

## 3. Disk audit (Part 1 — evidence)

| Metric | Before cleanup | After cleanup |
|--------|----------------|---------------|
| Disk `/` | **82 GB / 96 GB (86%)** | **58 GB / 96 GB (61%)** |
| Hostinger alert | Triggered (>80%) | Should clear |

### What was consuming space

| Category | Size | Notes |
|----------|------|-------|
| Docker build cache | **26.55 GB** | Repeated v217–v264 rebuilds — **removed** |
| Docker images | ~53 GB → ~29 GB | Two `imis-basic-learning` images @ 26.5 GB each (rev56 rollback + rev57-pm2 active) — kept both for rollback |
| Host MySQL (duplicate) | **~15 GB** data dir | Host `mysql` service was **active again** alongside Docker `imis_db` — **stopped & disabled** (data not deleted) |
| SQL backups | 3.5 GB → 2.6 GB | Hourly 881 MB dumps — **oldest removed**, retention cron installed |
| Container /tmp & uploads | Minimal | OCR uses memory storage — no accumulated upload files |
| MySQL (Docker) | ~1.1 GB image + volume | Legitimate production data — **not touched** |

---

## 4. Safe cleanup performed (Part 2)

1. `docker builder prune -af` — freed **26.55 GB**
2. Removed oldest backup (`imis-db-2026-07-25T04-05-48-288Z.sql`) — freed **~880 MB**
3. Stopped/disabled duplicate **host MySQL** (Docker `imis_db` remains production)
4. Installed weekly backup retention cron: `15 4 * * 0 /usr/local/bin/imis-backup-retention.sh` (keep 3 newest SQL dumps)

**Not deleted (by design):** MySQL data files, active Docker images rev57-pm2 + rev56 rollback, current 3 backups.

---

## 5. Upload disk-safe policy

- OCR upload uses **memory storage** — files are not written to disk during preview
- Import scripts use `scripts/utils/purgeImportSourceFile.js` to delete `/tmp/` and `/app/uploads/` sources after successful DB save
- Directive Part 3 upload feature was already implemented; v265 adds wizard routing + email on confirm

---

## 6. What to test now

1. Hard refresh www.theimis.com (`Ctrl+Shift+R`) — confirm `265-marks-entry-wizard` in page source
2. Joel Omino → Marks Entry → confirm ET-SEL batch in step 1
3. Complete wizard → manual path → learners appear in grid
4. Upload path → test Excel/CSV first, then handwritten PDF/photo
5. After upload confirm → check marks in moderation and merit list

---

## 7. Remaining optional work

- Staged load test 100–200 concurrent (directive)
- 1-hour abandoned-upload cleanup job (OCR uses memory — lower priority)
- Consider removing `imis-basic-learning:rev56` image after stable week (~26 GB reclaim) if rollback no longer needed
- Host `/var/lib/mysql` 15 GB — orphan data from disabled host MySQL; archive/remove only after explicit approval
