#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;

(async () => {
  const mods = await query(
    `SELECT mb.id, mb.batch_id, b.batch_number, b.term, b.exam_session, mb.status, mb.updated_at,
            JSON_LENGTH(JSON_EXTRACT(mb.marks_json, '$.learners')) learner_count
     FROM exam_moderation_batches mb
     JOIN exam_batch_numbers b ON b.id=mb.batch_id
     WHERE mb.institution_id=?
     ORDER BY mb.updated_at DESC LIMIT 20`,
    [JOEL]
  );
  console.log("=== All moderation batches (recent) ===");
  mods.forEach((m) => console.log(`  #${m.batch_id} ${m.batch_number} (${m.term}/${m.exam_session}) learners=${m.learner_count} updated=${m.updated_at}`));

  for (const bid of [51, 56, 55]) {
    const bn = (await query(`SELECT batch_number, term, exam_session FROM exam_batch_numbers WHERE id=?`, [bid]))[0];
    const g9 = await query(
      `SELECT COUNT(DISTINCT m.learner_id) learners, COUNT(DISTINCT m.learning_area) las, COUNT(*) mark_rows
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
      [JOEL, bid]
    );
    console.log(`\nBatch #${bid} ${bn?.batch_number} (${bn?.term}/${bn?.exam_session}):`, g9[0]);
    if (g9[0].las > 0) {
      const las = await query(
        `SELECT m.learning_area, COUNT(DISTINCT m.learner_id) c FROM exam_marks_records m
         JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
         GROUP BY m.learning_area ORDER BY c DESC LIMIT 25`,
        [JOEL, bid]
      );
      console.log("  LAs:", las.map((r) => `${r.learning_area}(${r.c})`).join(", "));
    }
  }

  // G9 marks by batch_id for ALL batches (top 10)
  const byBatch = await query(
    `SELECT m.batch_id, b.batch_number, b.term, b.exam_session,
            COUNT(DISTINCT m.learner_id) learners, COUNT(DISTINCT m.learning_area) las, COUNT(*) mark_rows
     FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     JOIN exam_batch_numbers b ON b.id=m.batch_id
     WHERE m.institution_id=? AND l.grade='Grade 9'
     GROUP BY m.batch_id ORDER BY mark_rows DESC LIMIT 10`,
    [JOEL]
  );
  console.log("\n=== G9 marks by batch (all) ===");
  byBatch.forEach((r) => console.log(`  #${r.batch_id} ${r.batch_number} ${r.term}/${r.exam_session}: ${r.learners} learners, ${r.las} LAs, ${r.mark_rows} rows`));

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
