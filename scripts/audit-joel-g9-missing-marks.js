#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL_INST = 3;
const GRADE = "Grade 9";

async function main() {
  const batches = await query(
    `SELECT id, batch_number, status, term, exam_session AS exam_type
     FROM exam_batch_numbers WHERE institution_id=? ORDER BY id DESC LIMIT 10`,
    [JOEL_INST]
  );
  console.log("=== BATCHES ===");
  batches.forEach((b) =>
    console.log(`#${b.id} ${b.batch_number} | status=${b.status} term=${b.term}`)
  );
  const active = batches.find((b) => String(b.status || "").toLowerCase() === "active") || batches[0];
  if (!active) {
    console.log("No batch found");
    process.exit(1);
  }
  console.log(`\n=== ACTIVE BATCH: #${active.id} ${active.batch_number} ===\n`);

  const learners = await query(
    `SELECT l.id, l.full_name, l.stream FROM learners l
     WHERE l.institution_id=? AND l.status='Active'
       AND (l.grade=? OR l.form_name=?)
     ORDER BY l.stream, l.full_name`,
    [JOEL_INST, GRADE, GRADE]
  );
  console.log(`G9 learners: ${learners.length}`);

  const marks = await query(
    `SELECT learner_id, learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, active.id]
  );
  const byLearner = new Map();
  marks.forEach((m) => {
    if (!byLearner.has(m.learner_id)) byLearner.set(m.learner_id, new Map());
    byLearner.get(m.learner_id).set(m.learning_area, m.marks);
  });

  const allLas = [...new Set(marks.map((m) => m.learning_area))].sort();
  console.log(`Learning areas with any marks: ${allLas.length}`);
  console.log(allLas.join(" | "));

  const laMissing = {};
  const learnerMissing = [];
  for (const l of learners) {
    const lm = byLearner.get(l.id) || new Map();
    const missing = [];
    for (const la of allLas) {
      const v = lm.get(la);
      if (v == null || v === "") missing.push(la);
    }
    if (missing.length) {
      learnerMissing.push({ name: l.full_name, stream: l.stream, missing });
      missing.forEach((la) => {
        if (!laMissing[la]) laMissing[la] = [];
        laMissing[la].push(l.full_name);
      });
    }
  }

  console.log(`\n=== MISSING BY LEARNING AREA (G9) ===`);
  Object.keys(laMissing)
    .sort()
    .forEach((la) => {
      console.log(`\n${la} (${laMissing[la].length} learners missing):`);
      laMissing[la].slice(0, 15).forEach((n) => console.log(`  - ${n}`));
      if (laMissing[la].length > 15) console.log(`  ... +${laMissing[la].length - 15} more`);
    });

  console.log(`\n=== PP1/PP2 TOTAL CHECK ===`);
  const ppPairs = [
    ["English PP1", "English PP2", "English Total"],
    ["Kiswahili PP1", "Kiswahili PP2", "Kiswahili Total"],
    ["Integrated Science PP1", "Integrated Science PP2", "Integrated Science Total"]
  ];
  let ppErrors = 0;
  for (const l of learners) {
    const lm = byLearner.get(l.id) || new Map();
    for (const [pp1, pp2, tot] of ppPairs) {
      const v1 = Number(lm.get(pp1));
      const v2 = Number(lm.get(pp2));
      const vt = Number(lm.get(tot));
      if (!Number.isFinite(v1) || !Number.isFinite(v2)) continue;
      const expected = v1 + v2;
      if (Number.isFinite(vt) && Math.abs(vt - expected) > 0.01) {
        ppErrors++;
        if (ppErrors <= 10)
          console.log(`  ${l.full_name}: ${pp1}=${v1}+${pp2}=${v2} expected ${expected}, got ${vt}`);
      }
    }
  }
  console.log(`PP total mismatches: ${ppErrors}`);
  console.log(`\nLearners with any missing LA: ${learnerMissing.length}/${learners.length}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
