#!/usr/bin/env node
"use strict";
/**
 * Grade 9 stream × learning-area coverage matrix (Joel Omino batch 26-27-02-ET-SEL-001).
 * Usage: node scripts/audit-g9-stream-la-matrix.js [--institution=3] [--batch=56]
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || process.argv.find((a) => a.startsWith("--institution="))?.split("=")[1] || 3);
const BATCH_ID = Number(process.env.BATCH_ID || process.argv.find((a) => a.startsWith("--batch="))?.split("=")[1] || 0);

const STREAMS = ["Blue", "Orange", "Violet", "Yellow"];

const LA_GROUPS = [
  { label: "English/KSL", keys: ["English Grammar", "English Composition", "English Literature"] },
  { label: "Kiswahili/KSL", keys: ["Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla"] },
  { label: "Mathematics", keys: ["Mathematics"] },
  { label: "Integrated Science", keys: ["Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2"] },
  { label: "Social Studies", keys: ["Social Studies"] },
  { label: "Religious Education", keys: ["Christian Religious Education Activities", "Religious Education", "CRE"] },
  { label: "Agriculture and Nutrition", keys: ["Agriculture and Nutrition", "Agriculture"] },
  { label: "Pre-Technical Studies", keys: ["Pre-Technical Studies", "Pre-Technical Studies 2"] },
  { label: "Creative Arts and Sports", keys: ["Creative Arts and Sports", "Creative Arts"] }
];

function groupHasMark(learnerMarks, group) {
  return group.keys.some((k) => {
    const v = learnerMarks[k];
    return v != null && v !== "" && v !== "—";
  });
}

(async () => {
  let batchId = BATCH_ID;
  if (!batchId) {
    const rows = await query(
      `SELECT id, batch_number FROM exam_batch_numbers
       WHERE institution_id=? AND batch_number='26-27-02-ET-SEL-001' LIMIT 1`,
      [INST]
    );
    batchId = rows[0]?.id;
  }
  if (!batchId) throw new Error("Batch not found");

  const batch = await query(`SELECT id, batch_number, term, academic_year FROM exam_batch_numbers WHERE id=?`, [batchId]);
  const report = {
    institution_id: INST,
    batch: batch[0],
    generated_at: new Date().toISOString(),
    streams: {}
  };

  for (const stream of STREAMS) {
    const learners = await query(
      `SELECT id, full_name FROM learners
       WHERE institution_id=? AND grade='Grade 9' AND stream=? AND status='Active'
       ORDER BY full_name`,
      [INST, stream]
    );
    const marks = await query(
      `SELECT m.learner_id, m.learning_area, m.marks, m.special_code
       FROM exam_marks_records m
       INNER JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.stream=?`,
      [INST, batchId, stream]
    );
    const byLearner = {};
    marks.forEach((m) => {
      if (!byLearner[m.learner_id]) byLearner[m.learner_id] = {};
      byLearner[m.learner_id][m.learning_area] = m.marks ?? m.special_code;
    });

    const laStatus = LA_GROUPS.map((g) => {
      const withMarks = learners.filter((l) => groupHasMark(byLearner[l.id] || {}, g)).length;
      return {
        learning_area: g.label,
        status: withMarks > 0 ? "HAS MARKS" : "NO MARKS",
        learners_with_marks: withMarks,
        learners_missing: learners.length - withMarks
      };
    });

    const learnerGaps = learners.map((l) => {
      const lm = byLearner[l.id] || {};
      const missing = LA_GROUPS.filter((g) => !groupHasMark(lm, g)).map((g) => g.label);
      const present = LA_GROUPS.filter((g) => groupHasMark(lm, g)).map((g) => g.label);
      return {
        name: l.full_name,
        present_count: present.length,
        missing_count: missing.length,
        missing_learning_areas: missing
      };
    }).filter((x) => x.missing_count > 0);

    report.streams[stream] = {
      learners_on_roll: learners.length,
      total_mark_rows: marks.length,
      learning_areas: laStatus,
      has_marks: laStatus.filter((x) => x.status === "HAS MARKS").map((x) => x.learning_area),
      no_marks: laStatus.filter((x) => x.status === "NO MARKS").map((x) => x.learning_area),
      learners_with_gaps: learnerGaps.length,
      sample_gaps: learnerGaps.slice(0, 5)
    };
  }

  console.log(JSON.stringify(report, null, 2));

  console.log("\n=== GRADE 9 — LEARNING AREA COVERAGE BY STREAM ===\n");
  for (const stream of STREAMS) {
    const s = report.streams[stream];
    console.log(`▸ ${stream} (${s.learners_on_roll} learners)`);
    console.log(`  ✓ HAS MARKS (${s.has_marks.length}/9): ${s.has_marks.join(", ") || "—"}`);
    console.log(`  ✗ NO MARKS (${s.no_marks.length}/9): ${s.no_marks.join(", ") || "—"}`);
    console.log("");
  }

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
