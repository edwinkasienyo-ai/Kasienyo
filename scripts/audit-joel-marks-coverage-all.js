#!/usr/bin/env node
"use strict";
/**
 * Full marks coverage audit: per grade/stream, which learning areas still have learners without marks.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { getCompositeEntryConfig, normalizeLaKey } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

const CANONICAL_G9_LAS = [
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Mathematics",
  "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
  "Pre-Technical Studies",
  "Social Studies",
  "Agriculture and Nutrition",
  "Christian Religious Education Activities"
];

const CANONICAL_G8_LAS = [
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Mathematics",
  "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
  "Pre-Technical Studies",
  "Social Studies",
  "Agriculture and Nutrition",
  "Christian Religious Education Activities"
];

function canonicalLasForGrade(grade) {
  const n = Number(String(grade).replace(/\D/g, "") || 0);
  if (n >= 9) return CANONICAL_G9_LAS;
  if (n >= 7) return CANONICAL_G8_LAS;
  return CANONICAL_G8_LAS;
}

function markPresent(val) {
  return val != null && val !== "" && !Number.isNaN(Number(val));
}

function laMatch(storedLa, canonicalLa) {
  if (!storedLa || !canonicalLa) return false;
  if (storedLa === canonicalLa) return true;
  return normalizeLaKey(storedLa) === normalizeLaKey(canonicalLa);
}

async function main() {
  const batches = await query(
    `SELECT id, batch_number, status FROM exam_batch_numbers
     WHERE institution_id=? ORDER BY id DESC LIMIT 10`,
    [JOEL_INST]
  );
  const active = batches.find((b) => String(b.status || "").toLowerCase() === "active") || batches[0];
  if (!active) throw new Error("No batch found");
  console.log(`\n=== JOEL OMINO MARKS COVERAGE AUDIT ===`);
  console.log(`Institution #${JOEL_INST} | Batch #${active.id} ${active.batch_number}\n`);

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream FROM learners
     WHERE institution_id=? AND status='Active'
     ORDER BY grade, stream, full_name`,
    [JOEL_INST]
  );

  const marks = await query(
    `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL_INST, active.id]
  );

  const byLearner = new Map();
  marks.forEach((m) => {
    if (!byLearner.has(m.learner_id)) byLearner.set(m.learner_id, []);
    byLearner.get(m.learner_id).push(m);
  });

  const groups = new Map();
  learners.forEach((l) => {
    const grade = l.grade || l.form_name || "Unknown";
    const stream = l.stream || "—";
    const key = `${grade}|${stream}`;
    if (!groups.has(key)) groups.set(key, { grade, stream, learners: [] });
    groups.get(key).learners.push(l);
  });

  const report = [];
  const lines = [];

  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([key, grp]) => {
    const canonical = canonicalLasForGrade(grp.grade);
    const laStats = canonical.map((la) => {
      let missing = 0;
      const missingNames = [];
      grp.learners.forEach((l) => {
        const recs = byLearner.get(l.id) || [];
        const hit = recs.find((r) => laMatch(r.learning_area, la) && (markPresent(r.marks) || r.special_code));
        if (!hit) {
          missing += 1;
          missingNames.push(l.full_name);
        }
      });
      return { la, missing, total: grp.learners.length, missingNames };
    });

    const emptyLas = laStats.filter((s) => s.missing > 0);
    lines.push(`\n--- ${grp.grade} / ${grp.stream} (${grp.learners.length} learners) ---`);
    if (!emptyLas.length) {
      lines.push("  ALL CANONICAL LEARNING AREAS COMPLETE");
    } else {
      emptyLas.forEach((s) => {
        const pct = Math.round(((s.total - s.missing) / s.total) * 100);
        lines.push(`  ${s.la}: ${s.total - s.missing}/${s.total} entered (${pct}%) — ${s.missing} missing`);
      });
    }
    report.push({ grade: grp.grade, stream: grp.stream, learnerCount: grp.learners.length, laStats: emptyLas });
  });

  console.log(lines.join("\n"));

  const outPath = path.join(__dirname, "data", "joel-omino-marks-coverage-audit.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ batch: active, generated_at: new Date().toISOString(), report }, null, 2));
  console.log(`\nReport saved: ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
