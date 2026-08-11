#!/usr/bin/env node
"use strict";
/** DEPRECATED — blindly set composite total = PP1+PP2 from DB (may exceed 100 if PP1/PP2 wrong).
 *  Use fix-g9-composite-from-photo-batch56.js instead. */
console.error("ERROR: This script is deprecated. Use fix-g9-composite-from-photo-batch56.js");
process.exit(1);
/** Fix G9 composite totals on batch 56 when stored total != sum(PP1+PP2). */
require("dotenv").config();
const { query } = require("../src/config/db");
const { sumComponentParts } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL = 3;
const BATCH = 56;
const GRADE = "Grade 9";
const COMPOSITES = [
  { pp1: "English Grammar", pp2: "English Composition", tot: "English Literature", keys: ["grm", "comp"] },
  { pp1: "Kiswahili Lugha", pp2: "Kiswahili Insha", tot: "Kiswahili Jumla", keys: ["lug", "ins"] },
  { pp1: "Integrated Science Paper 1", pp2: "Integrated Science Paper 2", tot: "Integrated Science", keys: ["pp1", "pp2"] }
];

(async () => {
  const dryRun = process.argv.includes("--dry-run");
  let fixed = 0;
  for (const cfg of COMPOSITES) {
    const rows = await query(
      `SELECT l.id learner_id, l.full_name,
              MAX(CASE WHEN m.learning_area=? THEN m.marks END) pp1,
              MAX(CASE WHEN m.learning_area=? THEN m.marks END) pp2,
              MAX(CASE WHEN m.learning_area=? THEN m.id END) tot_id,
              MAX(CASE WHEN m.learning_area=? THEN m.marks END) tot
       FROM learners l
       LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.institution_id=? AND m.batch_id=?
         AND m.learning_area IN (?,?,?)
       WHERE l.institution_id=? AND l.grade=? AND l.status='Active'
       GROUP BY l.id, l.full_name
       HAVING pp1 IS NOT NULL OR pp2 IS NOT NULL`,
      [cfg.pp1, cfg.pp2, cfg.tot, cfg.tot, JOEL, BATCH, cfg.pp1, cfg.pp2, cfg.tot, JOEL, GRADE]
    );
    for (const r of rows) {
      const resolved = {};
      if (r.pp1 != null) resolved[cfg.keys[0]] = Number(r.pp1);
      if (r.pp2 != null) resolved[cfg.keys[1]] = Number(r.pp2);
      const expected = sumComponentParts({ sumKeys: cfg.keys }, resolved, GRADE);
      if (expected == null) continue;
      const cur = r.tot != null ? Number(r.tot) : null;
      if (cur != null && Math.abs(cur - expected) < 0.05) continue;
      if (!dryRun) {
        if (r.tot_id) {
          await query(`UPDATE exam_marks_records SET marks=?, updated_at=NOW() WHERE id=?`, [expected, r.tot_id]);
        } else {
          await query(
            `INSERT INTO exam_marks_records
             (institution_id, batch_id, learner_id, learning_area, marks, entered_by, status, created_at, updated_at)
             VALUES (?,?,?,?,?,1,'entered',NOW(),NOW())`,
            [JOEL, BATCH, r.learner_id, cfg.tot, expected]
          );
        }
      }
      console.log(`${r.full_name}: ${cfg.tot} ${cur ?? "—"} -> ${expected}`);
      fixed += 1;
    }
  }
  console.log(`\n${dryRun ? "Would fix" : "Fixed"} ${fixed} composite total(s)`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
