#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const fs = require("fs");
const samples = ["BRENDA ADHIAMBO", "LENOX ODHIAMBO", "AGLINE ADHIAMBO", "ASHLEY TIM", "RUTHERFORD IMANI"];
(async () => {
  for (const name of samples) {
    const rows = await query(
      `SELECT l.full_name, l.stream, m.learning_area, m.marks
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=3 AND m.batch_id=56 AND l.full_name=?
         AND m.learning_area LIKE 'Integrated Science%'
       ORDER BY m.learning_area`,
      [name]
    );
    console.log(name, rows.length ? rows.map(r => `${r.learning_area}=${r.marks}`).join(", ") : "NOT FOUND");
  }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
