#!/usr/bin/env node
"use strict";
/** Round all batch marks to whole numbers in DB. */
require("dotenv").config();
const { query } = require("../src/config/db");
const { roundMarkToWhole } = require("../src/utils/markRounding");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const dryRun = process.argv.includes("--dry-run");

(async () => {
  const rows = await query(
    `SELECT id, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND marks IS NOT NULL AND marks != FLOOR(marks)`,
    [JOEL, BATCH]
  );
  console.log(`[round] ${rows.length} fractional marks${dryRun ? " (dry-run)" : ""}`);
  let n = 0;
  for (const r of rows) {
    const rounded = roundMarkToWhole(r.marks);
    if (rounded == null || rounded === Number(r.marks)) continue;
    if (!dryRun) {
      await query(`UPDATE exam_marks_records SET marks=?, updated_at=NOW() WHERE id=? AND institution_id=?`, [rounded, r.id, JOEL]);
    }
    n += 1;
  }
  console.log(`[round] Updated ${n} rows`);
  if (!dryRun && n > 0) {
    const wf = require("../src/services/examWorkflowPipelineService");
    const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
    await wf.processModeration(query, JOEL, BATCH, { incremental: false }, USER);
    await wf.generateMeritList(query, JOEL, BATCH, USER);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
