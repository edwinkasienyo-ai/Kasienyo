#!/usr/bin/env node
"use strict";

/**
 * Remove wrongful absent-X marks written by fix-merit Phase 4:
 *   - Component parts (GRM/READ/LUG/KUS) when group total is numeric
 *   - SSTRE rows on Grade 4/5 (fold into Social Studies only)
 *
 * Usage:
 *   node scripts/cleanup-wrong-absent-x-joel.js --batch 26-27-02-MT-ALL-001
 *   node scripts/cleanup-wrong-absent-x-joel.js --batch 26-27-02-MT-ALL-001 --dry-run
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const { getColumnGroups } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";
const DRY_RUN = process.argv.includes("--dry-run");

function gradeNum(g) {
  const m = String(g || "").match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

function markFromRow(r) {
  const code = String(r.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return code;
  if (r.marks != null && r.marks !== "") {
    const n = Number(r.marks);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function partLasForGroup(group) {
  const out = [];
  if (!group || group.single) return out;
  (group.components || []).forEach((comp) => {
    if (comp.total) return;
    if (comp.entryLa) out.push(comp.entryLa);
    (comp.subjects || []).forEach((s) => out.push(s));
  });
  return [...new Set(out)];
}

function totalLasForGroup(group) {
  if (!group || group.single) return [];
  const totalComp = (group.components || []).find((c) => c.total);
  if (!totalComp) return [];
  return [...new Set([...(totalComp.subjects || []), totalComp.entryLa, group.parentLa, group.entryLabel].filter(Boolean))];
}

async function main() {
  console.log(`[IMIS] Cleanup wrongful absent-X — batch ${BATCH_NO} (${DRY_RUN ? "DRY-RUN" : "APPLY"})`);

  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) {
    console.error("[IMIS] Batch not found.");
    process.exit(1);
  }
  const batchId = Number(batchRows[0].id);

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream FROM learners WHERE institution_id=?`,
    [JOEL_INST]
  );
  const meta = new Map(learners.map((l) => [Number(l.id), l]));

  const emrAll = await query(
    `SELECT id, learner_id, learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, batchId]
  );

  const byLearner = new Map();
  emrAll.forEach((r) => {
    const lid = Number(r.learner_id);
    if (!byLearner.has(lid)) byLearner.set(lid, []);
    byLearner.get(lid).push(r);
  });

  let partXDeleted = 0;
  let sstreDeleted = 0;
  let sstrePromoted = 0;

  for (const [lid, rows] of byLearner.entries()) {
    const m = meta.get(lid);
    if (!m) continue;
    const grade = m.grade || m.form_name || "Grade 7";
    const gN = gradeNum(grade);
    const entryMap = new Map();
    rows.forEach((r) => {
      const v = markFromRow(r);
      if (v != null) entryMap.set(r.learning_area, v);
    });

    for (const group of getColumnGroups(grade)) {
      if (group.single) continue;
      const totals = totalLasForGroup(group);
      const hasTotal = totals.some((la) => typeof entryMap.get(la) === "number");
      if (!hasTotal) continue;
      for (const la of partLasForGroup(group)) {
        const row = rows.find((r) => r.learning_area === la && String(r.special_code || "").toUpperCase() === "X");
        if (!row) continue;
        if (!DRY_RUN) {
          await query(
            `DELETE FROM exam_marks_records WHERE id=? AND institution_id=?`,
            [row.id, JOEL_INST]
          ).catch(() => null);
        }
        partXDeleted += 1;
      }
    }

    if (gN === 4 || gN === 5) {
      const ssNumeric = typeof entryMap.get("Social Studies") === "number";
      const sstreRow = rows.find((r) => normLa(r.learning_area) === "sstre");
      if (sstreRow) {
        const sstreVal = markFromRow(sstreRow);
        if (!ssNumeric && typeof sstreVal === "number" && !DRY_RUN) {
          const reg = await query(
            `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
            [JOEL_INST, batchId, lid]
          ).catch(() => []);
          const regId = Number(reg[0]?.id || 0);
          await query(
            `INSERT INTO exam_marks_records
             (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
             VALUES (?,?,?,?,?,?,NULL,1,'entered',?)
             ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, updated_at=NOW()`,
            [JOEL_INST, batchId, lid, regId, "Social Studies", sstreVal,
             JSON.stringify({ source: "cleanup-wrong-absent-x-joel", from: "SSTRE" })]
          ).catch(() => null);
          sstrePromoted += 1;
        }
        if (!DRY_RUN) {
          await query(`DELETE FROM exam_marks_records WHERE id=? AND institution_id=?`, [sstreRow.id, JOEL_INST]).catch(() => null);
        }
        sstreDeleted += 1;
      }
    }
  }

  console.log("\n=== CLEANUP SUMMARY ===");
  console.log(JSON.stringify({ part_x_deleted: partXDeleted, sstre_deleted: sstreDeleted, sstre_promoted_to_sst: sstrePromoted }, null, 2));
  if (DRY_RUN) console.log("[IMIS] DRY-RUN — no DB changes.");
  else console.log("[IMIS] DONE.");
}

function normLa(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

main().catch((err) => {
  console.error("[IMIS] Cleanup failed:", err.message || err);
  process.exit(1);
});
