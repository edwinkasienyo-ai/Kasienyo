"use strict";

const { fetchScopedMarks } = require("./scopedMarksService");
const { getCurriculumType, rankLearners, gradeLearner } = require("./curriculumEngine");
const { resolveMarkKey } = require("./learningAreaLookup");

function isNumericMark(val) {
  if (val == null || val === "" || val === "—" || val === "-") return false;
  const s = String(val).trim().toUpperCase();
  if (s === "X" || s === "Y" || s === "I") return false;
  return Number.isFinite(Number(val));
}

/** Learning-area means using pre-built lookup — once per LA list, not per learner loop² */
function computeLaMeans(learners, learningAreas, lookup) {
  const stats = {};
  for (const la of learningAreas) {
    stats[la] = { sum: 0, count: 0, mean: null };
  }
  for (const learner of learners) {
    for (const la of learningAreas) {
      const key = resolveMarkKey(lookup, la) || la;
      const val = learner.marks?.[key];
      if (!isNumericMark(val)) continue;
      stats[la].sum += Number(val);
      stats[la].count += 1;
    }
  }
  for (const la of learningAreas) {
    if (stats[la].count) stats[la].mean = Math.round((stats[la].sum / stats[la].count) * 10) / 10;
  }
  return stats;
}

function computeStreamMeans(ranked) {
  const byStream = new Map();
  for (const row of ranked) {
    const st = String(row.stream || "—");
    if (!byStream.has(st)) byStream.set(st, { sum: 0, count: 0 });
    const mean = row._gradeResult?.meanScore ?? row._gradeResult?.meanPct;
    if (mean != null && Number.isFinite(Number(mean))) {
      byStream.get(st).sum += Number(mean);
      byStream.get(st).count += 1;
    }
  }
  const out = {};
  for (const [st, agg] of byStream) {
    out[st] = agg.count ? Math.round((agg.sum / agg.count) * 10) / 10 : null;
  }
  return out;
}

async function runAutomaticGrading(query, scope = {}, options = {}) {
  const t0 = Date.now();
  const allRegistered = await fetchScopedMarks(query, { ...scope, onlyWithMarks: false });
  const { learners, learningAreas, lookup, markKeys } = await fetchScopedMarks(query, {
    ...scope,
    onlyWithMarks: true
  });
  const grade = scope.grade;
  const curriculum = getCurriculumType(grade);

  const laList =
    learningAreas.length > 0
      ? learningAreas
      : markKeys.length
        ? markKeys
        : allRegistered.learningAreas.length
          ? allRegistered.learningAreas
          : markKeys;

  const graded = rankLearners(
    grade,
    learners.map((l) => ({ ...l, markKeys, learningAreas: laList.length ? laList : markKeys })),
    options
  );

  const gradeMean =
    graded.length
      ? Math.round(
          (graded.reduce((s, r) => s + (r._gradeResult?.meanScore ?? r._gradeResult?.meanPct ?? 0), 0) / graded.length) *
            10
        ) / 10
      : null;

  const laMeans = computeLaMeans(learners, laList, lookup);
  const streamMeans = computeStreamMeans(graded);

  return {
    curriculum,
    grade,
    stream: scope.stream || "All",
    batch_id: scope.batchId,
    institution_id: scope.institutionId,
    learner_count: graded.length,
    registered_learners: allRegistered.learners.length,
    learners_with_marks: learners.length,
    grade_mean: gradeMean,
    stream_means: streamMeans,
    learning_area_means: laMeans,
    lookup_size: lookup.size,
    elapsed_ms: Date.now() - t0,
    learners: graded.map((row, idx) => {
      let markTotal = 0;
      let markParts = 0;
      for (const la of laList) {
        const key = resolveMarkKey(lookup, la) || la;
        const val = row.marks?.[key];
        if (!isNumericMark(val)) continue;
        markTotal += Number(val);
        markParts += 1;
      }
      return {
        rank: row.rank ?? idx + 1,
        learner_id: row.learner_id,
        full_name: row.full_name,
        stream: row.stream,
        grade: row.grade,
        gender: row.gender,
        mean: row._gradeResult?.meanScore ?? row._gradeResult?.meanPct ?? null,
        total: markParts ? markTotal : null,
        overall:
          curriculum === "844"
            ? row._gradeResult?.overallGrade?.grade
            : row._gradeResult?.overallBand?.code,
        points: row._gradeResult?.totalPoints ?? row._gradeResult?.overallBand?.score ?? null,
        by_la: row._gradeResult?.byLearningArea || {}
      };
    })
  };
}

module.exports = { runAutomaticGrading, computeLaMeans, gradeLearner };
