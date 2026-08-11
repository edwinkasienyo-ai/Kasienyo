#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const batches = await query(`SELECT id, institution_id, batch_number, status FROM exam_batch_numbers WHERE institution_id=4 OR batch_number LIKE '%043%' ORDER BY id DESC LIMIT 20`);
  const marksByInst = await query(`SELECT institution_id, batch_id, COUNT(*) n FROM exam_marks_records WHERE institution_id IN (4) OR institution_id IN (SELECT id FROM institutions WHERE LOWER(institution_name) LIKE '%wanyama%') GROUP BY institution_id, batch_id`);
  const allMarks = await query(`SELECT m.institution_id, i.institution_name, m.batch_id, b.batch_number, COUNT(*) n FROM exam_marks_records m JOIN institutions i ON i.id=m.institution_id LEFT JOIN exam_batch_numbers b ON b.id=m.batch_id WHERE LOWER(i.institution_name) LIKE '%wanyama%' GROUP BY m.institution_id, m.batch_id, b.batch_number`);
  console.log(JSON.stringify({ batches, marksByInst, allMarks }, null, 2));
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
