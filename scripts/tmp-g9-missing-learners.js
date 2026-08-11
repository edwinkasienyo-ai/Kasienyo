#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
const BATCH = 56;
const MATH = ["Mathematics"];
const CA = ["Creative Arts and Sports", "Creative Arts"];

async function missingLA(stream, laKeys, label) {
  const learners = await query(
    `SELECT id, full_name FROM learners
     WHERE institution_id=3 AND grade='Grade 9' AND stream=? AND status='Active' ORDER BY full_name`,
    [stream]
  );
  const marks = await query(
    `SELECT learner_id, learning_area FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=? AND l.stream=? AND l.grade='Grade 9'`,
    [BATCH, stream]
  );
  const byL = {};
  marks.forEach((m) => {
    if (!byL[m.learner_id]) byL[m.learner_id] = new Set();
    byL[m.learner_id].add(m.learning_area);
  });
  const missing = learners.filter((l) => {
    const s = byL[l.id] || new Set();
    return !laKeys.some((k) => s.has(k));
  });
  console.log(`\n${stream} — missing ${label} (${missing.length}/${learners.length}):`);
  missing.forEach((l) => console.log(`  - ${l.full_name}`));
}

(async () => {
  await missingLA("Orange", MATH, "Mathematics");
  await missingLA("Yellow", MATH, "Mathematics");
  await missingLA("Blue", MATH, "Mathematics");
  await missingLA("Violet", CA, "Creative Arts");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
