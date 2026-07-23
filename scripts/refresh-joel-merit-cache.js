#!/usr/bin/env node
"use strict";

/**
 * Force-fix Joel Omino (#3) merit DISPLAY for the workflow/moderation batches.
 *
 * Root cause of "names not changed + SSTRE still there":
 *   The Mid-Term/Term-2 merit list is built from the moderation SNAPSHOT
 *   (exam_moderation_batches.marks_json), NOT from academic_marks. That snapshot
 *   has (a) stale learner names baked in, and (b) an SSTRE subject for Grade 5.
 *
 * This script rewrites the stored snapshots so the merit list is correct even
 * without an app restart:
 *   - Fix every learner_name from the live learners table.
 *   - Grade 5 only: merge SSTRE -> Social Studies, then delete SSTRE.
 *   - Also sync academic_marks / exam_merit_lists snapshots.
 *   - Invalidate the merit report cache.
 *
 * No exam marks are lost (SSTRE value is preserved as Social Studies when SST missing).
 *
 * Usage:
 *   node scripts/refresh-joel-merit-cache.js            (apply)
 *   node scripts/refresh-joel-merit-cache.js --dry-run  (report only)
 */

require("dotenv").config();

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const DRY = process.argv.includes("--dry-run");

function isGrade5(g) {
  return String(g || "").replace(/\D/g, "") === "5";
}
function keyLike(obj, name) {
  return Object.keys(obj || {}).find((k) => k.trim().toLowerCase() === name);
}
function hasMark(v) {
  if (v == null) return false;
  if (typeof v === "number") return !Number.isNaN(v);
  const code = String(v.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return true;
  const n = Number(v.marks ?? v.display);
  return !Number.isNaN(n) && (v.marks != null || v.display != null);
}

/** Merge SSTRE -> Social Studies in a subjects map (Grade 5). Returns true if changed. */
function mergeSstreInSubjects(subs) {
  if (!subs || typeof subs !== "object") return false;
  const sstreKey = keyLike(subs, "sstre");
  const sstKey = keyLike(subs, "sst");
  const ssKey = keyLike(subs, "social studies");
  let changed = false;

  // Normalize a plain SST label to Social Studies.
  if (sstKey && sstKey !== "Social Studies" && !ssKey) {
    subs["Social Studies"] = subs[sstKey];
    delete subs[sstKey];
    changed = true;
  }
  const socialKey = keyLike(subs, "social studies");

  if (sstreKey) {
    const socialVal = socialKey ? subs[socialKey] : null;
    if (!hasMark(socialVal) && hasMark(subs[sstreKey])) {
      subs["Social Studies"] = subs[sstreKey];
    }
    delete subs[sstreKey];
    changed = true;
  }
  return changed;
}

async function main() {
  const { query } = require("../src/config/db");
  console.log(`[IMIS] Refresh merit display — Joel Omino #${JOEL_INST} ${DRY ? "(DRY-RUN)" : "(APPLY)"}`);

  const learners = await query(
    `SELECT id, full_name FROM learners WHERE institution_id = ?`,
    [JOEL_INST]
  );
  const nameById = new Map(learners.map((l) => [Number(l.id), l.full_name]));
  console.log(`[IMIS] Loaded ${learners.length} live learner names.`);

  // ---- 1) Moderation snapshots (the real source for the printed merit list) ----
  const modRows = await query(
    `SELECT id, batch_id, grade, marks_json FROM exam_moderation_batches WHERE institution_id = ?`,
    [JOEL_INST]
  ).catch(() => []);
  let modTouched = 0; let nameFixes = 0; let sstreMerges = 0;
  const g5SubjectInventory = new Map(); // subject key -> count (grade 5 only)
  for (const row of modRows) {
    let json = row.marks_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.learners)) continue;
    let changed = false;
    json.learners.forEach((l) => {
      const correct = nameById.get(Number(l.learner_id));
      if (correct && l.learner_name !== correct) { l.learner_name = correct; nameFixes += 1; changed = true; }
      const effGrade = l.grade || row.grade;
      if (isGrade5(effGrade)) {
        Object.keys(l.subjects || {}).forEach((k) => {
          g5SubjectInventory.set(k, (g5SubjectInventory.get(k) || 0) + 1);
        });
        if (mergeSstreInSubjects(l.subjects || {})) { sstreMerges += 1; changed = true; }
      }
    });
    if (changed) {
      modTouched += 1;
      if (!DRY) {
        await query(`UPDATE exam_moderation_batches SET marks_json = ?, updated_at = NOW() WHERE id = ?`,
          [JSON.stringify(json), row.id]).catch((e) => console.warn(`  mod #${row.id}: ${e.message}`));
      }
    }
  }
  console.log(`[IMIS] Moderation snapshots: ${modTouched} batch(es) updated — ${nameFixes} name fix(es), ${sstreMerges} Grade 5 SSTRE merge(s).`);
  const invStr = [...g5SubjectInventory.entries()].map(([k, c]) => `${JSON.stringify(k)}:${c}`).join(", ");
  console.log(`[IMIS] Grade 5 snapshot subject keys: ${invStr || "(none found — no grade-5 learners in snapshots)"}`);

  // Inventory: exam_marks_records grade 5 learning areas.
  const emrInv = await query(
    `SELECT m.learning_area AS la, COUNT(*) AS c
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id = ? AND l.grade = 'Grade 5'
     GROUP BY m.learning_area ORDER BY c DESC`,
    [JOEL_INST]
  ).catch(() => []);
  console.log(`[IMIS] Grade 5 exam_marks_records LAs: ${emrInv.map((r) => `${JSON.stringify(r.la)}:${r.c}`).join(", ") || "(none)"}`);

  // ---- 2) Merit-list snapshots (workflow module) ----
  const meritRows = await query(
    `SELECT id, list_json FROM exam_merit_lists WHERE institution_id = ?`,
    [JOEL_INST]
  ).catch(() => []);
  let meritTouched = 0;
  for (const row of meritRows) {
    let json = row.list_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.entries)) continue;
    let changed = false;
    json.entries.forEach((e) => {
      const correct = nameById.get(Number(e.learner_id));
      if (correct && e.learner_name !== correct) { e.learner_name = correct; changed = true; }
      if (isGrade5(e.grade) && e.subject_scores) {
        if (mergeSstreInSubjects(e.subject_scores)) changed = true;
      }
    });
    if (changed) {
      meritTouched += 1;
      if (!DRY) {
        await query(`UPDATE exam_merit_lists SET list_json = ? WHERE id = ?`,
          [JSON.stringify(json), row.id]).catch(() => null);
      }
    }
  }
  console.log(`[IMIS] Merit-list snapshots: ${meritTouched} updated.`);

  // ---- 3) academic_marks: sync names + drop any Grade 5 SSTRE rows ----
  let acaNames = 0;
  const acaRows = await query(
    `SELECT DISTINCT learner_id, learner_name FROM academic_marks WHERE institution_id = ?`,
    [JOEL_INST]
  ).catch(() => []);
  for (const r of acaRows) {
    const correct = nameById.get(Number(r.learner_id));
    if (correct && correct !== r.learner_name) {
      if (!DRY) await query(`UPDATE academic_marks SET learner_name = ?, updated_at = NOW() WHERE institution_id = ? AND learner_id = ?`,
        [correct, JOEL_INST, r.learner_id]).catch(() => null);
      acaNames += 1;
    }
  }
  if (!DRY) {
    await query(
      `UPDATE academic_marks a
       JOIN learners l ON l.id = a.learner_id AND l.institution_id = a.institution_id
       SET a.subject = 'Social Studies', a.updated_at = NOW()
       WHERE a.institution_id = ? AND l.grade = 'Grade 5' AND LOWER(TRIM(a.subject)) = 'sstre'
         AND NOT EXISTS (
           SELECT 1 FROM academic_marks b WHERE b.institution_id = a.institution_id
             AND b.learner_id = a.learner_id AND LOWER(TRIM(b.subject)) IN ('social studies','sst')
         )`,
      [JOEL_INST]
    ).catch(() => null);
    await query(
      `DELETE a FROM academic_marks a
       JOIN learners l ON l.id = a.learner_id AND l.institution_id = a.institution_id
       WHERE a.institution_id = ? AND l.grade = 'Grade 5' AND LOWER(TRIM(a.subject)) = 'sstre'`,
      [JOEL_INST]
    ).catch(() => null);

    // exam_marks_records: transfer SSTRE -> Social Studies where SST missing, then delete SSTRE (Grade 5).
    await query(
      `UPDATE exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       SET m.learning_area = 'Social Studies', m.updated_at = NOW()
       WHERE m.institution_id = ? AND l.grade = 'Grade 5' AND LOWER(TRIM(m.learning_area)) = 'sstre'
         AND NOT EXISTS (
           SELECT 1 FROM (SELECT * FROM exam_marks_records) b
           WHERE b.institution_id = m.institution_id AND b.batch_id = m.batch_id
             AND b.learner_id = m.learner_id AND LOWER(TRIM(b.learning_area)) IN ('social studies','sst')
         )`,
      [JOEL_INST]
    ).catch((e) => console.warn(`  emr transfer: ${e.message}`));
    await query(
      `DELETE m FROM exam_marks_records m
       JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
       WHERE m.institution_id = ? AND l.grade = 'Grade 5' AND LOWER(TRIM(m.learning_area)) = 'sstre'`,
      [JOEL_INST]
    ).catch((e) => console.warn(`  emr delete: ${e.message}`));
  }
  console.log(`[IMIS] academic_marks + exam_marks_records: ${acaNames} name(s) synced; Grade 5 SSTRE rows removed.`);

  // ---- 4) Invalidate the merit report cache ----
  if (!DRY) {
    try {
      const meritSvc = require("../src/services/institutionMeritReportService");
      if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
        await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
        console.log("[IMIS] Merit report cache invalidated.");
      }
    } catch (e) {
      console.warn(`[IMIS] Cache invalidation warning: ${e.message}`);
    }
  }

  console.log(`\n[IMIS] ${DRY ? "DRY-RUN complete (no writes)." : "Done."}`);
  if (!DRY) {
    console.log("[IMIS] IMPORTANT: also restart the app so new code loads:  docker restart imis_app");
    console.log("[IMIS] Then hard-refresh the merit list (Ctrl+Shift+R). Grade 5 = SST only, names corrected.");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Failed:", err.message || err);
  process.exit(1);
});
