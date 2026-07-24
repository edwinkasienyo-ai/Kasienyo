#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = 3;
const BATCH = 83;
const GRADE = "Grade 9";
const STREAM = "Violet";
const NAME = "JOHN OTIENO";
const CORRECT_MARK = 5;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const learners = await query(
    `SELECT id, full_name FROM learners
     WHERE institution_id=? AND status='Active' AND (grade=? OR form_name=?) AND stream=?
       AND UPPER(full_name) LIKE '%JOHN%OTIENO%'`,
    [JOEL, GRADE, GRADE, STREAM]
  );
  if (!learners.length) throw new Error("John Otieno not found in G9 Violet");
  const learner = learners.find((l) => /JOHN.*OTIENO/i.test(l.full_name)) || learners[0];
  console.log(`Learner: ${learner.full_name} (#${learner.id})`);

  const existing = await query(
    `SELECT id, learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=?
       AND (learning_area='Social Studies' OR learning_area LIKE '%Social%')`,
    [JOEL, BATCH, learner.id]
  );
  existing.forEach((r) => console.log(`  Before: ${r.learning_area} = ${r.marks}`));

  if (dryRun) {
    console.log(`Would set Social Studies mark to ${CORRECT_MARK}`);
    return;
  }

  if (existing.length) {
    await query(
      `UPDATE exam_marks_records SET marks=?, updated_at=NOW(),
       metadata_json=JSON_SET(COALESCE(metadata_json,'{}'), '$.corrected', 'john-otieno-sst-05')
       WHERE id=?`,
      [CORRECT_MARK, existing[0].id]
    );
  } else {
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, learning_area, marks, entered_by, status, metadata_json)
       VALUES (?,?,?,?,?,1,'entered',?)`,
      [JOEL, BATCH, learner.id, "Social Studies", CORRECT_MARK, JSON.stringify({ source: "fix-john-otieno-sst" })]
    );
  }
  const after = await query(
    `SELECT learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area='Social Studies'`,
    [JOEL, BATCH, learner.id]
  );
  console.log(`After: Social Studies = ${after[0]?.marks}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
