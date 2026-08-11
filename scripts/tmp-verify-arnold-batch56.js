#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const arnold = (await query(
    `SELECT m.learning_area, m.marks FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=56 AND l.full_name='ARNOLD ODHIAMBO'
     ORDER BY m.learning_area`
  ));
  console.log("Arnold batch 56 marks:", arnold.length);
  arnold.forEach((r) => console.log(`  ${r.learning_area}: ${r.marks}`));
  const mod = await query(
    `SELECT id, processed_at, JSON_LENGTH(marks_json,'$.learners') learners
     FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56 ORDER BY id DESC LIMIT 1`
  );
  console.log("\nModeration:", mod[0]);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
