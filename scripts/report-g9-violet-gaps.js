#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const GRADE = "Grade 9";
const STREAM = "Violet";
const BATCH_ID = Number(process.env.JOEL_BATCH_ID || 83);

const CANONICAL_LAS = [
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Mathematics",
  "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
  "Pre-Technical Studies", "Social Studies", "Agriculture and Nutrition",
  "Christian Religious Education Activities"
];

function normLa(a) {
  return String(a || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function laMatch(stored, canonical) {
  const s = normLa(stored);
  const c = normLa(canonical);
  if (s === c) return true;
  if (c.includes("agriculture") && s.includes("agriculture")) return true;
  if (c.includes("social studies") && s.includes("social")) return true;
  return false;
}

function hasMark(rec) {
  return rec && (rec.marks != null && rec.marks !== "" || rec.special_code);
}

async function main() {
  const learners = await query(
    `SELECT id, full_name, admission_number FROM learners
     WHERE institution_id=? AND status='Active' AND (grade=? OR form_name=?) AND stream=?
     ORDER BY full_name`,
    [JOEL, GRADE, GRADE, STREAM]
  );
  const marks = await query(
    `SELECT learner_id, learning_area, marks, special_code FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL, BATCH_ID]
  );
  const byLearner = new Map();
  marks.forEach((m) => {
    if (!byLearner.has(m.learner_id)) byLearner.set(m.learner_id, []);
    byLearner.get(m.learner_id).push(m);
  });

  const missingSst = [];
  const missingAgri = [];
  const gapsByLa = {};
  CANONICAL_LAS.forEach((la) => { gapsByLa[la] = []; });

  learners.forEach((l) => {
    const recs = byLearner.get(l.id) || [];
    CANONICAL_LAS.forEach((la) => {
      const hit = recs.find((r) => laMatch(r.learning_area, la) && hasMark(r));
      if (!hit) gapsByLa[la].push(l.full_name);
    });
    const sst = recs.find((r) => laMatch(r.learning_area, "Social Studies") && hasMark(r));
    const agri = recs.find((r) => laMatch(r.learning_area, "Agriculture and Nutrition") && hasMark(r));
    if (!sst) missingSst.push({ name: l.full_name, adm: l.admission_number, id: l.id });
    if (!agri) missingAgri.push({ name: l.full_name, adm: l.admission_number, id: l.id });
  });

  const missingBoth = missingSst.filter((s) => missingAgri.some((a) => a.id === s.id));

  console.log(`\n=== G9 VIOLET — Batch #${BATCH_ID} ===`);
  console.log(`Learners on roll: ${learners.length}\n`);

  console.log(`--- Missing Social Studies (${missingSst.length}) ---`);
  missingSst.forEach((x) => console.log(`  ${x.name} (${x.adm || "no adm"})`));

  console.log(`\n--- Missing Agriculture (${missingAgri.length}) ---`);
  missingAgri.forEach((x) => console.log(`  ${x.name} (${x.adm || "no adm"})`));

  console.log(`\n--- Missing BOTH SST + Agriculture (${missingBoth.length}) ---`);
  missingBoth.forEach((x) => console.log(`  ${x.name}`));

  console.log(`\n--- All learning area gaps (G9 Violet) ---`);
  CANONICAL_LAS.forEach((la) => {
    const n = gapsByLa[la].length;
    if (n) console.log(`  ${la}: ${learners.length - n}/${learners.length} entered — ${n} missing`);
  });

  const out = {
    grade: GRADE,
    stream: STREAM,
    batch_id: BATCH_ID,
    learner_count: learners.length,
    missing_sst: missingSst,
    missing_agriculture: missingAgri,
    missing_both: missingBoth,
    gaps_by_la: Object.fromEntries(
      CANONICAL_LAS.map((la) => [la, { missing: gapsByLa[la].length, names: gapsByLa[la] }])
    )
  };
  const outPath = path.join(__dirname, "data", "g9-violet-marks-gaps.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`\nSaved: ${outPath}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
