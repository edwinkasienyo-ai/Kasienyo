#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const learners = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id=4 LIMIT 5`
  );
  const names = learners.map((l) => l.full_name).filter(Boolean);
  if (!names.length) {
    console.log(JSON.stringify({ learners: 0 }));
    process.exit(0);
  }
  const ph = names.map(() => "?").join(",");
  const orphanMarks = await query(
    `SELECT m.institution_id, i.institution_name, m.batch_id, b.batch_number, COUNT(*) n
     FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id
     JOIN institutions i ON i.id = m.institution_id
     LEFT JOIN exam_batch_numbers b ON b.id = m.batch_id
     WHERE l.full_name IN (${ph})
     GROUP BY m.institution_id, i.institution_name, m.batch_id, b.batch_number`,
    names
  );
  const wrongInst = await query(
    `SELECT m.institution_id, COUNT(*) n FROM exam_marks_records m
     JOIN learners l ON l.id = m.learner_id
     WHERE l.institution_id = 4 AND m.institution_id <> 4
     GROUP BY m.institution_id`
  ).catch(() => []);
  process.stdout.write(JSON.stringify({ sample_learners: learners, orphanMarks, wrongInst }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
