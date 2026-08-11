#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const learner = await query(
    `SELECT id, full_name FROM learners WHERE institution_id=4 AND UPPER(full_name)='MARY IVY' LIMIT 1`
  );
  const lid = learner[0]?.id;
  const marks = await query(
    `SELECT learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=4 AND batch_id=58 AND learner_id=? ORDER BY learning_area`,
    [lid]
  );
  const mod = await query(
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=4 AND batch_id=58 ORDER BY id DESC LIMIT 1`
  );
  let mj = mod[0]?.marks_json;
  if (typeof mj === "string") mj = JSON.parse(mj);
  const entry = (mj?.learners || []).find((l) => Number(l.learner_id || l.id) === Number(lid));
  process.stdout.write(JSON.stringify({ learner: learner[0], marks, moderation_entry: entry }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
