#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { getColumnGroups } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL = 3;
const BATCH = 56;
const GRADE = "Grade 9";
const STREAMS = ["Blue", "Orange", "Violet", "Yellow"];

function hasMark(val) {
  if (val == null || val === "" || val === "—") return false;
  const s = String(val).trim().toUpperCase();
  if (s === "X" || s === "Y") return true;
  return Number.isFinite(Number(val));
}

(async () => {
  const dupes = await query(
    `SELECT full_name, stream, COUNT(*) c, GROUP_CONCAT(id ORDER BY id) ids
     FROM learners WHERE institution_id=? AND grade=? AND status='Active'
     GROUP BY full_name, stream HAVING c>1 ORDER BY c DESC LIMIT 20`,
    [JOEL, GRADE]
  );
  console.log("\n=== DUPLICATE ACTIVE LEARNERS ===");
  dupes.forEach((d) => console.log(`  ${d.stream} ${d.full_name}: ${d.c} (${d.ids})`));

  const createdToday = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND grade=? AND status='Active'
       AND admission_number LIKE 'JOC/G9/%'
     ORDER BY stream, full_name LIMIT 40`,
    [JOEL, GRADE]
  );
  console.log(`\n=== AUTO-CREATED LEARNERS (JOC/G9/*): ${createdToday.length} shown ===`);
  createdToday.slice(0, 15).forEach((l) => console.log(`  ${l.stream} ${l.full_name} (${l.admission_number})`));

  const arnold = await query(
    `SELECT m.learning_area, m.marks FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE l.institution_id=? AND l.full_name LIKE ? AND l.stream='Blue' AND m.batch_id=?
     ORDER BY m.learning_area`,
    [JOEL, "%ARNOLD%", BATCH]
  );
  console.log("\n=== ARNOLD ODHIAMBO (Blue) — batch #56 ===");
  arnold.forEach((m) => console.log(`  ${m.learning_area}: ${m.marks}`));

  const spec = getColumnGroups(GRADE).map((g) => ({
    parent: g.parentLa || g.label,
    subjects: g.components?.length
      ? g.components.flatMap((c) => c.subjects || [c.entryLa])
      : (g.subjects || [g.parentLa])
  }));

  console.log("\n=== MISSING MARKS (canonical roll only — exclude JOC/G9 dupes) ===");
  for (const stream of STREAMS) {
    const learners = await query(
      `SELECT id, full_name FROM learners
       WHERE institution_id=? AND grade=? AND stream=? AND status='Active'
         AND admission_number NOT LIKE 'JOC/G9/%'
       ORDER BY full_name`,
      [JOEL, GRADE, stream]
    );
    const marks = await query(
      `SELECT m.learner_id, m.learning_area, m.marks, m.special_code
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade=? AND l.stream=?
         AND l.admission_number NOT LIKE 'JOC/G9/%'`,
      [JOEL, BATCH, GRADE, stream]
    );
    const byLearner = {};
    marks.forEach((m) => {
      if (!byLearner[m.learner_id]) byLearner[m.learner_id] = {};
      byLearner[m.learner_id][m.learning_area] = m.marks ?? m.special_code;
    });

    console.log(`\n${stream.toUpperCase()} — ${learners.length} canonical learners`);
    for (const la of spec) {
      const missing = learners.filter((l) =>
        !la.subjects.some((s) => hasMark(byLearner[l.id]?.[s]))
      );
      const covered = learners.length - missing.length;
      const pct = learners.length ? Math.round((covered / learners.length) * 100) : 0;
      const status = covered === learners.length ? "COMPLETE" : covered === 0 ? "EMPTY" : "PARTIAL";
      console.log(`  ${la.parent}: ${covered}/${learners.length} (${pct}%) [${status}]`);
      if (missing.length && missing.length <= 8) {
        console.log(`    Missing: ${missing.map((x) => x.full_name).join("; ")}`);
      } else if (missing.length) {
        console.log(`    Missing (${missing.length}): ${missing.slice(0, 5).map((x) => x.full_name).join("; ")} (+${missing.length - 5})`);
      }
    }
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
