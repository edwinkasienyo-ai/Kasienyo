#!/usr/bin/env node
"use strict";
/** Compare batch 56 G9 marks: DB vs API listMarksForEntry */
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const JOEL = 3;
const BATCH = 56;

(async () => {
  const batch = (await query(`SELECT id, batch_number FROM exam_batch_numbers WHERE id=?`, [BATCH]))[0];
  console.log("Batch:", batch);

  const db = await query(
    `SELECT l.stream, COUNT(DISTINCT m.learning_area) las, COUNT(*) rows, COUNT(DISTINCT m.learner_id) learners
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
     GROUP BY l.stream ORDER BY l.stream`,
    [JOEL, BATCH]
  );
  console.log("\n=== DB exam_marks_records by stream ===");
  db.forEach((r) => console.log(r));

  const dbLas = await query(
    `SELECT m.learning_area, COUNT(DISTINCT m.learner_id) c
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
     GROUP BY m.learning_area ORDER BY c DESC`,
    [JOEL, BATCH]
  );
  console.log("\n=== DB learning areas (learner count) ===");
  dbLas.forEach((r) => console.log(`  ${r.learning_area}: ${r.c}`));

  let apiItems = [];
  try {
    apiItems = await wf.listMarksForEntry(query, JOEL, BATCH, { grade: "Grade 9" });
  } catch (e) {
    console.log("API error:", e.message);
  }
  console.log(`\n=== API /marks/entry items: ${apiItems.length} ===`);
  const apiByLa = {};
  const apiByStream = {};
  apiItems.forEach((it) => {
    const la = it.learning_area || it.matched_learning_area || "?";
    apiByLa[la] = (apiByLa[la] || 0) + 1;
    const st = it.stream || "?";
    apiByStream[st] = (apiByStream[st] || 0) + 1;
  });
  console.log("API by stream:", apiByStream);
  console.log("API top LAs:");
  Object.entries(apiByLa).sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([k, v]) => console.log(`  ${k}: ${v}`));

  // Moderation check (no JSON sort)
  const mod = await query(
    `SELECT id, batch_id, status, updated_at FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? LIMIT 1`,
    [JOEL, BATCH]
  );
  console.log("\nModeration batch 56:", mod[0] || "NONE");

  // Any marks on other batches for G9 active?
  const other = await query(
    `SELECT b.id, b.batch_number, COUNT(*) c
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     JOIN exam_batch_numbers b ON b.id=m.batch_id
     WHERE m.institution_id=? AND l.grade='Grade 9' AND b.status='active'
     GROUP BY b.id, b.batch_number ORDER BY c DESC`,
    [JOEL]
  );
  console.log("\n=== G9 marks on ALL active batches ===");
  other.forEach((r) => console.log(r));

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
