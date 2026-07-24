#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);

const CANONICAL_BY_GRADE = (grade) => {
  const n = Number(String(grade).replace(/\D/g, "") || 0);
  if (n <= 6) {
    return [
      "English Grammar", "English Composition", "English Literature",
      "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
      "Mathematics", "Christian Religious Education Activities"
    ];
  }
  if (n <= 8) {
    return [
      "English Grammar", "English Composition", "English Literature",
      "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
      "Mathematics",
      "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
      "Pre-Technical Studies", "Social Studies", "Agriculture and Nutrition",
      "Christian Religious Education Activities"
    ];
  }
  return [
    "English Grammar", "English Composition", "English Literature",
    "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
    "Mathematics",
    "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
    "Pre-Technical Studies", "Social Studies", "Agriculture and Nutrition",
    "Christian Religious Education Activities"
  ];
};

function normLa(a) {
  return String(a || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function laMatch(stored, canonical) {
  const s = normLa(stored);
  const c = normLa(canonical);
  if (s === c) return true;
  if (c.includes("agriculture") && s.includes("agriculture")) return true;
  if (c.includes("social") && s.includes("social")) return true;
  if (c.includes("integrated science") && s.includes("integrated science") && !c.includes("paper")) {
    return s === c || (s.includes("integrated") && !s.includes("paper"));
  }
  return false;
}

async function main() {
  const batches = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND status='active' LIMIT 1`,
    [JOEL]
  );
  const batch = batches[0] || (await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL]
  ))[0];
  if (!batch) throw new Error("No batch");

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream FROM learners
     WHERE institution_id=? AND status='Active' ORDER BY grade, stream, full_name`,
    [JOEL]
  );
  const marks = await query(
    `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL, batch.id]
  );
  const byLearner = new Map();
  marks.forEach((m) => {
    if (!byLearner.has(m.learner_id)) byLearner.set(m.learner_id, []);
    byLearner.get(m.learner_id).push(m);
  });

  const groups = new Map();
  learners.forEach((l) => {
    const grade = l.grade || l.form_name;
    const key = `${grade}|${l.stream}`;
    if (!groups.has(key)) groups.set(key, { grade, stream: l.stream, learners: [] });
    groups.get(key).learners.push(l);
  });

  const report = [];
  const lines = [`Batch #${batch.id} ${batch.batch_number}`, ""];

  [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([, grp]) => {
    const las = CANONICAL_BY_GRADE(grp.grade);
    const laStats = las.map((la) => {
      let missing = 0;
      const names = [];
      grp.learners.forEach((l) => {
        const recs = byLearner.get(l.id) || [];
        const hit = recs.find((r) => laMatch(r.learning_area, la) && (r.marks != null || r.special_code));
        if (!hit) { missing += 1; names.push(l.full_name); }
      });
      return { la, entered: grp.learners.length - missing, total: grp.learners.length, missing, names };
    }).filter((s) => s.missing > 0);

    lines.push(`--- ${grp.grade} / ${grp.stream} (${grp.learners.length} learners) ---`);
    if (!laStats.length) {
      lines.push("  ALL CANONICAL LEARNING AREAS COMPLETE");
    } else {
      laStats.forEach((s) => {
        const pct = Math.round((s.entered / s.total) * 100);
        lines.push(`  ${s.la}: ${s.entered}/${s.total} (${pct}%) — ${s.missing} missing`);
      });
    }
    lines.push("");
    report.push({ grade: grp.grade, stream: grp.stream, learnerCount: grp.learners.length, incomplete: laStats });
  });

  console.log(lines.join("\n"));
  const outPath = path.join(__dirname, "data", "joel-all-grades-streams-gaps.json");
  fs.writeFileSync(outPath, JSON.stringify({ batch, generated_at: new Date().toISOString(), report }, null, 2));
  console.log(`Saved: ${outPath}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
