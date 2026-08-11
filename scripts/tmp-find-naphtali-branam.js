#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const name of ["NAPHTALI", "BRANAM", "BRIGHTONE", "BRIGHTON", "VIDAH", "IDAH"]) {
    const r = await query(
      `SELECT l.id, l.full_name, l.stream, l.status,
              (SELECT COUNT(*) FROM exam_marks_records m WHERE m.learner_id=l.id AND m.batch_id=56) mc
       FROM learners l WHERE l.institution_id=3 AND l.grade='Grade 9'
       AND l.full_name LIKE ? ORDER BY l.status, l.full_name`,
      [`%${name}%`]
    );
    console.log("\n==", name, "==");
    r.forEach((x) => console.log(x.full_name, `#${x.id}`, x.stream, x.status, "marks:", x.mc));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
