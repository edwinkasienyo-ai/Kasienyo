#!/usr/bin/env node
"use strict";
/**
 * Move marks from auto-created duplicate learners to canonical register names.
 * Usage: node scripts/merge-joel-duplicate-learners.js [--dry-run]
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH_ID = Number(process.env.JOEL_ACTIVE_BATCH_ID || 83);

/** duplicate sheet spelling -> canonical register full_name (upper) */
const MERGE_MAP = {
  "ANSELM KISIA": "ANSLEM KIZIA",
  "ANSELM KIZIAH": "ANSLEM KIZIA",
  "KEVIN GADO": "KEVINE OINDO",
  "KEVIN DINDO": "KEVINE OINDO",
  "EVANCE OSANO": "EVANS OMONDI",
  "KEYLA ANIE": "KEILA ANGIE",
  "KAYLA ANGIE": "KEILA ANGIE",
  "VIDAHWHITE ASWINA": "VIDAH WHITE",
  "EMANUEL CLOUDE": "EMMANUEL CLAUDE",
  "KACH NYOK": "KOCH NYOK ABIEM",
  "LOCH NYOCK": "KOCH NYOK ABIEM",
  "TRIZAH AGULU": "TRIZA AGUTU",
  "AGOROL MA": "AGOROT ATEM",
  "LIZI AM": "LIZI AM",
  "DERRRICK ONSAIRE": "DERRICK ONSARE"
};

async function findLearner(name) {
  const n = normalizeName(name);
  const rows = await query(
    `SELECT id, full_name, grade, stream, status FROM learners
     WHERE institution_id=? AND status='Active'`,
    [JOEL_INST]
  );
  return rows.find((r) => normalizeName(r.full_name) === n) || null;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  console.log(`[MERGE] Joel duplicate learners — batch #${BATCH_ID} (${dryRun ? "DRY-RUN" : "APPLY"})`);
  let moved = 0;
  let merged = 0;
  for (const [dupName, canonName] of Object.entries(MERGE_MAP)) {
    const dup = await findLearner(dupName);
    const canon = await findLearner(canonName);
    if (!dup) continue;
    if (!canon) {
      console.log(`  ! ${dupName} -> ${canonName}: canonical not found (dup id=${dup.id})`);
      continue;
    }
    if (dup.id === canon.id) continue;
    const marks = await query(
      `SELECT id, learning_area FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL_INST, BATCH_ID, dup.id]
    );
    if (!marks.length) {
      console.log(`  - ${dupName} (id=${dup.id}): no marks, skip`);
      continue;
    }
    console.log(`  ${dupName} (#${dup.id}) -> ${canon.full_name} (#${canon.id}): ${marks.length} mark row(s)`);
    if (!dryRun) {
      for (const m of marks) {
        const existing = await query(
          `SELECT id, marks FROM exam_marks_records
           WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
          [JOEL_INST, BATCH_ID, canon.id, m.learning_area]
        );
        if (existing.length) {
          const keep = Math.max(Number(existing[0].marks || 0), Number(m.marks || 0));
          await query(
            `UPDATE exam_marks_records SET marks=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
            [keep, existing[0].id, JOEL_INST]
          );
          await query(`DELETE FROM exam_marks_records WHERE id=? AND institution_id=?`, [m.id, JOEL_INST]);
        } else {
          await query(
            `UPDATE exam_marks_records SET learner_id=?, updated_at=NOW()
             WHERE id=? AND institution_id=?`,
            [canon.id, m.id, JOEL_INST]
          );
        }
        moved += 1;
      }
      await query(
        `UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`,
        [dup.id, JOEL_INST]
      );
    }
    merged += 1;
  }
  console.log(`[MERGE] Learners merged: ${merged}, mark rows moved: ${moved}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
