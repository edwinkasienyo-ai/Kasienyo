#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;

(async () => {
  const active = await query(
    `SELECT stream, COUNT(*) AS n FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'
     GROUP BY stream ORDER BY stream`,
    [JOEL]
  );
  const marks = await query(
    `SELECT l.stream, COUNT(DISTINCT l.id) AS n
     FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
     GROUP BY l.stream ORDER BY l.stream`,
    [JOEL, BATCH]
  );
  const totalActive = await query(
    `SELECT COUNT(*) AS n FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active'`,
    [JOEL]
  );
  const totalMarks = await query(
    `SELECT COUNT(DISTINCT l.id) AS n FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'`,
    [JOEL, BATCH]
  );
  const dups = await query(
    `SELECT stream, full_name, COUNT(*) AS c FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'
     GROUP BY stream, full_name HAVING c>1 ORDER BY c DESC, stream LIMIT 30`,
    [JOEL]
  );
  const fuzzy = await query(
    `SELECT id, full_name, stream FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'
     AND (full_name LIKE '%Doreen%' OR full_name LIKE '%Ochwedho%' OR full_name LIKE '%Colince%'
       OR full_name LIKE '%April%' OR full_name LIKE '%Arthur Allan%' OR full_name LIKE '%Brightone%'
       OR full_name LIKE '%Sharlet%' OR full_name LIKE '%Mitchelle%' OR full_name LIKE '%Khandy%')
     ORDER BY stream, full_name`,
    [JOEL]
  );
  console.log(JSON.stringify({ active, marks, totalActive: totalActive[0]?.n, totalMarks: totalMarks[0]?.n, dups, fuzzy }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
