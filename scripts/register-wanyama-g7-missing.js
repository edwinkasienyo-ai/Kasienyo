#!/usr/bin/env node
"use strict";
/**
 * Register missing Wanyama G7 learners from merit photo JSON, import marks, rebuild moderation/merit.
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const wf = require("../src/services/examWorkflowPipelineService");
const { filterRowByTableColumns } = require("../src/utils/tableColumns");

function splitName(fullName) {
  const parts = String(fullName || "").trim().toUpperCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return { first_name: "LEARNER", last_name: "—", full_name: "LEARNER" };
  if (parts.length === 1) return { first_name: parts[0], last_name: parts[0], full_name: parts[0] };
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(" "),
    full_name: parts.join(" ")
  };
}

async function registerLearner(fullName, grade, stream = null) {
  const parsed = splitName(fullName);
  const name = parsed.full_name;
  if (!name) return null;
  const hit = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND UPPER(TRIM(full_name))=? AND grade=? LIMIT 1`,
    [WANYAMA, name, grade]
  );
  if (hit[0]) return hit[0];
  const countRows = await query(`SELECT COUNT(*) AS c FROM learners WHERE institution_id=?`, [WANYAMA]).catch(() => [{ c: 0 }]);
  const seq = Number(countRows[0]?.c || 0) + 1;
  const base = {
    institution_id: WANYAMA,
    full_name: name,
    first_name: parsed.first_name,
    last_name: parsed.last_name,
    admission_number: `WNY-G7-${String(seq).padStart(3, "0")}`,
    grade,
    stream,
    status: "active",
    birth_certificate_number: `BC/043/WNY/G7/${String(seq).padStart(4, "0")}`,
    date_of_admission: "2026-01-06",
    nationality: "Kenyan",
    county: "Homa Bay",
    sub_county: "Suba",
    location: "Mbita",
    year_joined: 2026,
    term_joined: "Term 1"
  };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(insertRow)
  );
  const id = Number(result.insertId || 0);
  const rows = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners WHERE id=? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

const WANYAMA = Number(process.env.WANYAMA_INSTITUTION_ID || 4);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = "26-27-02-ET-SEL-001";

const NAME_ALIASES = {
  "BRARIL MILTON": "BRARIL MILTON",
  "MICHEAL ONYANGO": "MICHEAEL ONYANGO",
  "MARION GORRETY.": "MARION GORRETY"
};

function resolveG7Learner(rawName, learners) {
  const target = String(rawName || "").trim().toUpperCase();
  const exact = learners.find((l) => String(l.full_name || "").trim().toUpperCase() === target);
  if (exact) return exact;
  if (target === "SHARON") {
    return learners.find((l) => /^SHARON\b/i.test(String(l.full_name || ""))) || null;
  }
  if (target === "MARION GORRETY") {
    return learners.find((l) => /MARION\s+GORRETY/i.test(String(l.full_name || ""))) || null;
  }
  return matchParsedLearnerToDb({ full_name: rawName, stream: "All" }, learners)
    || matchParsedLearnerToDb({ full_name: rawName }, learners);
}

const MANUAL_REGISTER = [
  { full_name: "MARION GORRETY", grade: "Grade 7", stream: null },
  { full_name: "SHARON", grade: "Grade 7", stream: null }
];

async function resolveBatch() {
  const rows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [WANYAMA, BATCH_NUMBER]
  );
  if (!rows[0]) throw new Error(`Batch not found: ${BATCH_NUMBER}`);
  return rows[0];
}

async function ensureRegistration(batchId, learner, grade) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [WANYAMA, batchId, learner.id]
  );
  if (existing[0]?.id) return Number(existing[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [WANYAMA, batchId, learner.id, learner.full_name, learner.admission_number || "",
      grade, learner.stream || "All", "registered", 1]
  );
  return Number(res.insertId);
}

async function upsertMark(batchId, learnerId, regId, la, value) {
  if (value == null || value === "") return false;
  const isX = String(value).toUpperCase() === "X";
  const marks = isX ? null : Number(value);
  if (!isX && (!Number.isFinite(marks) || marks < 0 || marks > 100)) return false;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      WANYAMA, batchId, learnerId, regId, la,
      isX ? null : marks,
      isX ? "X" : null,
      USER_ID,
      "entered",
      JSON.stringify({ source: "wanyama-g7-missing-register", imported_at: new Date().toISOString() })
    ]
  );
  return true;
}

(async () => {
  const spec = JSON.parse(
    fs.readFileSync(path.join(__dirname, "data", "wanyama-g7-merit-2026-07.json"), "utf8")
  );
  const batch = await resolveBatch();
  const batchId = Number(batch.id);
  const grade = spec.grade || "Grade 7";
  const subjects = spec.subjects || [];

  const registered = [];
  for (const row of MANUAL_REGISTER) {
    const learner = await registerLearner(row.full_name, row.grade, row.stream);
    if (learner) registered.push(learner);
  }

  let learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND COALESCE(status,'active')='active' AND grade=?`,
    [WANYAMA, grade]
  );

  let matched = 0;
  let written = 0;
  const unmatched = [];
  const linked = [];

  for (const row of spec.learners || []) {
    const rawName = NAME_ALIASES[row.name] || row.name;
    const learner = resolveG7Learner(rawName, learners);
    if (!learner) {
      unmatched.push(rawName);
      continue;
    }
    matched += 1;
    const regId = await ensureRegistration(batchId, learner, grade);
    const marks = Array.isArray(row.marks) ? row.marks : [];
    for (let i = 0; i < subjects.length; i += 1) {
      if (await upsertMark(batchId, learner.id, regId, subjects[i], marks[i])) written += 1;
    }
    linked.push({ name: rawName, learner_id: learner.id });
  }

  const moderation = await wf.processModeration(query, WANYAMA, batchId, { incremental: false }, USER_ID);
  const merit = await wf.generateMeritList(query, WANYAMA, batchId, USER_ID);

  const g7Count = await query(
    `SELECT COUNT(DISTINCT l.id) n FROM learners l
     JOIN exam_candidate_registrations r ON r.learner_id=l.id AND r.batch_id=?
     WHERE l.institution_id=? AND l.grade='Grade 7'`,
    [batchId, WANYAMA]
  );

  process.stdout.write(JSON.stringify({
    batch_id: batchId,
    batch_number: BATCH_NUMBER,
    newly_registered: registered.map((l) => ({ id: l.id, name: l.full_name })),
    matched,
    written,
    unmatched,
    g7_on_batch: Number(g7Count[0]?.n || 0),
    moderation_learners: moderation?.marks_json?.learners?.length || 0,
    moderation_g7: (moderation?.marks_json?.learners || []).filter((l) => /grade\s*7/i.test(l.grade || "")).length,
    merit_generated: Boolean(merit),
    linked_count: linked.length
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
