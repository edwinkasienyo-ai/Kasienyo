"use strict";

const { getCurriculumType } = require("./curriculumEngine");

function normalizeInstCode(code) {
  return String(code || "INST")
    .trim()
    .replace(/\s+/g, "")
    .slice(0, 32);
}

function formatAcademicYear(startYear, endYear, academicYearStr) {
  if (academicYearStr) {
    const m = String(academicYearStr).match(/(\d{2,4})\s*[\/\-]\s*(\d{2,4})/);
    if (m) return `${m[1].slice(-2)}-${m[2].slice(-2)}`;
  }
  const s = Number(startYear);
  const e = Number(endYear);
  if (Number.isFinite(s) && Number.isFinite(e)) {
    return `${String(s).slice(-2)}-${String(e).slice(-2)}`;
  }
  const now = new Date().getFullYear();
  return `${String(now).slice(-2)}-${String(now + 1).slice(-2)}`;
}

function formatTermCode(term) {
  const t = String(term || "T1").trim().toUpperCase();
  if (/^T\d/.test(t)) return t.replace(/^TERM\s*/i, "T");
  if (/1/.test(t)) return "T1";
  if (/3/.test(t)) return "T3";
  return "T2";
}

function formatAssessmentType(type) {
  const s = String(type || "ET").trim().toUpperCase();
  if (/^ET|END/.test(s)) return "ET";
  if (/^MT|MID/.test(s)) return "MT";
  if (/^CAT/.test(s)) return "CAT";
  return s.slice(0, 4) || "ET";
}

function padSeq(n, width = 3) {
  return String(Math.max(0, Number(n) || 0)).padStart(width, "0");
}

function buildBatchPrefix(params = {}) {
  const inst = normalizeInstCode(params.institutionCode);
  const grade = params.grade || "";
  const curriculum = params.curriculum || getCurriculumType(grade);
  const year = formatAcademicYear(params.academicYearStart, params.academicYearEnd, params.academicYear);
  const term = formatTermCode(params.term);
  const type = formatAssessmentType(params.assessmentType);
  return `${inst}-${curriculum}-${year}-${term}-${type}`;
}

function proposeBatchNumber(params = {}) {
  const prefix = buildBatchPrefix(params);
  const seq = padSeq(params.sequence || 1);
  return `${prefix}-${seq}`;
}

/**
 * Next collision-free sequence for institution + prefix pattern.
 */
async function nextBatchSequence(query, institutionId, prefix) {
  const instId = Number(institutionId);
  const like = `${String(prefix).replace(/[%_]/g, "")}-%`;
  const rows = await query(
    `SELECT batch_number FROM exam_batch_numbers
     WHERE institution_id = ? AND batch_number LIKE ? AND status = 'active'
     ORDER BY id DESC LIMIT 1`,
    [instId, like]
  ).catch(() => []);
  if (!rows[0]?.batch_number) return 1;
  const tail = String(rows[0].batch_number).split("-").pop();
  const n = parseInt(tail, 10);
  return Number.isFinite(n) ? n + 1 : 1;
}

async function fetchInstitutionCode(query, institutionId) {
  const rows = await query(
    `SELECT institution_code, code, registration_number FROM institutions WHERE id = ? LIMIT 1`,
    [Number(institutionId)]
  ).catch(() => []);
  const row = rows[0] || {};
  return normalizeInstCode(row.institution_code || row.code || row.registration_number || `INST${institutionId}`);
}

async function generateBatchNumber(query, params = {}) {
  const institutionId = Number(params.institutionId);
  const institutionCode = params.institutionCode || (await fetchInstitutionCode(query, institutionId));
  const prefix = buildBatchPrefix({ ...params, institutionCode });
  const seq = params.sequence || (await nextBatchSequence(query, institutionId, prefix));
  return {
    batch_number: proposeBatchNumber({ ...params, institutionCode, sequence: seq }),
    prefix,
    sequence: seq,
    curriculum: params.curriculum || getCurriculumType(params.grade)
  };
}

module.exports = {
  proposeBatchNumber,
  buildBatchPrefix,
  generateBatchNumber,
  nextBatchSequence,
  normalizeInstCode,
  formatAcademicYear
};
