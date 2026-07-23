#!/usr/bin/env node
"use strict";

/**
 * Archive all SSTRE marks (learner name, grade, stream, marks) to JSON before removal.
 * Run inside imis_app container:
 *   node scripts/archive-sstre-marks-recovery.js
 *   node scripts/archive-sstre-marks-recovery.js --institution=3
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");

const INSTITUTION = Number(process.argv.find((a) => a.startsWith("--institution="))?.split("=")[1]
  || process.env.JOEL_OMINO_INSTITUTION_ID
  || 3);
const OUT_DIR = path.join(__dirname, "..", "data", "archives");

async function main() {
  const { query } = require("../src/config/db");

  const acaRows = await query(
    `SELECT am.id, am.learner_id, am.subject AS learning_area, am.marks, am.special_code,
            am.grade, am.stream,
            COALESCE(am.learner_name, l.full_name, l.name) AS learner_name,
            l.admission_number, 'academic_marks' AS source_table
     FROM academic_marks am
     LEFT JOIN learners l ON l.id = am.learner_id AND l.institution_id = am.institution_id
     WHERE am.institution_id = ? AND LOWER(TRIM(am.subject)) = 'sstre'
     ORDER BY am.grade, am.stream, learner_name`,
    [INSTITUTION]
  ).catch(() => []);

  const emrRows = await query(
    `SELECT emr.id, emr.learner_id, emr.learning_area, emr.marks, emr.special_code,
            emr.grade, emr.stream,
            COALESCE(emr.learner_name, l.full_name, l.name) AS learner_name,
            l.admission_number, 'exam_marks_records' AS source_table
     FROM exam_marks_records emr
     LEFT JOIN learners l ON l.id = emr.learner_id AND l.institution_id = emr.institution_id
     WHERE emr.institution_id = ? AND LOWER(TRIM(emr.learning_area)) = 'sstre'
     ORDER BY emr.grade, emr.stream, learner_name`,
    [INSTITUTION]
  ).catch(() => []);

  const rows = [...acaRows, ...emrRows];

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(OUT_DIR, `sstre-marks-recovery-${INSTITUTION}-${stamp}.json`);
  const payload = {
    archived_at: new Date().toISOString(),
    institution_id: INSTITUTION,
    learning_area: "SSTRE",
    note: "Deprecated LA — marks preserved for recovery. SSTRE equals Social Studies (SST).",
    row_count: rows.length,
    rows: rows.map((r) => ({
      source_table: r.source_table,
      learner_id: r.learner_id,
      learner_name: r.learner_name,
      admission_number: r.admission_number,
      grade: r.grade,
      stream: r.stream,
      marks: r.marks,
      special_code: r.special_code
    }))
  };
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), "utf8");
  console.log(`[archive-sstre] Archived ${rows.length} SSTRE mark row(s) -> ${outFile}`);
}

main().catch((err) => {
  console.error("[archive-sstre] FAILED:", err.message);
  process.exit(1);
});
