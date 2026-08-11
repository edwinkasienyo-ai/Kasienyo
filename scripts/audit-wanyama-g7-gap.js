#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const WANYAMA = 4;
const GRADE = "Grade 7";

(async () => {
  const spec = JSON.parse(
    fs.readFileSync(path.join(__dirname, "data", "wanyama-g7-merit-2026-07.json"), "utf8")
  );
  const fileNames = (spec.learners || []).map((r) => r.name);

  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND COALESCE(status,'active')='active' AND grade=?`,
    [WANYAMA, GRADE]
  );

  const batch = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [WANYAMA, spec.batch_number]
  );
  const batchId = batch[0]?.id;

  const mod = batchId ? await query(
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [WANYAMA, batchId]
  ) : [];

  const modLearners = mod[0]?.marks_json?.learners || [];
  const g7Mod = modLearners.filter((l) => String(l.grade || "").toLowerCase() === "grade 7");

  const unmatched = [];
  const matched = [];
  for (const row of spec.learners || []) {
    const hit = matchParsedLearnerToDb({ full_name: row.name }, learners)
      || (row.name === "SHARON" ? learners.find((l) => /^SHARON\b/i.test(l.full_name || "")) : null);
    if (hit) matched.push({ file: row.name, db: hit.full_name, id: hit.id });
    else unmatched.push(row.name);
  }

  console.log(JSON.stringify({
    file_count: fileNames.length,
    db_g7_learners: learners.length,
    moderation_g7: g7Mod.length,
    matched: matched.length,
    unmatched,
    db_names: learners.map((l) => l.full_name).sort()
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
