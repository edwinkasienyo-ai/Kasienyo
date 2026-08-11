"use strict";

const { query } = require("../config/db");
const { normalizeName } = require("./joelOminoPdfParser");
const { resolveInstitutionId } = require("./joelOminoExamImportService");
const { fillAbsentSubjects, isSpecialMarkCode } = require("./joelOminoLearningAreaGroups");
const { normalizeSparseSubjectMarks } = require("./joelOminoDocxParser");
const {
  buildParsedLearnerLookup,
  matchDbLearnerToParsed,
  matchParsedLearnerToDb
} = require("./joelOminoLearnerMatch");
const {
  importJoelOminoHeadStartGrade9,
  resyncHeadStartToExistingBatch
} = require("./joelOminoHeadStartImportService");
const {
  importJoelOminoExamResultsWithOptions,
  resyncEndTermToExistingBatch
} = require("./joelOminoExamImportService");

const MT_BATCH_NUMBER = "26-27-02-MT-ALL-001";
const MT_BATCH_ID = 84;
const ACADEMIC_YEAR = "2026/2027";
const TERM = "Term 2";
const EXAM_SESSION = "Mid Term";
const EXAM_TYPE = "Mid Term";
const YEAR = 2026;

function gradeLabel(gradeNum) {
  return `Grade ${gradeNum}`;
}

async function nextLearnerSerial(institutionId) {
  const rows = await query(
    `SELECT COALESCE(MAX(id), 0) + 1 AS next_serial FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  return Number(rows[0]?.next_serial || 1);
}

async function findLearnerIdForGrade(institutionId, learner) {
  const grade = learner.grade || gradeLabel(learner.grade_num);
  const name = normalizeName(learner.full_name);
  const rows = await query(
    `SELECT id, admission_number, full_name
     FROM learners
     WHERE institution_id = ? AND grade = ? AND stream = ?
       AND UPPER(REPLACE(full_name, '  ', ' ')) = ?
     LIMIT 1`,
    [institutionId, grade, learner.stream, name]
  );
  if (rows.length) return { id: rows[0].id, admission_number: rows[0].admission_number };
  const dbHit = matchParsedLearnerToDb(learner, await query(
    `SELECT id, admission_number, full_name, stream FROM learners WHERE institution_id = ? AND grade = ? AND stream = ?`,
    [institutionId, grade, learner.stream]
  ));
  if (dbHit) return { id: dbHit.id, admission_number: dbHit.admission_number };
  return null;
}

async function insertLearner(institutionId, learner, serial) {
  const gradeNum = learner.grade_num;
  const streamCode = String(learner.stream || "Orange").charAt(0).toUpperCase();
  const admissionNumber = `JOC/G${gradeNum}/${streamCode}/${String(serial).padStart(4, "0")}`;
  const { filterRowByTableColumns } = require("../utils/tableColumns");
  const { assignLearnerSystemId } = require("./learnerLsiService");
  const base = {
    institution_id: institutionId,
    full_name: learner.full_name,
    first_name: learner.first_name,
    middle_name: learner.middle_name || null,
    last_name: learner.last_name,
    admission_number: admissionNumber,
    date_of_admission: "2026-04-28",
    grade: gradeLabel(gradeNum),
    stream: learner.stream,
    birth_certificate_number: `BC/JOC/G${gradeNum}/${String(serial).padStart(5, "0")}`,
    nationality: "Kenyan",
    county: "Kisumu",
    sub_county: "Kisumu Central",
    location: "Nyalenda",
    year_joined: 2026,
    term_joined: TERM,
    status: "Active"
  };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const result = await query(
    `INSERT INTO learners (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => insertRow[c])
  );
  const learnerId = result.insertId;
  await assignLearnerSystemId(learnerId, institutionId).catch(() => null);
  return { id: learnerId, admission_number: admissionNumber };
}

async function writeMidTermLearnerMarks(institutionId, batchId, learnerId, learner, subjectMarks, actorUserId, summary) {
  const normalized = normalizeSparseSubjectMarks(subjectMarks || {});
  const filled = fillAbsentSubjects(normalized, learner.grade, "X");
  for (const [subject, rawMark] of Object.entries(filled)) {
    const code = isSpecialMarkCode(rawMark) ? String(rawMark).toUpperCase() : null;
    const marks = code ? null : Number(rawMark);
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO exam_marks_records
        (institution_id, batch_id, learner_id, learning_area, marks, special_code, entered_by, status)
       VALUES (?,?,?,?,?,?,?, 'verified')
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code), status='verified', updated_at=NOW()`,
      [institutionId, batchId, learnerId, subject, marks, code, actorUserId]
    );
    summary.exam_rows_written += 1;
  }
}

async function upsertRegistration(institutionId, batchId, learnerId, learner, admissionNumber, actorUserId) {
  await query(
    `INSERT INTO exam_candidate_registrations
      (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, registration_status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'registered', ?)
     ON DUPLICATE KEY UPDATE learner_name=VALUES(learner_name), stream=VALUES(stream), updated_at=NOW()`,
    [institutionId, batchId, learnerId, learner.full_name, admissionNumber, learner.grade, learner.stream, actorUserId]
  ).catch(() => null);
  await query(
    `INSERT INTO exam_nominal_roll
      (institution_id, batch_id, learner_id, learner_name, grade, stream, included, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)
     ON DUPLICATE KEY UPDATE included=1, updated_at=NOW()`,
    [institutionId, batchId, learnerId, learner.full_name, learner.grade, learner.stream, actorUserId]
  ).catch(() => null);
}

async function resyncMidTermToExistingBatch(parsedData, options = {}) {
  const institutionId = Number(options.institution_id || 0) || (await resolveInstitutionId());
  const actorUserId = Number(options.actor_user_id || 1);
  const batchRows = await query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id = ?
       AND (batch_number = ? OR batch_number LIKE ? OR id = ?)
     ORDER BY id DESC LIMIT 1`,
    [institutionId, MT_BATCH_NUMBER, "%MT-ALL%", MT_BATCH_ID]
  );
  if (!batchRows.length) throw new Error(`Batch ${MT_BATCH_NUMBER} not found.`);
  const batchId = batchRows[0].id;

  await query(
    `DELETE FROM academic_marks WHERE institution_id = ? AND exam_type = ? AND term = ?`,
    [institutionId, EXAM_TYPE, TERM]
  );
  await query(`DELETE FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`, [institutionId, batchId]);

  const summary = {
    institution_id: institutionId,
    batch_id: batchId,
    batch_number: MT_BATCH_NUMBER,
    exam_rows_written: 0,
    learners_written: 0,
    learners_created: 0,
    by_grade: {},
    by_grade_stream: {}
  };

  let serial = await nextLearnerSerial(institutionId);
  const seen = new Set();

  for (const [gradeKey, payload] of Object.entries(parsedData.grades || {})) {
    const gradeNum = Number(gradeKey);
    const learners = payload.learners || [];
    const gradeSummary = { paper_count: learners.length, learners_written: 0, learners_created: 0, streams: {} };
    const dbLearners = await query(
      `SELECT id, full_name, stream, admission_number FROM learners
       WHERE institution_id = ? AND grade = ?
         AND (status IS NULL OR status = '' OR LOWER(status) IN ('active','in session','in_session'))`,
      [institutionId, gradeLabel(gradeNum)]
    );

    for (const parsed of learners) {
      if (!parsed.full_name || !Object.keys(parsed.subject_marks || {}).length) continue;
      const key = `${gradeNum}::${parsed.stream}::${normalizeName(parsed.full_name)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      let row = await findLearnerIdForGrade(institutionId, { ...parsed, grade_num: gradeNum, grade: gradeLabel(gradeNum) });
      if (!row) {
        row = await insertLearner(institutionId, { ...parsed, grade_num: gradeNum }, serial);
        serial += 1;
        gradeSummary.learners_created += 1;
        summary.learners_created += 1;
        dbLearners.push({ id: row.id, full_name: parsed.full_name, stream: parsed.stream, admission_number: row.admission_number });
      }

      // eslint-disable-next-line no-await-in-loop
      await upsertRegistration(
        institutionId,
        batchId,
        row.id,
        { ...parsed, grade: gradeLabel(gradeNum) },
        row.admission_number,
        actorUserId
      );
      // eslint-disable-next-line no-await-in-loop
      await writeMidTermLearnerMarks(
        institutionId,
        batchId,
        row.id,
        { ...parsed, grade: gradeLabel(gradeNum) },
        parsed.subject_marks,
        actorUserId,
        summary
      );
      gradeSummary.learners_written += 1;
      summary.learners_written += 1;
      const sk = `${parsed.stream}`;
      gradeSummary.streams[sk] = (gradeSummary.streams[sk] || 0) + 1;
      summary.by_grade_stream[`${gradeNum}:${parsed.stream}`] = (summary.by_grade_stream[`${gradeNum}:${parsed.stream}`] || 0) + 1;
    }
    summary.by_grade[gradeNum] = gradeSummary;
  }

  const { processModeration, generateMeritList } = require("./examWorkflowPipelineService");
  await processModeration(query, institutionId, batchId, {}, actorUserId).catch(() => null);
  await generateMeritList(query, institutionId, batchId, actorUserId).catch(() => null);
  return summary;
}

module.exports = {
  MT_BATCH_NUMBER,
  resyncMidTermToExistingBatch,
  resyncHeadStartToExistingBatch,
  resyncEndTermToExistingBatch,
  importJoelOminoHeadStartGrade9,
  importJoelOminoExamResultsWithOptions
};
