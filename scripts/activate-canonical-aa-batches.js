#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const CANONICAL = [
  { id: 57, institution_id: 3, label: "Joel T1 ET ALL" },
  { id: 32, institution_id: 3, label: "Joel T2 HS G9" },
  { id: 84, institution_id: 3, label: "Joel T2 MT ALL" },
  { id: 56, institution_id: 3, label: "Joel T2 ET SEL" },
  { id: 58, institution_id: 4, label: "Wanyama T2 ET G789" }
];

(async () => {
  for (const b of CANONICAL) {
    await query(
      `UPDATE exam_batch_numbers SET status='active', updated_at=NOW() WHERE id=? AND institution_id=?`,
      [b.id, b.institution_id]
    );
    const marks = await query(
      `SELECT COUNT(DISTINCT learner_id) learners, COUNT(*) marks FROM exam_marks_records WHERE batch_id=? AND institution_id=?`,
      [b.id, b.institution_id]
    );
    console.log(b.label, "id", b.id, "active —", marks[0]);
  }
  const joel = await query(`SELECT id,batch_number,status FROM exam_batch_numbers WHERE institution_id=3 ORDER BY id`);
  const wanyama = await query(`SELECT id,batch_number,status FROM exam_batch_numbers WHERE institution_id=4 ORDER BY id`);
  console.log("\nJoel:", joel);
  console.log("Wanyama:", wanyama);
  process.exit(0);
})();
