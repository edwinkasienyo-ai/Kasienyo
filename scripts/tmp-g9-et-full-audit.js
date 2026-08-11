#!/usr/bin/env node
"use strict";
/** Full G9 End Term audit — batches 55+56, all LA names, moderation, timeline */
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const ET_IDS = [55, 56];
const STREAMS = ["Blue", "Orange", "Violet", "Yellow"];

(async () => {
  const batches = await query(
    `SELECT id, batch_number, term, exam_session, status, created_at, updated_at
     FROM exam_batch_numbers WHERE institution_id=? AND id IN (55,56,51) ORDER BY id`,
    [JOEL]
  );
  console.log("=== BATCHES ===");
  batches.forEach((b) => console.log(`#${b.id} ${b.batch_number} ${b.term}/${b.exam_session} status=${b.status}`));

  for (const bid of ET_IDS) {
    const bn = batches.find((b) => b.id === bid)?.batch_number || "?";
    console.log(`\n${"=".repeat(70)}\nBATCH #${bid} ${bn} — Grade 9\n${"=".repeat(70)}`);

    const totals = await query(
      `SELECT COUNT(DISTINCT m.learning_area) las, COUNT(DISTINCT m.learner_id) learners,
              COUNT(*) mark_rows, MIN(m.created_at) first_at, MAX(m.updated_at) last_at
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
      [JOEL, bid]
    );
    console.log("Totals:", totals[0]);

    const byStream = await query(
      `SELECT l.stream, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
       GROUP BY l.stream ORDER BY l.stream`,
      [JOEL, bid]
    );
    console.log("By stream:", byStream);

    const las = await query(
      `SELECT m.learning_area, l.stream, COUNT(DISTINCT m.learner_id) c
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
       GROUP BY m.learning_area, l.stream ORDER BY m.learning_area, l.stream`,
      [JOEL, bid]
    );
    console.log("\nAll learning areas (stream breakdown):");
    las.forEach((r) => console.log(`  ${r.learning_area} | ${r.stream}: ${r.c}`));

    for (const stream of STREAMS) {
      const roll = await query(
        `SELECT COUNT(*) c FROM learners WHERE institution_id=? AND grade='Grade 9' AND stream=? AND status='Active'`,
        [JOEL, stream]
      );
      const marked = await query(
        `SELECT COUNT(DISTINCT m.learner_id) c FROM exam_marks_records m
         JOIN learners l ON l.id=m.learner_id
         WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.stream=?`,
        [JOEL, bid, stream]
      );
      const laCount = await query(
        `SELECT COUNT(DISTINCT m.learning_area) c FROM exam_marks_records m
         JOIN learners l ON l.id=m.learner_id
         WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.stream=?`,
        [JOEL, bid, stream]
      );
      const pct = roll[0].c ? Math.round((marked[0].c / roll[0].c) * 100) : 0;
      console.log(`  ${stream}: roll=${roll[0].c} learners_with_any_mark=${marked[0].c} (${pct}%) distinct_LAs=${laCount[0].c}`);
    }
  }

  const mod = await query(
    `SELECT id, batch_id, status, created_at, updated_at,
            JSON_LENGTH(JSON_EXTRACT(marks_json, '$.learners')) mod_learners
     FROM exam_moderation_batches WHERE institution_id=? AND batch_id IN (51,55,56)
     ORDER BY batch_id, id DESC`,
    [JOEL]
  );
  console.log("\n=== MODERATION RECORDS (51=MidTerm ref, 55/56=EndTerm) ===");
  mod.forEach((m) => console.log(m));

  // Marks entered since Monday Jul 20 on ANY batch for G9
  const sinceMon = await query(
    `SELECT b.id, b.batch_number, b.exam_session, COUNT(*) c, MIN(m.created_at) first_at, MAX(m.updated_at) last_at
     FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     JOIN exam_batch_numbers b ON b.id=m.batch_id
     WHERE m.institution_id=? AND l.grade='Grade 9' AND m.updated_at >= '2026-07-20'
     GROUP BY b.id, b.batch_number, b.exam_session ORDER BY b.id`,
    [JOEL]
  );
  console.log("\n=== G9 marks activity since 2026-07-20 (all batches) ===");
  sinceMon.forEach((r) => console.log(r));

  // Compare MT batch 51 G9 coverage for reference
  const mt = await query(
    `SELECT COUNT(DISTINCT m.learning_area) las, COUNT(DISTINCT m.learner_id) learners, COUNT(*) rows
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=51 AND l.grade='Grade 9'`,
    [JOEL]
  );
  console.log("\n=== REF ONLY (NOT End Term): Batch #51 Mid Term G9 ===", mt[0]);

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
