#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const trail = await query(
    `SELECT batch_id, COUNT(*) c, MIN(created_at) f, MAX(created_at) l
     FROM exam_marks_entry_trail WHERE institution_id=3 AND created_at>='2026-07-20'
     GROUP BY batch_id ORDER BY batch_id`
  );
  console.log("Entry trail since Mon:", trail);
  const g956 = await query(
    `SELECT COUNT(*) c FROM exam_marks_entry_trail t
     JOIN learners l ON l.id=t.learner_id
     WHERE t.institution_id=3 AND t.batch_id=56 AND l.grade='Grade 9'`
  );
  console.log("G9 entry trail on batch 56:", g956[0].c);
  const g951 = await query(
    `SELECT COUNT(*) c FROM exam_marks_entry_trail t
     JOIN learners l ON l.id=t.learner_id
     WHERE t.institution_id=3 AND t.batch_id=51 AND l.grade='Grade 9'`
  );
  console.log("G9 entry trail on batch 51:", g951[0].c);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
