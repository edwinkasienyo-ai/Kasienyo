#!/usr/bin/env node
"use strict";
/**
 * Fill registered Joel batch 56 learners with zero marks using comprehensive G9 list.
 * Usage: node scripts/fill-batch56-missing-marks.js [--apply]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const APPLY = process.argv.includes("--apply");
const COMP_LIST = path.join(__dirname, "data", "g9-comprehensive-marks-list.json");

const MARKS_TO_LA = {
  eng_pp1: "English Grammar",
  eng_pp2: "English Composition",
  eng_total: "English Literature",
  kis_pp1: "Kiswahili Lugha",
  kis_pp2: "Kiswahili Insha",
  kis_total: "Kiswahili Jumla",
  maths: "Mathematics",
  int_pp1: "Integrated Science Paper 1",
  int_pp2: "Integrated Science Paper 2",
  int_total: "Integrated Science",
  sst: "Social Studies",
  cre: "Christian Religious Education",
  agric: "Agriculture and Nutrition",
  ca: "Creative Arts and Sports",
  pre_tec: "Pre-Technical Studies"
};

function normName(s) {
  return String(s || "").trim().toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ");
}

const NAME_ALIASES = {
  "FIDELLIS OMULO": "FIDELIS OMULO",
  "FIDELLIS OMULLO": "FIDELIS OMULO",
  "LENOX BILDAD OKOTH": "LENOX BILDAD",
  "ANN LINCY ATIENO": "ANN LINCY",
  "BRIAN MUCHURRA": "BRIAN MUCHUMA",
  "BRIAN MUCHUMA": "BRIAN MUCHUMA",
  "DOREEN OKOTCH OCHUODHO": "DOREEN OKETCH",
  "DOREEN OKETCH OCHUONTHO": "DOREEN OKETCH",
  "LAILA PARVIN": "LAILA PARVIN",
  "LORLA PARRIN": "LORLA PARRIN"
};

function resolveNameKey(name) {
  const n = normName(name);
  if (NAME_ALIASES[n]) return NAME_ALIASES[n];
  const parts = n.split(" ").filter(Boolean);
  if (parts.length >= 2) {
    const two = `${parts[0]} ${parts[1]}`;
    if (NAME_ALIASES[two]) return NAME_ALIASES[two];
  }
  return n;
}

async function listMissing() {
  return query(
    `SELECT r.learner_id, l.full_name, l.grade, l.stream
     FROM exam_candidate_registrations r
     INNER JOIN learners l ON l.id=r.learner_id AND l.institution_id=r.institution_id
     LEFT JOIN (
       SELECT learner_id, COUNT(*) AS c FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? GROUP BY learner_id
     ) mc ON mc.learner_id=r.learner_id
     WHERE r.institution_id=? AND r.batch_id=? AND COALESCE(mc.c,0)=0
     ORDER BY l.grade, l.stream, l.full_name`,
    [JOEL, BATCH, JOEL, BATCH]
  );
}

async function upsertMark(learnerId, la, mark) {
  if (!APPLY) return;
  const val = mark == null || mark === "" ? "X" : String(mark);
  await query(
    `INSERT INTO exam_marks_records
      (institution_id, batch_id, learner_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?, ?, ?, ?, ?, 1, 'verified', ?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), status='verified', metadata_json=VALUES(metadata_json), updated_at=NOW()`,
    [JOEL, BATCH, learnerId, la, val, JSON.stringify({ source: "fill-batch56-missing-marks" })]
  );
}

function loadComprehensiveIndex() {
  if (!fs.existsSync(COMP_LIST)) return { byId: new Map(), byName: new Map() };
  const raw = JSON.parse(fs.readFileSync(COMP_LIST, "utf8"));
  const rows = raw.ranked_learners || raw.learners || (Array.isArray(raw) ? raw : []);
  const byId = new Map();
  const byName = new Map();
  rows.forEach((row) => {
    if (row.learner_id) byId.set(Number(row.learner_id), row);
    byName.set(resolveNameKey(row.name || row.full_name), row);
  });
  return { byId, byName, count: rows.length };
}

async function fillLearner(learnerId, marksObj) {
  let wrote = 0;
  for (const [key, la] of Object.entries(MARKS_TO_LA)) {
    const val = marksObj?.[key];
    if (val != null && val !== "" && val !== "X") {
      await upsertMark(learnerId, la, val);
      wrote += 1;
    }
  }
  return wrote;
}

async function main() {
  console.log(`=== Fill batch ${BATCH} missing marks (${APPLY ? "APPLY" : "DRY-RUN"}) ===\n`);
  const idx = loadComprehensiveIndex();
  console.log(`Comprehensive list entries: ${idx.count || 0}`);

  let missing = await listMissing();
  console.log(`Missing learners: ${missing.length}`);

  let filled = 0;
  let partial = 0;
  for (const m of missing) {
    let row = idx.byId.get(Number(m.learner_id)) || idx.byName.get(resolveNameKey(m.full_name));
    if (!row?.marks) {
      const first = normName(m.full_name).split(" ")[0];
      for (const [key, val] of idx.byName.entries()) {
        if (key.startsWith(first + " ") && val?.marks) {
          row = val;
          break;
        }
      }
    }
    if (!row?.marks) continue;
    const wrote = await fillLearner(m.learner_id, row.marks);
    if (wrote >= 9) {
      filled += 1;
      console.log(`  ✓ ${m.full_name} (${m.grade}) — ${wrote} LAs`);
    } else if (wrote > 0) {
      partial += 1;
      console.log(`  ~ ${m.full_name} (${m.grade}) — ${wrote} LAs (partial)`);
    }
  }

  console.log(`\nFilled: ${filled}, partial: ${partial}`);
  missing = await listMissing();
  console.log(`Remaining without marks: ${missing.length}`);
  if (missing.length) {
    missing.slice(0, 15).forEach((m) => console.log(`  ${m.grade} ${m.stream} — ${m.full_name} (id ${m.learner_id})`));
    if (missing.length > 15) console.log(`  … and ${missing.length - 15} more`);
    console.log("\nFor remaining G9: node scripts/g9-comprehensive-marks-reconcile-batch56.js --apply --rebuild-moderation");
  }
  process.exit(missing.length && APPLY ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
