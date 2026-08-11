#!/usr/bin/env node
"use strict";
/**
 * List G9 learners on batch #56 where composite LA has total but PP1 and/or PP2 missing.
 * Usage:
 *   node scripts/audit-g9-zonal-pp-gaps-batch56.js
 *   node scripts/audit-g9-zonal-pp-gaps-batch56.js --json
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const asJson = process.argv.includes("--json");

const COMPOSITES = [
  { key: "english", pp1: "English Grammar", pp2: "English Composition", tot: "English Literature" },
  { key: "kiswahili", pp1: "Kiswahili Lugha", pp2: "Kiswahili Insha", tot: "Kiswahili Jumla" },
  { key: "integrated_science", pp1: "Integrated Science Paper 1", pp2: "Integrated Science Paper 2", tot: "Integrated Science" }
];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

(async () => {
  const learners = await query(
    `SELECT l.id, l.full_name, l.stream
     FROM learners l
     WHERE l.institution_id = ? AND l.grade = 'Grade 9' AND l.status = 'Active'
     ORDER BY l.full_name`,
    [JOEL]
  );
  const marks = await query(
    `SELECT learner_id, learning_area, marks
     FROM exam_marks_records
     WHERE institution_id = ? AND batch_id = ?`,
    [JOEL, BATCH]
  );
  const byLearner = new Map();
  for (const m of marks) {
    if (!byLearner.has(m.learner_id)) byLearner.set(m.learner_id, {});
    byLearner.get(m.learner_id)[m.learning_area] = m.marks;
  }

  const gaps = [];
  for (const l of learners) {
    const mm = byLearner.get(l.id) || {};
    for (const c of COMPOSITES) {
      const pp1 = num(mm[c.pp1]);
      const pp2 = num(mm[c.pp2]);
      const tot = num(mm[c.tot]);
      const missingPp1 = pp1 == null;
      const missingPp2 = pp2 == null;
      const hasTot = tot != null;
      const sumMismatch = pp1 != null && pp2 != null && tot != null && Math.abs(tot - Math.round(pp1 + pp2)) > 0.05;
      if ((hasTot && (missingPp1 || missingPp2)) || sumMismatch) {
        gaps.push({
          learner_id: l.id,
          name: l.full_name,
          stream: l.stream,
          composite: c.key,
          pp1: pp1 ?? "—",
          pp2: pp2 ?? "—",
          total: tot ?? "—",
          issue: (missingPp1 || missingPp2) ? "missing_pp" : "total_mismatch",
          expected_total: pp1 != null && pp2 != null ? Math.round(pp1 + pp2) : null
        });
      }
    }
  }

  if (asJson) {
    console.log(JSON.stringify({ batch_id: BATCH, count: gaps.length, gaps }, null, 2));
    process.exit(0);
  }

  console.log(`G9 composite PP gaps — batch #${BATCH} (${gaps.length} issue(s))`);
  console.log("=".repeat(72));
  for (const g of gaps) {
    const extra = g.issue === "total_mismatch" ? ` expected=${g.expected_total}` : "";
    console.log(`${g.name} (${g.stream}) — ${g.composite}: PP1=${g.pp1} PP2=${g.pp2} TOT=${g.total} [${g.issue}]${extra}`);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
