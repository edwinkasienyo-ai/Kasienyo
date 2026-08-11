#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const WANYAMA = 4;
const BATCH_NUMBER = "26-27-02-ET-SEL-001";
const NAME_ALIASES = {
  "MICHEAL ONYANGO": "MICHEAEL ONYANGO",
  "MARION GORRETY.": "MARION GORRETY"
};

(async () => {
  const spec = JSON.parse(
    fs.readFileSync(path.join(__dirname, "data", "wanyama-g7-merit-2026-07.json"), "utf8")
  );
  const batch = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [WANYAMA, BATCH_NUMBER]
  );
  const batchId = batch[0].id;

  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND COALESCE(status,'active')='active'`,
    [WANYAMA]
  );
  const g7 = learners.filter((l) => l.grade === "Grade 7");

  const regs = await query(
    `SELECT r.learner_id, r.learner_name, r.grade, l.full_name, l.grade AS db_grade
     FROM exam_candidate_registrations r
     LEFT JOIN learners l ON l.id=r.learner_id
     WHERE r.institution_id=? AND r.batch_id=?`,
    [WANYAMA, batchId]
  );
  const regIds = new Set(regs.map((r) => Number(r.learner_id)));

  const marks = await query(
    `SELECT DISTINCT learner_id FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [WANYAMA, batchId]
  );
  const markIds = new Set(marks.map((m) => Number(m.learner_id)));

  const mod = await query(
    `SELECT marks_json FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [WANYAMA, batchId]
  );
  const modG7 = (mod[0]?.marks_json?.learners || []).filter((l) => /grade\s*7/i.test(l.grade || ""));

  const fileRows = [];
  for (const row of spec.learners || []) {
    const rawName = NAME_ALIASES[row.name] || row.name;
    let learner = matchParsedLearnerToDb({ full_name: rawName, stream: "All" }, g7)
      || matchParsedLearnerToDb({ full_name: rawName }, g7)
      || matchParsedLearnerToDb({ full_name: rawName }, learners);
    if (!learner && rawName === "SHARON") {
      learner = g7.find((l) => /^SHARON\b/i.test(String(l.full_name || "")));
    }
    fileRows.push({
      file_name: row.name,
      resolved: rawName,
      learner_id: learner?.id || null,
      db_name: learner?.full_name || null,
      db_grade: learner?.grade || null,
      on_batch: learner ? regIds.has(Number(learner.id)) : false,
      has_marks: learner ? markIds.has(Number(learner.id)) : false
    });
  }

  const missingOnBatch = fileRows.filter((r) => r.learner_id && !r.on_batch);
  const wrongGrade = fileRows.filter((r) => r.db_grade && r.db_grade !== "Grade 7");
  const g7RegsNotInFile = regs.filter((r) => r.db_grade === "Grade 7" && !fileRows.some((f) => Number(f.learner_id) === Number(r.learner_id)));

  console.log(JSON.stringify({
    batch_id: batchId,
    file_count: fileRows.length,
    db_g7: g7.length,
    batch_regs_total: regs.length,
    batch_g7_regs: regs.filter((r) => r.db_grade === "Grade 7").length,
    moderation_g7: modG7.length,
    missing_on_batch: missingOnBatch,
    wrong_grade: wrongGrade,
    g7_regs_not_in_file: g7RegsNotInFile.map((r) => ({ id: r.learner_id, name: r.full_name || r.learner_name, reg_grade: r.grade })),
    no_learner_match: fileRows.filter((r) => !r.learner_id).map((r) => r.file_name)
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
