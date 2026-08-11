#!/usr/bin/env node
"use strict";

/**
 * Remove bulk CSV reconcile marks wrongly imported into ET-SEL batch.
 * Keeps handwritten / manual marks (metadata.source != reconcile-csv-marks-joel).
 *
 * Usage:
 *   node scripts/purge-csv-reconcile-marks.js --batch-id=56
 *   node scripts/purge-csv-reconcile-marks.js --batch-id=56 --apply
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const cacheService = require("../src/services/cacheService");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const APPLY = process.argv.includes("--apply");

function arg(name) {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : null;
}

const BATCH_ID = Number(arg("--batch-id") || 56);
const SOURCE = "reconcile-csv-marks-joel";

async function main() {
  const [batch] = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND id=? LIMIT 1`,
    [JOEL_INST, BATCH_ID]
  );
  if (!batch) throw new Error(`Batch ${BATCH_ID} not found`);

  const [toDelete] = await query(
    `SELECT COUNT(*) AS mark_rows, COUNT(DISTINCT learner_id) AS learners
     FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?
       AND JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) = ?`,
    [JOEL_INST, BATCH_ID, SOURCE]
  );

  const [keep] = await query(
    `SELECT COUNT(*) AS mark_rows, COUNT(DISTINCT learner_id) AS learners
     FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?
       AND (metadata_json IS NULL
            OR JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) IS NULL
            OR JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) != ?)`,
    [JOEL_INST, BATCH_ID, SOURCE]
  );

  console.log(`Batch #${batch.id} ${batch.batch_number}`);
  console.log(`CSV reconcile marks to remove: ${toDelete.mark_rows} rows, ${toDelete.learners} learners`);
  console.log(`Marks to keep: ${keep.mark_rows} rows, ${keep.learners} learners`);

  const byGrade = await query(
    `SELECT COALESCE(NULLIF(TRIM(l.form_name), ''), l.grade) AS g,
            m.learning_area, COUNT(*) AS mark_rows
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND JSON_UNQUOTE(JSON_EXTRACT(m.metadata_json, '$.source')) = ?
     GROUP BY g, m.learning_area
     ORDER BY g DESC, mark_rows DESC
     LIMIT 40`,
    [JOEL_INST, BATCH_ID, SOURCE]
  );
  console.log("\nSample rows targeted for deletion (first 40 grade×LA groups):");
  byGrade.forEach((r) => console.log(`  ${r.g} | ${r.learning_area}: ${r.mark_rows}`));

  if (!APPLY) {
    console.log("\nDry-run — pass --apply to delete.");
    return;
  }

  const res = await query(
    `DELETE FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?
       AND JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) = ?`,
    [JOEL_INST, BATCH_ID, SOURCE]
  );
  console.log(`\nDeleted ${res.affectedRows ?? toDelete.mark_rows} mark rows.`);

  await query(
    `DELETE FROM exam_moderation_batches WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, BATCH_ID]
  ).catch(() => null);

  cacheService.delPrefix?.(`merit:${JOEL_INST}:`) || cacheService.flushAll?.();
  console.log("Moderation cleared for batch — re-process moderation after verified marks upload.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
