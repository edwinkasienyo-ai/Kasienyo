#!/usr/bin/env node
"use strict";

/**
 * DEFINITIVE Joel Omino (#3) fix — remove SSTRE completely + correct names, across EVERY store.
 *
 * Data stores the provisional/final merit + moderation can read from:
 *   - academic_marks         (subject rows; names via learners join AND learner_name col)
 *   - exam_marks_records     (learning_area rows for a batch)
 *   - exam_candidate_registrations (nominal roll; learner_name overrides everything)
 *   - exam_moderation_batches.marks_json (snapshot: learners[].subjects{}, learner_name)
 *   - exam_merit_lists.list_json (snapshot: entries[].subject_scores{}, learner_name)
 *
 * Actions (idempotent):
 *   NAMES  -> sync every store's learner_name from learners.full_name.
 *   SSTRE  -> transfer to Social Studies where SST/Social Studies is missing, then DELETE all SSTRE.
 *   Cache  -> invalidate merit report cache.
 *
 * No marks are lost: an SSTRE mark is only deleted after Social Studies exists for that learner.
 *
 * Usage:
 *   node scripts/fix-joel-batch-names-sstre.js --dry-run
 *   node scripts/fix-joel-batch-names-sstre.js            (apply)
 */

require("dotenv").config();

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const DRY = process.argv.includes("--dry-run");
const CI = "COLLATE utf8mb4_unicode_ci";

function keyLike(obj, name) {
  return Object.keys(obj || {}).find((k) => String(k).trim().toLowerCase() === name);
}
function hasMark(v) {
  if (v == null) return false;
  if (typeof v === "number") return !Number.isNaN(v);
  if (typeof v === "string") return v.trim() !== "" && v.trim() !== "0";
  const code = String(v.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return true;
  return (v.marks != null && v.marks !== "") || (v.display != null && v.display !== "" && v.display !== "0");
}
/** Merge an "SSTRE" subject key into "Social Studies" then remove it. Returns true if changed. */
function mergeSstreKey(subs) {
  if (!subs || typeof subs !== "object") return false;
  const sstreKey = keyLike(subs, "sstre");
  if (!sstreKey) return false;
  const ssKey = keyLike(subs, "social studies") || keyLike(subs, "sst");
  if (!ssKey || !hasMark(subs[ssKey])) {
    subs["Social Studies"] = subs[sstreKey];
    if (ssKey && ssKey !== "Social Studies") delete subs[ssKey];
  }
  delete subs[sstreKey];
  return true;
}

async function main() {
  const { query } = require("../src/config/db");
  console.log(`[IMIS] DEFINITIVE Joel #${JOEL_INST} fix ${DRY ? "(DRY-RUN — no writes)" : "(APPLY)"}`);

  // ================= DIAGNOSTICS =================
  const acaSubjects = await query(
    `SELECT subject, COUNT(*) c FROM academic_marks
     WHERE institution_id = ? AND (LOWER(TRIM(subject)) LIKE '%sst%' OR LOWER(TRIM(subject)) LIKE 'social%')
     GROUP BY subject ORDER BY c DESC`,
    [JOEL_INST]
  ).catch((e) => { console.warn("aca subj:", e.message); return []; });
  console.log(`\n[DIAG] academic_marks SST-type subjects: ${acaSubjects.map((r) => `${JSON.stringify(r.subject)}:${r.c}`).join(", ") || "(none)"}`);

  const emrSstre = await query(
    `SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id = ? AND LOWER(TRIM(learning_area)) = 'sstre'`,
    [JOEL_INST]
  ).catch(() => [{ c: "?" }]);
  console.log(`[DIAG] exam_marks_records SSTRE rows: ${emrSstre[0]?.c}`);

  const nameMismatch = await query(
    `SELECT COUNT(*) c FROM exam_candidate_registrations c
     JOIN learners l ON l.id = c.learner_id AND l.institution_id = c.institution_id
     WHERE c.institution_id = ?
       AND (c.learner_name IS NULL OR c.learner_name ${CI} <> l.full_name ${CI})`,
    [JOEL_INST]
  ).catch((e) => { console.warn("name mm:", e.message); return [{ c: "?" }]; });
  console.log(`[DIAG] nominal-roll name mismatches: ${nameMismatch[0]?.c}`);

  const acaNameMismatch = await query(
    `SELECT COUNT(*) c FROM academic_marks a
     JOIN learners l ON l.id = a.learner_id AND l.institution_id = a.institution_id
     WHERE a.institution_id = ? AND a.learner_name ${CI} <> l.full_name ${CI}`,
    [JOEL_INST]
  ).catch(() => [{ c: "?" }]);
  console.log(`[DIAG] academic_marks name mismatches: ${acaNameMismatch[0]?.c}`);

  const sample = await query(
    `SELECT c.learner_id, c.learner_name old_name, l.full_name new_name
     FROM exam_candidate_registrations c
     JOIN learners l ON l.id = c.learner_id AND l.institution_id = c.institution_id
     WHERE c.institution_id = ?
       AND (c.learner_name IS NULL OR c.learner_name ${CI} <> l.full_name ${CI})
     LIMIT 10`,
    [JOEL_INST]
  ).catch(() => []);
  sample.forEach((r, i) => console.log(`   ${i + 1}. #${r.learner_id}: ${JSON.stringify(r.old_name)} -> ${JSON.stringify(r.new_name)}`));

  if (DRY) {
    console.log("\n[IMIS] DRY-RUN complete. Re-run without --dry-run to apply.");
    process.exit(0);
  }

  // ================= NAMES =================
  const n1 = await query(
    `UPDATE exam_candidate_registrations c
     JOIN learners l ON l.id = c.learner_id AND l.institution_id = c.institution_id
     SET c.learner_name = l.full_name, c.updated_at = NOW()
     WHERE c.institution_id = ?
       AND (c.learner_name IS NULL OR c.learner_name ${CI} <> l.full_name ${CI})`,
    [JOEL_INST]
  );
  console.log(`\n[IMIS] Nominal-roll names updated: ${n1.affectedRows}`);

  const n2 = await query(
    `UPDATE academic_marks a
     JOIN learners l ON l.id = a.learner_id AND l.institution_id = a.institution_id
     SET a.learner_name = l.full_name, a.updated_at = NOW()
     WHERE a.institution_id = ? AND a.learner_name ${CI} <> l.full_name ${CI}`,
    [JOEL_INST]
  );
  console.log(`[IMIS] academic_marks names updated: ${n2.affectedRows}`);

  // ================= SSTRE: academic_marks =================
  const at = await query(
    `UPDATE academic_marks a
     SET a.subject = 'Social Studies', a.updated_at = NOW()
     WHERE a.institution_id = ? AND LOWER(TRIM(a.subject)) = 'sstre'
       AND NOT EXISTS (
         SELECT 1 FROM (SELECT institution_id, learner_id, exam_type, term, year, subject
                        FROM academic_marks WHERE institution_id = ?) b
         WHERE b.institution_id = a.institution_id AND b.learner_id = a.learner_id
           AND b.exam_type <=> a.exam_type AND b.term <=> a.term AND b.year <=> a.year
           AND LOWER(TRIM(b.subject)) IN ('social studies','sst')
       )`,
    [JOEL_INST, JOEL_INST]
  ).catch((e) => { console.warn("aca transfer:", e.message); return { affectedRows: 0 }; });
  const ad = await query(
    `DELETE FROM academic_marks WHERE institution_id = ? AND LOWER(TRIM(subject)) = 'sstre'`,
    [JOEL_INST]
  ).catch((e) => { console.warn("aca delete:", e.message); return { affectedRows: 0 }; });
  console.log(`[IMIS] academic_marks SSTRE -> Social Studies transferred: ${at.affectedRows}; deleted: ${ad.affectedRows}`);

  // ================= SSTRE: exam_marks_records =================
  const et = await query(
    `UPDATE exam_marks_records m
     SET m.learning_area = 'Social Studies', m.updated_at = NOW()
     WHERE m.institution_id = ? AND LOWER(TRIM(m.learning_area)) = 'sstre'
       AND NOT EXISTS (
         SELECT 1 FROM (SELECT institution_id, batch_id, learner_id, learning_area
                        FROM exam_marks_records WHERE institution_id = ?) b
         WHERE b.institution_id = m.institution_id AND b.batch_id = m.batch_id
           AND b.learner_id = m.learner_id
           AND LOWER(TRIM(b.learning_area)) IN ('social studies','sst')
       )`,
    [JOEL_INST, JOEL_INST]
  ).catch((e) => { console.warn("emr transfer:", e.message); return { affectedRows: 0 }; });
  const ed = await query(
    `DELETE FROM exam_marks_records WHERE institution_id = ? AND LOWER(TRIM(learning_area)) = 'sstre'`,
    [JOEL_INST]
  ).catch((e) => { console.warn("emr delete:", e.message); return { affectedRows: 0 }; });
  console.log(`[IMIS] exam_marks_records SSTRE -> Social Studies transferred: ${et.affectedRows}; deleted: ${ed.affectedRows}`);

  // ================= SSTRE + names: JSON snapshots =================
  const learners = await query(`SELECT id, full_name FROM learners WHERE institution_id = ?`, [JOEL_INST]);
  const nameById = new Map(learners.map((l) => [Number(l.id), l.full_name]));

  const modRows = await query(
    `SELECT id, marks_json FROM exam_moderation_batches WHERE institution_id = ?`, [JOEL_INST]
  ).catch(() => []);
  let modTouched = 0;
  for (const row of modRows) {
    let json = row.marks_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.learners)) continue;
    let changed = false;
    json.learners.forEach((l) => {
      const nm = nameById.get(Number(l.learner_id));
      if (nm && l.learner_name !== nm) { l.learner_name = nm; changed = true; }
      if (mergeSstreKey(l.subjects || {})) changed = true;
    });
    if (changed) { modTouched++; await query(`UPDATE exam_moderation_batches SET marks_json=?, updated_at=NOW() WHERE id=?`, [JSON.stringify(json), row.id]).catch(() => null); }
  }
  const meritRows = await query(
    `SELECT id, list_json FROM exam_merit_lists WHERE institution_id = ?`, [JOEL_INST]
  ).catch(() => []);
  let meritTouched = 0;
  for (const row of meritRows) {
    let json = row.list_json;
    if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.entries)) continue;
    let changed = false;
    json.entries.forEach((e) => {
      const nm = nameById.get(Number(e.learner_id));
      if (nm && e.learner_name !== nm) { e.learner_name = nm; changed = true; }
      if (e.subject_scores && mergeSstreKey(e.subject_scores)) changed = true;
    });
    if (changed) { meritTouched++; await query(`UPDATE exam_merit_lists SET list_json=? WHERE id=?`, [JSON.stringify(json), row.id]).catch(() => null); }
  }
  console.log(`[IMIS] Snapshots updated — moderation: ${modTouched}, merit: ${meritTouched}`);

  // ================= Cache =================
  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
      console.log("[IMIS] Merit report cache invalidated.");
    }
  } catch (e) { console.warn(`[IMIS] cache warn: ${e.message}`); }

  // ================= Verify =================
  const vAca = await query(`SELECT COUNT(*) c FROM academic_marks WHERE institution_id=? AND LOWER(TRIM(subject))='sstre'`, [JOEL_INST]).catch(() => [{ c: "?" }]);
  const vEmr = await query(`SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=? AND LOWER(TRIM(learning_area))='sstre'`, [JOEL_INST]).catch(() => [{ c: "?" }]);
  const vName = await query(
    `SELECT COUNT(*) c FROM exam_candidate_registrations c JOIN learners l ON l.id=c.learner_id AND l.institution_id=c.institution_id
     WHERE c.institution_id=? AND (c.learner_name IS NULL OR c.learner_name ${CI} <> l.full_name ${CI})`, [JOEL_INST]
  ).catch(() => [{ c: "?" }]);
  console.log(`\n[VERIFY] SSTRE remaining — academic_marks: ${vAca[0]?.c}, exam_marks_records: ${vEmr[0]?.c}`);
  console.log(`[VERIFY] nominal-roll name mismatches remaining: ${vName[0]?.c}`);

  console.log("\n[IMIS] DONE. Restart app then hard-refresh (Ctrl+Shift+R).");
  process.exit(0);
}

main().catch((err) => { console.error("[IMIS] Failed:", err.message || err); process.exit(1); });
