#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

async function main() {
  console.log("=== JOEL (inst 3) BATCHES ===");
  const joelBatches = await query(
    `SELECT id, batch_number, term, exam_session, status, academic_year
     FROM exam_batch_numbers WHERE institution_id=3 ORDER BY academic_year, term, id`
  );
  joelBatches.forEach((b) => console.log(JSON.stringify(b)));

  console.log("\n=== WANYAMA (inst 4) BATCHES ===");
  const wBatches = await query(
    `SELECT id, batch_number, term, exam_session, status, academic_year
     FROM exam_batch_numbers WHERE institution_id=4 ORDER BY id`
  );
  wBatches.forEach((b) => console.log(JSON.stringify(b)));

  console.log("\n=== MARKS BY BATCH (Joel) ===");
  const jMarks = await query(
    `SELECT batch_id, COUNT(*) n, COUNT(DISTINCT learner_id) learners
     FROM exam_marks_records WHERE institution_id=3 GROUP BY batch_id`
  );
  console.log(jMarks);

  console.log("\n=== MARKS BY BATCH (Wanyama) ===");
  const wMarks = await query(
    `SELECT batch_id, COUNT(*) n, COUNT(DISTINCT learner_id) learners
     FROM exam_marks_records WHERE institution_id=4 GROUP BY batch_id`
  );
  console.log(wMarks);

  console.log("\n=== REGISTRATIONS BY BATCH (Joel) ===");
  const jRegs = await query(
    `SELECT batch_id, COUNT(*) n FROM exam_candidate_registrations WHERE institution_id=3 GROUP BY batch_id`
  );
  console.log(jRegs);

  console.log("\n=== MODERATION BATCHES (Joel) ===");
  const jMod = await query(
    `SELECT batch_id, CHAR_LENGTH(COALESCE(marks_json,'')) len FROM exam_moderation_batches WHERE institution_id=3`
  );
  console.log(jMod);

  console.log("\n=== ORPHAN / OLD BATCH NUMBERS ===");
  const orphan = await query(
    `SELECT id, institution_id, batch_number FROM exam_batch_numbers
     WHERE institution_id NOT IN (3,4) OR batch_number LIKE '%26-27%'`
  );
  console.log(orphan);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
