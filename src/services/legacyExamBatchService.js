"use strict";

const { query } = require("../config/db");

const LEGACY_GRADE_LADDER = [
  { label: "Play Group", code: "PG" },
  { label: "PP1", code: "PP1" },
  { label: "PP2", code: "PP2" },
  ...Array.from({ length: 9 }, (_, i) => ({ label: `Grade ${i + 1}`, code: String(i + 1) }))
];

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function yearShort(academicYear) {
  const m = String(academicYear || "").match(/(\d{2,4})\s*\/\s*(\d{2,4})/);
  if (!m) return "26-27";
  return `${m[1].slice(-2)}-${m[2].slice(-2)}`;
}

function termCode(term) {
  const t = cleanValue(term).toLowerCase();
  if (t.includes("1")) return "01";
  if (t.includes("3")) return "03";
  return "02";
}

function sessionCode(examSession) {
  const s = cleanValue(examSession).toLowerCase();
  if (/head/.test(s)) return "HS";
  if (/mid/.test(s)) return "MT";
  if (/end/.test(s)) return "ET";
  if (/cat/.test(s)) return "CT";
  if (/mock/.test(s)) return "MK";
  return "EX";
}

function batchNumberForGrade({ academic_year, term, exam_session, gradeCode }) {
  return `${yearShort(academic_year)}-${termCode(term)}-${sessionCode(exam_session)}-${gradeCode}-001`;
}

function previewLegacyBatches(options = {}) {
  const academic_year = cleanValue(options.academic_year) || "2026/2027";
  const term = cleanValue(options.term) || "Term 2";
  const exam_session = cleanValue(options.exam_session) || "Mid Term";
  const grades = Array.isArray(options.grades) && options.grades.length
    ? options.grades.map((g) => (typeof g === "string" ? { label: g, code: LEGACY_GRADE_LADDER.find((x) => x.label === g)?.code || g } : g))
    : LEGACY_GRADE_LADDER;

  return grades.map((grade) => ({
    grade: grade.label,
    grade_code: grade.code,
    batch_number: batchNumberForGrade({
      academic_year,
      term,
      exam_session,
      gradeCode: grade.code
    }),
    academic_year,
    term,
    exam_session
  }));
}

async function registerLegacyBatch(institutionId, payload = {}, actorUserId = 1) {
  const academic_year = cleanValue(payload.academic_year) || "2026/2027";
  const term = cleanValue(payload.term) || "Term 2";
  const exam_session = cleanValue(payload.exam_session) || "Mid Term";
  const grade = cleanValue(payload.grade);
  const gradeCode = cleanValue(payload.grade_code) || LEGACY_GRADE_LADDER.find((g) => g.label === grade)?.code || "";
  if (!grade || !gradeCode) {
    return { error: "Grade is required.", status: 400 };
  }

  const batch_number = cleanValue(payload.batch_number) || batchNumberForGrade({
    academic_year,
    term,
    exam_session,
    gradeCode
  });

  const existing = await query(
    `SELECT id, batch_number FROM exam_batch_numbers
     WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, batch_number]
  ).catch(() => []);

  if (existing.length) {
    return {
      skipped: true,
      id: existing[0].id,
      batch_number: existing[0].batch_number,
      grade,
      message: `Batch ${batch_number} already exists.`
    };
  }

  const batchJson = {
    academic_year,
    term,
    exam_session,
    grade,
    source: cleanValue(payload.source) || "legacy_external_exam",
    imported: true,
    legacy_registration: true,
    grade_memory: payload.grade_memory || { streams: [], learning_areas: [] },
    notes: cleanValue(payload.notes) || "Registered for external / pre-system examination upload."
  };

  const mappingResult = await query(
    `INSERT INTO exam_assessment_mappings
      (institution_id, academic_year, term, exam_session, grade, mapping_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      institutionId,
      academic_year,
      term,
      exam_session,
      grade,
      JSON.stringify({ learning_areas: [], legacy: true, grade }),
      actorUserId
    ]
  ).catch(async () => {
    return query(
      `INSERT INTO exam_assessment_mappings
        (institution_id, academic_year, term, exam_session, grade, mapping_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        institutionId,
        academic_year,
        term,
        exam_session,
        grade,
        JSON.stringify({ learning_areas: [], legacy: true, grade }),
        actorUserId
      ]
    );
  });

  const batchResult = await query(
    `INSERT INTO exam_batch_numbers
      (institution_id, mapping_id, batch_number, grade, academic_year, term, exam_session, batch_json, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    [
      institutionId,
      mappingResult.insertId,
      batch_number,
      grade,
      academic_year,
      term,
      exam_session,
      JSON.stringify(batchJson),
      actorUserId
    ]
  );

  return {
    id: batchResult.insertId,
    mapping_id: mappingResult.insertId,
    batch_number,
    grade,
    message: `Registered ${batch_number} for ${grade}.`
  };
}

async function registerLegacyBatchSet(institutionId, options = {}, actorUserId = 1) {
  const previews = previewLegacyBatches(options);
  const results = [];
  for (const row of previews) {
    // eslint-disable-next-line no-await-in-loop
    const result = await registerLegacyBatch(
      institutionId,
      {
        ...options,
        grade: row.grade,
        grade_code: row.grade_code,
        batch_number: row.batch_number,
        source: options.source || "legacy_batch_set"
      },
      actorUserId
    );
    results.push(result);
  }
  const created = results.filter((r) => r.id && !r.skipped).length;
  const skipped = results.filter((r) => r.skipped).length;
  return {
    institution_id: institutionId,
    academic_year: cleanValue(options.academic_year) || "2026/2027",
    term: cleanValue(options.term) || "Term 2",
    exam_session: cleanValue(options.exam_session) || "Mid Term",
    created,
    skipped,
    batches: results
  };
}

module.exports = {
  LEGACY_GRADE_LADDER,
  batchNumberForGrade,
  previewLegacyBatches,
  registerLegacyBatch,
  registerLegacyBatchSet
};
