"use strict";

const { query } = require("../../config/db");
const {
  buildGradeColumnWhereGradeOnly,
  buildGradeJoinWhere,
  gradesEquivalent,
  standardizeGradeLabel
} = require("../../utils/gradeLabels");
const { buildLearningAreaLookup } = require("./learningAreaLookup");

function aaCatalogSvc() {
  return require("./assessmentAcademicCatalogService");
}

async function mergeCatalogLearningAreas(dbQuery, institutionId, batchId, grade, markKeysSet) {
  const q = dbQuery || query;
  const gradeLabel = String(grade || "").trim();
  if (gradeLabel && !/^all$/i.test(gradeLabel)) {
    const catalog = await aaCatalogSvc().getLearningAreasForGrade(q, institutionId, gradeLabel).catch(() => ({
      learning_areas: []
    }));
    for (const la of catalog.learning_areas || []) {
      if (la) markKeysSet.add(String(la).trim());
    }
  }
  const [batchRow] = await q(
    `SELECT batch_json FROM exam_batch_numbers WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const bj = batchRow?.batch_json || {};
  const fromBatch = [
    ...(Array.isArray(bj.learning_areas) ? bj.learning_areas : []),
    ...(Array.isArray(bj.selected_learning_areas) ? bj.selected_learning_areas : [])
  ];
  for (const la of fromBatch) {
    const label = typeof la === "string" ? la : la?.learning_area || la?.name || la?.label || "";
    if (label) markKeysSet.add(String(label).trim());
  }
}

async function applyBatchScopeLearningAreas(dbQuery, batchId, grade, markKeysSet, marksByLearner) {
  const q = dbQuery || query;
  const batchScopeSvc = require("./examBatchScopeService");
  const gradeLabel = String(grade || "").trim();
  const scopeLas = await batchScopeSvc.listBatchScopeLearningAreas(q, batchId, gradeLabel).catch(() => []);
  if (!scopeLas.length) return false;

  const allowed = new Set(scopeLas.map((la) => String(la).trim().toLowerCase()));
  markKeysSet.clear();
  for (const la of scopeLas) markKeysSet.add(String(la).trim());

  for (const [lid, marksObj] of marksByLearner.entries()) {
    const filtered = {};
    for (const [la, val] of Object.entries(marksObj || {})) {
      if (allowed.has(String(la).trim().toLowerCase())) filtered[la] = val;
    }
    marksByLearner.set(lid, filtered);
  }
  return true;
}

function isFilledMark(row) {
  const marks = row?.marks;
  const code = row?.special_code;
  if (code != null && String(code).trim() !== "") return true;
  if (marks == null) return false;
  const s = String(marks).trim();
  return s !== "" && s !== "0" && s !== "0.00";
}

function learnerHasFilledMarks(marksObj = {}) {
  return Object.values(marksObj).some((val) => {
    if (val == null || val === "" || val === "—" || val === "-") return false;
    const s = String(val).trim().toUpperCase();
    if (s === "X" || s === "Y" || s === "I") return true;
    return Number.isFinite(Number(val)) && Number(val) !== 0;
  });
}

async function getExcludedLearnerIdSet(dbQuery, institutionId, batchId) {
  const rows = await dbQuery(
    `SELECT batch_json FROM exam_batch_numbers WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const excluded = rows[0]?.batch_json?.excluded_learner_ids || [];
  return new Set((Array.isArray(excluded) ? excluded : []).map(Number).filter((id) => id > 0));
}

/**
 * Scoped marks fetch — batch nominal roll (exam_candidate_registrations) + exam_marks_records,
 * aligned with legacy exam workflow moderation / nominal roll behaviour.
 */
async function fetchScopedMarks(dbQuery, { institutionId, batchId, grade, stream = "", onlyWithMarks = false }) {
  const q = dbQuery || query;
  const instId = Number(institutionId);
  const bId = Number(batchId);
  if (!instId || !bId) {
    return { learners: [], learningAreas: [], lookup: new Map(), markKeys: [] };
  }

  const params = [instId, bId];
  let regSql = `
    SELECT c.learner_id,
           COALESCE(NULLIF(TRIM(c.learner_name), ''), l.full_name) AS full_name,
           COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
           COALESCE(NULLIF(TRIM(c.stream), ''), l.stream) AS stream,
           l.gender
    FROM exam_candidate_registrations c
    INNER JOIN learners l ON l.id = c.learner_id AND l.institution_id = c.institution_id
    WHERE c.institution_id = ? AND c.batch_id = ?
      AND LOWER(TRIM(COALESCE(c.status, ''))) IN ('registered', 'active', 'confirmed')`;

  const gradeLabel = String(grade || "").trim();
  const skipGradeFilter = !gradeLabel || /^all$/i.test(gradeLabel);
  if (!skipGradeFilter) {
    const gradeWhere = buildGradeColumnWhereGradeOnly("c", gradeLabel);
    regSql += gradeWhere.sql;
    params.push(...gradeWhere.params);
  }
  const streamLabel = String(stream || "").trim();
  if (streamLabel && !/^all$/i.test(streamLabel)) {
    regSql += ` AND LOWER(TRIM(COALESCE(c.stream, l.stream, ''))) = LOWER(?)`;
    params.push(streamLabel);
  }
  regSql += ` ORDER BY full_name LIMIT 5000`;

  let registrations = await q(regSql, params).catch(() => []);

  const marksRollRows = await q(
    `SELECT DISTINCT m.learner_id,
            l.full_name,
            COALESCE(NULLIF(TRIM(c.grade), ''), NULLIF(TRIM(l.grade), ''), l.form_name) AS grade,
            COALESCE(NULLIF(TRIM(c.stream), ''), l.stream) AS stream,
            l.gender
     FROM exam_marks_records m
     INNER JOIN learners l ON l.id = m.learner_id AND l.institution_id = m.institution_id
     LEFT JOIN exam_candidate_registrations c
       ON c.institution_id = m.institution_id AND c.batch_id = m.batch_id AND c.learner_id = m.learner_id
     WHERE m.institution_id = ? AND m.batch_id = ?
       AND (m.marks IS NOT NULL OR (m.special_code IS NOT NULL AND TRIM(m.special_code) != ''))`,
    [instId, bId]
  ).catch(() => []);

  let marksRoll = marksRollRows;
  if (!skipGradeFilter) {
    marksRoll = marksRoll.filter((row) =>
      gradesEquivalent(standardizeGradeLabel(row.grade) || row.grade, gradeLabel)
    );
  }
  if (streamLabel && !/^all$/i.test(streamLabel)) {
    marksRoll = marksRoll.filter((row) =>
      String(row.stream || "").trim().toLowerCase() === streamLabel.toLowerCase()
    );
  }

  const regCount = registrations.length;
  const marksCount = marksRoll.length;
  if (marksCount > 0 && (regCount === 0 || marksCount > regCount * 1.05)) {
    registrations = marksRoll;
  } else if (!registrations.length && marksRoll.length) {
    registrations = marksRoll;
  }

  if (!registrations.length) {
    return { learners: [], learningAreas: [], lookup: new Map(), markKeys: [] };
  }

  const excluded = await getExcludedLearnerIdSet(q, instId, bId);
  if (excluded.size) {
    registrations = registrations.filter((row) => !excluded.has(Number(row.learner_id)));
  }

  const learnerIds = [...new Set(registrations.map((r) => Number(r.learner_id)).filter(Boolean))];
  const markRows = await q(
    `SELECT learner_id, learning_area, marks, special_code
     FROM exam_marks_records
     WHERE institution_id = ? AND batch_id = ? AND learner_id IN (${learnerIds.map(() => "?").join(",")})`,
    [instId, bId, ...learnerIds]
  ).catch(() => []);

  const markKeysSet = new Set();
  const marksByLearner = new Map();
  for (const row of markRows) {
    if (!isFilledMark(row)) continue;
    const lid = Number(row.learner_id);
    const la = String(row.learning_area || "").trim();
    if (!la) continue;
    markKeysSet.add(la);
    if (!marksByLearner.has(lid)) marksByLearner.set(lid, {});
    marksByLearner.get(lid)[la] = row.special_code || row.marks;
  }

  if (!skipGradeFilter && gradeLabel) {
    const scoped = await applyBatchScopeLearningAreas(q, bId, gradeLabel, markKeysSet, marksByLearner);
    if (!scoped) await mergeCatalogLearningAreas(q, instId, bId, gradeLabel, markKeysSet);
  } else if (markKeysSet.size === 0 && registrations.length) {
    const sampleGrade = String(registrations[0]?.grade || "").trim();
    if (sampleGrade) {
      const scoped = await applyBatchScopeLearningAreas(q, bId, sampleGrade, markKeysSet, marksByLearner);
      if (!scoped) await mergeCatalogLearningAreas(q, instId, bId, sampleGrade, markKeysSet);
    }
  }

  const markKeys = [...markKeysSet];
  const lookup = buildLearningAreaLookup(markKeys);
  const learningAreas = [...markKeys];

  let enriched = registrations.map((learner) => {
    const lid = Number(learner.learner_id);
    return {
      learner_id: lid,
      full_name: learner.full_name,
      stream: learner.stream,
      grade: learner.grade,
      gender: learner.gender,
      marks: marksByLearner.get(lid) || {},
      markKeys,
      learningAreas
    };
  });

  if (onlyWithMarks) {
    enriched = enriched.filter((learner) => learnerHasFilledMarks(learner.marks));
  }

  return { learners: enriched, learningAreas, lookup, markKeys };
}

module.exports = { fetchScopedMarks };
