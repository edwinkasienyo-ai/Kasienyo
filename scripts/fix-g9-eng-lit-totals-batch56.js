#!/usr/bin/env node
"use strict";
/** DEPRECATED — wrongly set English Literature = PP1+PP2 even when >100.
 *  Use fix-g9-composite-from-photo-batch56.js instead. */
console.error("ERROR: This script is deprecated. Use fix-g9-composite-from-photo-batch56.js");
process.exit(1);
/** Fix G9 English Literature totals where TOT != PP1+PP2 on batch 56. */
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = 3;
const BATCH = 56;
const dryRun = process.argv.includes("--dry-run");

(async () => {
  const rows = await query(
    `SELECT l.id learner_id, l.full_name, l.stream,
            MAX(CASE WHEN m.learning_area='English Grammar' THEN m.marks END) pp1,
            MAX(CASE WHEN m.learning_area='English Composition' THEN m.marks END) pp2,
            MAX(CASE WHEN m.learning_area='English Literature' THEN m.id END) tot_id,
            MAX(CASE WHEN m.learning_area='English Literature' THEN m.marks END) tot
     FROM learners l
     JOIN exam_marks_records m ON m.learner_id=l.id AND m.institution_id=? AND m.batch_id=?
       AND m.learning_area IN ('English Grammar','English Composition','English Literature')
     WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active'
     GROUP BY l.id, l.full_name, l.stream
     HAVING pp1 IS NOT NULL AND pp2 IS NOT NULL AND tot IS NOT NULL`
    , [JOEL, BATCH, JOEL]
  );
  let fixed = 0;
  for (const r of rows) {
    const expected = Math.round((Number(r.pp1) + Number(r.pp2)) * 100) / 100;
    const cur = Number(r.tot);
    if (Math.abs(cur - expected) < 0.05) continue;
    if (!dryRun && r.tot_id) {
      await query(`UPDATE exam_marks_records SET marks=?, updated_at=NOW() WHERE id=?`, [expected, r.tot_id]);
    }
    console.log(`${r.full_name}: English Literature ${cur} -> ${expected} (PP1=${r.pp1} PP2=${r.pp2})`);
    fixed += 1;
  }
  console.log(`\n${dryRun ? "Would fix" : "Fixed"} ${fixed} English Literature total(s)`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
