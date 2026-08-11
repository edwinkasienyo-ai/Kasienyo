#!/usr/bin/env node
"use strict";
/** Remaining G9 parent LAs per stream — batch 56 End Term only */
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
  const batch = (await query(`SELECT batch_number FROM exam_batch_numbers WHERE id=?`, [BATCH]))[0];
  console.log(`Batch #${BATCH} ${batch.batch_number} — ${GRADE} End Term 2\n`);

  const spec = getColumnGroups(GRADE).map((g) => ({
    parent: g.parentLa || g.label,
    subjects: g.components?.length
      ? g.components.flatMap((c) => c.subjects || [c.entryLa])
      : (g.subjects || [g.parentLa])
  }));

  const totals = await query(
    `SELECT COUNT(*) c, MIN(m.created_at) first_at, MAX(m.updated_at) last_at
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade=?`,
    [JOEL, BATCH, GRADE]
  );
  console.log(`Total mark rows: ${totals[0].c} (${totals[0].first_at} → ${totals[0].last_at})\n`);

  for (const stream of STREAMS) {
    const learners = await query(
      `SELECT id, full_name FROM learners WHERE institution_id=? AND grade=? AND stream=? AND status='Active' ORDER BY full_name`,
      [JOEL, GRADE, stream]
    );
    const marks = await query(
      `SELECT m.learner_id, m.learning_area, m.marks, m.special_code, m.created_at, m.metadata_json
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade=? AND l.stream=?`,
      [JOEL, BATCH, GRADE, stream]
    );
    const byLearner = {};
    marks.forEach((m) => {
      if (!byLearner[m.learner_id]) byLearner[m.learner_id] = {};
      byLearner[m.learner_id][m.learning_area] = m.marks ?? m.special_code;
    });

    console.log(`\n${"=".repeat(60)}`);
    console.log(`${stream.toUpperCase()} — ${learners.length} on roll · ${marks.length} mark rows`);
    console.log("=".repeat(60));

    const remaining = [];
    for (const la of spec) {
      const missing = learners.filter((l) =>
        !la.subjects.some((s) => hasMark(byLearner[l.id]?.[s]))
      );
      const covered = learners.length - missing.length;
      const pct = Math.round((covered / learners.length) * 100);
      const status = covered === learners.length ? "COMPLETE" : covered === 0 ? "EMPTY" : "PARTIAL";
      console.log(`  ${la.parent}: ${covered}/${learners.length} (${pct}%) [${status}]`);
      if (missing.length && missing.length < learners.length) {
        console.log(`    Missing (${missing.length}): ${missing.slice(0, 6).map((x) => x.full_name).join("; ")}${missing.length > 6 ? ` (+${missing.length - 6})` : ""}`);
      }
      if (status !== "COMPLETE") remaining.push({ la: la.parent, missing: missing.length, status });
    }
    console.log(`\n  REMAINING for ${stream}: ${remaining.length ? remaining.map((r) => `${r.la} (${r.missing} missing)`).join(", ") : "NONE — all 9 complete"}`);
  }

  // Photo vs manual heuristic: metadata_json with section key
  const sources = await query(
    `SELECT
       SUM(CASE WHEN m.metadata_json IS NOT NULL AND m.metadata_json != '' AND m.metadata_json != '{}' THEN 1 ELSE 0 END) photo_import,
       SUM(CASE WHEN m.metadata_json IS NULL OR m.metadata_json = '' OR m.metadata_json = '{}' THEN 1 ELSE 0 END) other
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade=?`,
    [JOEL, BATCH, GRADE]
  );
  console.log(`\n--- Source heuristic ---`);
  console.log(`  Photo import (metadata): ${sources[0].photo_import}`);
  console.log(`  Manual/other: ${sources[0].other}`);

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
