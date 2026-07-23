#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const institutions = await query("SELECT id, institution_name, institution_code FROM institutions ORDER BY id");
  const learners = await query("SELECT id, institution_id, full_name, admission_number FROM learners ORDER BY id");
  const demoUsers = await query(
    "SELECT id, institution_id, username, full_name FROM users WHERE username LIKE 'demo_%' OR username LIKE 'Demo%' OR full_name LIKE 'Demo %'"
  );
  const exams = await query("SELECT COUNT(*) AS c FROM academic_exams");
  const marks = await query("SELECT COUNT(*) AS c FROM academic_marks");
  const batches = await query("SELECT COUNT(*) AS c FROM exam_batch_numbers");
  const registry = await query("SELECT COUNT(*) AS c FROM demo_data_registry");
  const joelLearners = await query(
    "SELECT COUNT(*) AS c FROM learners WHERE institution_id = (SELECT id FROM institutions WHERE institution_code = '042/CS/001' LIMIT 1)"
  );
  console.log({
    institutions,
    learners,
    demoUsers,
    joel_omino_learners: joelLearners[0]?.c,
    exam_batches: batches[0]?.c,
    demo_registry: registry[0]?.c,
    academic_exams: exams[0]?.c,
    academic_marks: marks[0]?.c
  });
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
