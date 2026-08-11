#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const bid of [51, 55, 56]) {
    const b = await query(`SELECT batch_number, term, exam_session FROM exam_batch_numbers WHERE id=?`, [bid]);
    const s = await query(
      `SELECT COUNT(DISTINCT m.learning_area) las, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows,
              MIN(m.created_at) first_at, MAX(m.updated_at) last_at
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=3 AND m.batch_id=? AND l.grade='Grade 9'`,
      [bid]
    );
    console.log(`#${bid} ${b[0]?.batch_number} (${b[0]?.term}/${b[0]?.exam_session}):`, s[0]);
  }
  const mod51 = await query(
    `SELECT id, status, updated_at FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=51 LIMIT 3`
  );
  const mod56 = await query(
    `SELECT id, status, updated_at FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56 LIMIT 3`
  );
  console.log("mod batch 51:", mod51);
  console.log("mod batch 56:", mod56);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
