#!/usr/bin/env node
"use strict";
/** Print top 10 Grade 9 learners by total marks (batch #56). */
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;

(async () => {
  const rows = await query(
    `SELECT l.full_name, l.stream, l.admission_number,
            m.position, m.total_marks, m.mean_score, m.grade_label
     FROM exam_moderation_results m
     JOIN learners l ON l.id = m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.status='Active'
     ORDER BY m.position ASC, m.total_marks DESC
     LIMIT 10`,
    [JOEL, BATCH]
  );
  if (!rows.length) {
    const alt = await query(
      `SELECT l.full_name, l.stream, SUM(COALESCE(r.marks,0)) AS total_marks
       FROM learners l
       JOIN exam_marks_records r ON r.learner_id=l.id AND r.institution_id=l.institution_id AND r.batch_id=?
       WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active'
       GROUP BY l.id, l.full_name, l.stream
       ORDER BY total_marks DESC
       LIMIT 10`,
      [BATCH, JOEL]
    );
    console.log(JSON.stringify({ source: "raw_marks_sum", top10: alt }, null, 2));
    process.exit(0);
  }
  console.log(JSON.stringify({ source: "moderation", top10: rows }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
