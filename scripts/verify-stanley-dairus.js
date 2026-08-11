#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT l.full_name, m.learning_area, m.marks FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE l.full_name IN ('STANLEY DAIRUS','STANLEY DAIRUS')
       AND m.batch_id=56 AND m.learning_area LIKE 'Integrated Science%'`
  );
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
