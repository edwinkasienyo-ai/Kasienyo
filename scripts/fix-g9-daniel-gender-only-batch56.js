#!/usr/bin/env node
"use strict";
/** ONLY Daniel Philip marks + listed gender updates. No other learners touched. */
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = !process.argv.includes("--apply");

const DANIEL_MARKS = {
  "Integrated Science Paper 1": 69,
  "Integrated Science Paper 2": 21,
  "Integrated Science": 90,
  "Social Studies": 98
};

const GENDER_F = [
  "VIVIEN ROZYL",
  "BRIANA KAGEHA",
  "NICOLE JACKY ATIENO",
  "NICOLE ATIENO",
  "VIVIAN ATIENO",
  "BLESSINGS NATASHA"
];

const GENDER_M = [
  "VICTOR ANGATIA",
  "LEON HENRY OMONDI",
  "BEN FORTUNE"
];

function norm(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
}

async function upsertMark(learnerId, regId, la, marks) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [JOEL, BATCH, learnerId, regId, la, marks, USER_ID,
      JSON.stringify({ source: "g9-daniel-gender-only-batch56", at: new Date().toISOString() })]
  );
}

(async () => {
  console.log(`[g9-daniel-gender] ${dryRun ? "DRY-RUN" : "APPLY"}`);

  const learners = await query(
    `SELECT id, full_name, stream, gender FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );
  const byName = new Map(learners.map((l) => [norm(l.full_name), l]));

  const daniel = byName.get(norm("DANIEL PHILIP"));
  if (!daniel) {
    console.error("DANIEL PHILIP not found in DB");
    process.exit(1);
  }

  const reg = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, daniel.id]
  );
  const regId = reg[0]?.id || null;

  if (!dryRun && regId) {
    for (const [la, val] of Object.entries(DANIEL_MARKS)) {
      await upsertMark(daniel.id, regId, la, val);
      console.log(`  Daniel ${la} → ${val}`);
    }
  } else {
    Object.entries(DANIEL_MARKS).forEach(([la, val]) => console.log(`  Daniel ${la} → ${val}`));
  }

  for (const name of GENDER_F) {
    const l = byName.get(norm(name));
    if (!l) { console.log(`  SKIP F (not found): ${name}`); continue; }
    if (!dryRun) await query(`UPDATE learners SET gender='Female' WHERE id=?`, [l.id]);
    console.log(`  Gender F: ${l.full_name}`);
  }
  for (const name of GENDER_M) {
    const l = byName.get(norm(name));
    if (!l) { console.log(`  SKIP M (not found): ${name}`); continue; }
    if (!dryRun) await query(`UPDATE learners SET gender='Male' WHERE id=?`, [l.id]);
    console.log(`  Gender M: ${l.full_name}`);
  }

  if (!dryRun) {
    const { spawnSync } = require("child_process");
    const path = require("path");
    spawnSync(process.execPath, [path.join(__dirname, "vps-g9-process-moderation-batch56.js")], {
      stdio: "inherit", cwd: path.join(__dirname, "..")
    });
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
