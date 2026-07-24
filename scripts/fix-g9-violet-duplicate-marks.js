#!/usr/bin/env node
"use strict";
/**
 * Copy G9 Violet Agri/SST marks from auto-created duplicate learners onto canonical register names.
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = 3;
const BATCH = 83;
const GRADE = "Grade 9";
const STREAM = "Violet";

const PAIRS = [
  ["EVY MARION", "EVY MARION AKINYI"],
  ["EVY MARION", "Evy Marion Akinyi"],
  ["FABRIGRAS OMANDI", "FABRIGAS OMONDI"],
  ["IVY MARIAN", "EVY MARION AKINYI"],
  ["KEISHIA MINAGI", "KEYSHIA MINAJ"],
  ["TRACYNE VALINA", "TWAYNE VALINE"],
  ["VIDAH WHITE", "VIDAHWHITE AQUINA"],
  ["VIDAH WHITE", "Vidahwhite Azwina"],
  ["KOCH NYOK ABIEM", "KOCH NYOK"],
  ["VIOLETTE AWOIRA", "VIOLET KAMENE"]
];

async function findLearner(name) {
  const rows = await query(
    `SELECT id, full_name FROM learners
     WHERE institution_id=? AND status='Active' AND (grade=? OR form_name=?) AND stream=?
       AND UPPER(full_name)=? LIMIT 1`,
    [JOEL, GRADE, GRADE, STREAM, normalizeName(name)]
  );
  return rows[0] || null;
}

async function copyMarks(fromId, toId, dryRun) {
  const marks = await query(
    `SELECT learning_area, marks, special_code, metadata_json FROM exam_marks_records
     WHERE institution_id=? AND batch_id=? AND learner_id=?
       AND (learning_area IN ('Social Studies','Agriculture and Nutrition','Agriculture') OR learning_area LIKE '%Social%' OR learning_area LIKE '%Agricult%')`,
    [JOEL, BATCH, fromId]
  );
  for (const m of marks) {
    if (dryRun) {
      console.log(`  would copy ${m.learning_area}=${m.marks} -> learner #${toId}`);
      continue;
    }
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status, metadata_json)
       VALUES (?,?,?,?,?,?,1,'entered',?)
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), updated_at=NOW()`,
      [JOEL, BATCH, toId, m.learning_area, m.marks, m.special_code, JSON.stringify({ copied_from: fromId, fix: "g9-violet-dedup" })]
    );
  }
  return marks.length;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  console.log(dryRun ? "DRY-RUN" : "APPLY", "G9 Violet mark dedup\n");
  const done = new Set();
  for (const [canonicalName, sourceName] of PAIRS) {
    const key = `${canonicalName}|${sourceName}`;
    if (done.has(key)) continue;
    const target = await findLearner(canonicalName);
    const source = await findLearner(sourceName);
    if (!target) { console.log(`SKIP target not found: ${canonicalName}`); continue; }
    if (!source) { console.log(`SKIP source not found: ${sourceName} -> ${canonicalName}`); continue; }
    if (target.id === source.id) continue;
    console.log(`${source.full_name} (#${source.id}) -> ${target.full_name} (#${target.id})`);
    const n = await copyMarks(source.id, target.id, dryRun);
    console.log(`  ${n} mark row(s)`);
    done.add(key);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
