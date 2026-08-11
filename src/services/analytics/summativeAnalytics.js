"use strict";

const { query } = require("../../config/db");
const cacheService = require("../cacheService");

const CACHE_NS = "summative-analytics";
const CACHE_TTL = 120;

function round1(n) {
  return Math.round(Number(n || 0) * 10) / 10;
}

async function getClassSummativeFromModeration(dbQuery, { institutionId, grade, batchId, stream }) {
  const q = dbQuery || query;
  const rows = await q(
    `SELECT marks_json FROM exam_moderation_batches
     WHERE institution_id = ? AND batch_id = ? AND status IN ('processed','verified','final')
     ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);

  if (!rows.length) return null;
  let marksJson = rows[0].marks_json;
  if (typeof marksJson === "string") {
    try { marksJson = JSON.parse(marksJson); } catch (_) { marksJson = {}; }
  }
  const learners = Array.isArray(marksJson?.learners) ? marksJson.learners : [];
  const filtered = learners.filter((l) => {
    if (grade && String(l.grade || "") !== String(grade)) return false;
    if (stream && String(l.stream || "") !== String(stream)) return false;
    return true;
  });
  const pcts = filtered
    .map((l) => Number(l.percentage))
    .filter((p) => Number.isFinite(p));
  if (!pcts.length) return null;

  const mean = pcts.reduce((a, b) => a + b, 0) / pcts.length;
  const sorted = [...pcts].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const variance = pcts.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / pcts.length;
  const stdDev = Math.sqrt(variance);
  const passRate = (pcts.filter((p) => p >= 50).length / pcts.length) * 100;

  return {
    mean: round1(mean),
    median: round1(median),
    stdDev: round1(stdDev),
    highest: Math.max(...pcts),
    lowest: Math.min(...pcts),
    passRate: round1(passRate),
    failRate: round1(100 - passRate),
    learnerCount: pcts.length,
    source: "moderation"
  };
}

async function getClassSummativeFromMarks(dbQuery, { institutionId, batchId, grade, stream }) {
  const q = dbQuery || query;
  const instClause = institutionId ? " AND emr.institution_id = ?" : "";
  const params = [batchId];
  if (institutionId) params.push(institutionId);

  const rows = await q(
    `SELECT emr.learner_id,
            SUM(emr.marks) AS total_marks,
            COUNT(*) AS la_count,
            l.grade, l.stream
     FROM exam_marks_records emr
     LEFT JOIN learners l ON l.id = emr.learner_id
     WHERE emr.batch_id = ? ${instClause}
     GROUP BY emr.learner_id, l.grade, l.stream`,
    params
  ).catch(() => []);

  const filtered = rows.filter((r) => {
    if (grade && String(r.grade || "") !== String(grade)) return false;
    if (stream && String(r.stream || "") !== String(stream)) return false;
    return true;
  });

  const pcts = filtered
    .map((r) => {
      const total = Number(r.total_marks || 0);
      const count = Math.max(Number(r.la_count || 1), 1);
      return (total / (count * 100)) * 100;
    })
    .filter((p) => Number.isFinite(p));

  if (!pcts.length) return null;

  const mean = pcts.reduce((a, b) => a + b, 0) / pcts.length;
  const sorted = [...pcts].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const variance = pcts.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / pcts.length;
  const passRate = (pcts.filter((p) => p >= 50).length / pcts.length) * 100;

  return {
    mean: round1(mean),
    median: round1(median),
    stdDev: round1(Math.sqrt(variance)),
    highest: Math.max(...pcts),
    lowest: Math.min(...pcts),
    passRate: round1(passRate),
    failRate: round1(100 - passRate),
    learnerCount: pcts.length,
    source: "exam_marks_records"
  };
}

async function getClassSummativeReport(dbQuery, opts = {}) {
  const institutionId = Number(opts.institutionId || opts.institution_id || 0);
  const batchId = Number(opts.batchId || opts.batch_id || 0);
  const grade = opts.grade || opts.gradeId || null;
  const stream = opts.stream || opts.streamId || null;
  if (!institutionId || !batchId) return null;

  const cacheKey = { institutionId, batchId, grade, stream, v: "v1" };
  const { value } = await cacheService.getOrSet(CACHE_NS, cacheKey, CACHE_TTL, async () => {
    const fromMod = await getClassSummativeFromModeration(dbQuery, { institutionId, batchId, grade, stream });
    if (fromMod) return fromMod;
    return getClassSummativeFromMarks(dbQuery, { institutionId, batchId, grade, stream });
  });
  return value;
}

async function invalidateSummativeCache(institutionId, batchId) {
  await cacheService.delPrefix(CACHE_NS);
}

async function getSchoolSummativeOverview(dbQuery, { institutionId, batchId }) {
  const classReport = await getClassSummativeReport(dbQuery, { institutionId, batchId });
  const marksCount = await (dbQuery || query)(
    `SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id = ? AND batch_id = ?`,
    [institutionId, batchId]
  ).catch(() => [{ c: 0 }]);

  return {
    class: classReport,
    marks_records: Number(marksCount[0]?.c || 0),
    merit_available: Boolean(classReport)
  };
}

function avgOf(arr) {
  const nums = (arr || []).map(Number).filter((n) => Number.isFinite(n));
  return nums.length ? round1(nums.reduce((a, b) => a + b, 0) / nums.length) : null;
}

function previousTermLabel(term = "") {
  const t = String(term || "").trim().toLowerCase();
  if (t.includes("three") || t.includes("3")) return "Term Two";
  if (t.includes("two") || t.includes("2")) return "Term One";
  return "Term Two";
}

async function resolveBatchMeta(dbQuery, institutionId, batchId) {
  const q = dbQuery || query;
  const rows = await q(
    `SELECT id, grade, term, academic_year, batch_number FROM exam_batch_numbers
     WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  return rows[0] || null;
}

async function findPreviousTermBatch(dbQuery, institutionId, currentBatch) {
  if (!currentBatch) return null;
  const prevTerm = previousTermLabel(currentBatch.term);
  const q = dbQuery || query;
  const rows = await q(
    `SELECT id, grade, term, academic_year, batch_number FROM exam_batch_numbers
     WHERE institution_id = ? AND grade = ? AND term = ? AND academic_year = ? AND id <> ?
     ORDER BY id DESC LIMIT 1`,
    [institutionId, currentBatch.grade, prevTerm, currentBatch.academic_year, currentBatch.id]
  ).catch(() => []);
  return rows[0] || null;
}

async function getLearnerPercentagesFromModeration(dbQuery, institutionId, batchId, learnerId) {
  const q = dbQuery || query;
  const rows = await q(
    `SELECT marks_json FROM exam_moderation_batches
     WHERE institution_id = ? AND batch_id = ? AND status IN ('processed','verified','final')
     ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  if (!rows.length) return [];
  let marksJson = rows[0].marks_json;
  if (typeof marksJson === "string") {
    try { marksJson = JSON.parse(marksJson); } catch (_) { marksJson = {}; }
  }
  const learners = Array.isArray(marksJson?.learners) ? marksJson.learners : [];
  const learner = learners.find((l) => Number(l.learner_id) === Number(learnerId));
  if (learner && Number.isFinite(Number(learner.percentage))) return [Number(learner.percentage)];
  return [];
}

async function getTermComparison(dbQuery, opts = {}) {
  const institutionId = Number(opts.institutionId || opts.institution_id || 0);
  const learnerId = Number(opts.learnerId || opts.learner_id || 0);
  const batchId = Number(opts.batchId || opts.batch_id || 0);
  const currentTerm = String(opts.currentTerm || opts.term || "Term Two");
  const previousTerm = String(opts.previousTerm || previousTermLabel(currentTerm));
  const academicYear = String(opts.academicYear || opts.academic_year || new Date().getFullYear());

  if (!institutionId) return { curMean: null, prevMean: null, change: null, trend: "insufficient-data" };

  const cacheKey = { institutionId, learnerId, batchId, currentTerm, previousTerm, academicYear, v: "term-v1" };
  const { value } = await cacheService.getOrSet(`${CACHE_NS}-term`, cacheKey, CACHE_TTL, async () => {
    let curMean = null;
    let prevMean = null;

    if (batchId) {
      const currentBatch = await resolveBatchMeta(dbQuery, institutionId, batchId);
      const prevBatch = await findPreviousTermBatch(dbQuery, institutionId, currentBatch);

      if (learnerId) {
        const [curP, prevP] = await Promise.all([
          getLearnerPercentagesFromModeration(dbQuery, institutionId, batchId, learnerId),
          prevBatch
            ? getLearnerPercentagesFromModeration(dbQuery, institutionId, prevBatch.id, learnerId)
            : Promise.resolve([])
        ]);
        curMean = avgOf(curP);
        prevMean = avgOf(prevP);
      } else {
        const [curReport, prevReport] = await Promise.all([
          getClassSummativeReport(dbQuery, { institutionId, batchId }),
          prevBatch
            ? getClassSummativeReport(dbQuery, { institutionId, batchId: prevBatch.id })
            : Promise.resolve(null)
        ]);
        curMean = curReport?.mean ?? null;
        prevMean = prevReport?.mean ?? null;
      }
    } else if (learnerId) {
      const q = dbQuery || query;
      const [curRows, prevRows] = await Promise.all([
        q(
          `SELECT am.percentage FROM academic_marks am
           INNER JOIN exam_batch_numbers b ON b.institution_id = am.institution_id
           WHERE am.institution_id = ? AND am.learner_id = ? AND b.term = ? AND b.academic_year = ?
           LIMIT 200`,
          [institutionId, learnerId, currentTerm, academicYear]
        ).catch(() => []),
        q(
          `SELECT am.percentage FROM academic_marks am
           INNER JOIN exam_batch_numbers b ON b.institution_id = am.institution_id
           WHERE am.institution_id = ? AND am.learner_id = ? AND b.term = ? AND b.academic_year = ?
           LIMIT 200`,
          [institutionId, learnerId, previousTerm, academicYear]
        ).catch(() => [])
      ]);
      curMean = avgOf((curRows || []).map((r) => r.percentage));
      prevMean = avgOf((prevRows || []).map((r) => r.percentage));
    }

    if (curMean === null || prevMean === null) {
      return {
        curMean,
        prevMean,
        change: null,
        trend: "insufficient-data",
        currentTerm,
        previousTerm
      };
    }
    const change = round1(curMean - prevMean);
    const trend = change > 1 ? "improving" : change < -1 ? "declining" : "stable";
    return { curMean, prevMean, change, trend, currentTerm, previousTerm };
  });
  return value;
}

module.exports = {
  getClassSummativeReport,
  getSchoolSummativeOverview,
  getTermComparison,
  invalidateSummativeCache,
  round1,
  avgOf,
  previousTermLabel
};
