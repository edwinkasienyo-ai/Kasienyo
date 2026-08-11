#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const BATCH = 83;

async function main() {
  const scopes = [
    ["Grade 6", "Orange", "cre"],
    ["Grade 7", "Blue", "mathematics"],
    ["Grade 7", "Orange", "mathematics"],
    ["Grade 7", "Yellow", "mathematics"],
    ["Grade 7", "Violet", "mathematics"],
    ["Grade 8", "Orange", "mathematics"]
  ];
  const laMap = { cre: "Christian Religious Education Activities", mathematics: "Mathematics" };
  for (const [grade, stream, subj] of scopes) {
    const la = laMap[subj];
    const learners = await query(
      `SELECT id FROM learners WHERE institution_id=? AND status='Active' AND (grade=? OR form_name=?) AND stream=?`,
      [JOEL, grade, grade, stream]
    );
    const marks = await query(
      `SELECT learner_id FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learning_area=? AND marks IS NOT NULL`,
      [JOEL, BATCH, la]
    );
    const have = new Set(marks.map((m) => m.learner_id));
    const entered = learners.filter((l) => have.has(l.id)).length;
    console.log(`${grade} / ${stream} / ${subj}: ${entered}/${learners.length} (${la})`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
