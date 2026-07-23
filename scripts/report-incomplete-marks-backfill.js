#!/usr/bin/env node
"use strict";
/**
 * Tier 1.10 — report learners with incomplete (I) marks; optional --apply backfill.
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const APPLY = process.argv.includes("--apply");
const INSTITUTION_ID = Number(process.argv.find((a) => /^\d+$/.test(a)) || process.env.JOEL_OMINO_INSTITUTION_ID || 0);

(async () => {
  let sql = `
    SELECT institution_id, batch_id, learner_id, learning_area, marks, special_code, updated_at
    FROM exam_marks_records
    WHERE special_code = 'I' OR (marks IS NULL AND special_code IS NULL AND status = 'pending')
  `;
  const params = [];
  if (INSTITUTION_ID) {
    sql += ` AND institution_id = ?`;
    params.push(INSTITUTION_ID);
  }
  sql += ` ORDER BY institution_id, batch_id, learner_id LIMIT 5000`;
  const rows = await query(sql, params).catch(() => []);
  const report = {
    timestamp: new Date().toISOString(),
    apply: APPLY,
    incomplete_rows: rows.length,
    sample: rows.slice(0, 20)
  };
  console.log(JSON.stringify(report, null, 2));
  if (APPLY && rows.length) {
    const pending = rows.filter((r) => !r.special_code);
    for (const row of pending) {
      await query(
        `UPDATE exam_marks_records SET special_code='I', marks=NULL, status='incomplete', updated_at=NOW()
         WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
        [row.institution_id, row.batch_id, row.learner_id, row.learning_area]
      ).catch(() => null);
    }
    console.log(`Applied I backfill to ${pending.length} row(s).`);
  }
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
