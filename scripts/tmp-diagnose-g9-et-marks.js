#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;

(async () => {
  const etBatches = await query(
    `SELECT id, batch_number, status, term, exam_session FROM exam_batch_numbers
     WHERE institution_id=? AND term='Term 2' AND exam_session='End Term' AND status='active'
     ORDER BY id`,
    [JOEL]
  );
  console.log("=== Term 2 End Term active batches ===");
  console.log(JSON.stringify(etBatches, null, 2));

  for (const b of etBatches) {
    const stats = await query(
      `SELECT l.stream, m.learning_area, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
       FROM exam_marks_records m
       JOIN learners l ON l.id=m.learner_id AND l.institution_id=m.institution_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.status='Active'
       GROUP BY l.stream, m.learning_area
       ORDER BY l.stream, m.learning_area`,
      [JOEL, b.id]
    );
    const total = await query(
      `SELECT COUNT(*) mark_rows, COUNT(DISTINCT m.learner_id) learners, COUNT(DISTINCT m.learning_area) las
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
      [JOEL, b.id]
    );
    console.log(`\n--- Batch #${b.id} ${b.batch_number} ---`);
    console.log("Totals:", total[0]);
    const byStream = {};
    stats.forEach((r) => {
      if (!byStream[r.stream]) byStream[r.stream] = [];
      byStream[r.stream].push(`${r.learning_area}: ${r.learners}`);
    });
    Object.keys(byStream).sort().forEach((s) => {
      console.log(`  ${s} (${byStream[s].length} LAs):`, byStream[s].slice(0, 15).join("; "), byStream[s].length > 15 ? `...+${byStream[s].length - 15}` : "");
    });
  }

  // Moderation batches for G9
  const mod = await query(
    `SELECT mb.id, mb.batch_id, b.batch_number, mb.status,
            JSON_LENGTH(JSON_EXTRACT(mb.marks_json, '$.learners')) mod_learners
     FROM exam_moderation_batches mb
     JOIN exam_batch_numbers b ON b.id=mb.batch_id
     WHERE mb.institution_id=? AND b.term='Term 2' AND b.exam_session='End Term'
     ORDER BY mb.updated_at DESC LIMIT 10`,
    [JOEL]
  ).catch(() => []);
  console.log("\n=== Moderation records (Term 2 ET) ===");
  console.log(JSON.stringify(mod, null, 2));

  // Sample G9 learner marks count batch 56 vs all ET
  const learnerSample = await query(
    `SELECT l.full_name, l.stream, b.batch_number,
            COUNT(DISTINCT m.learning_area) la_count
     FROM learners l
     LEFT JOIN exam_marks_records m ON m.learner_id=l.id AND m.institution_id=l.institution_id
       AND m.batch_id IN (SELECT id FROM exam_batch_numbers WHERE institution_id=? AND term='Term 2' AND exam_session='End Term')
     LEFT JOIN exam_batch_numbers b ON b.id=m.batch_id
     WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active'
     GROUP BY l.id, l.full_name, l.stream, b.batch_number
     HAVING la_count > 0
     ORDER BY la_count DESC LIMIT 15`,
    [JOEL, JOEL]
  );
  console.log("\n=== Top G9 learners by LA count (Term 2 ET batches) ===");
  learnerSample.forEach((r) => console.log(`  ${r.stream} ${r.full_name}: ${r.la_count} LAs on ${r.batch_number}`));

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
