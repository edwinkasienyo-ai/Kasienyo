"use strict";

const { query } = require("../../config/db");
const scopeCatalog = require("./scopeCatalogService");
const { runAutomaticGrading } = require("./automaticGradingService");
const { listTeachers, filterTeachersByLaGrade } = require("../joelOminoTeachersRegistry");
const { buildLearningAreaLookup } = require("./learningAreaLookup");

function parseScope(scope = {}) {
  return {
    institutionId: Number(scope.institutionId || scope.institution_id || 0),
    batchId: Number(scope.batchId || scope.batch_id || 0),
    grade: String(scope.grade || "").trim(),
    stream: String(scope.stream || "").trim()
  };
}

function laMatchKey(name) {
  return String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

function matchTeachersForLa(teachers, laName, grade) {
  const key = laMatchKey(laName);
  return (teachers || []).filter((t) => {
    const sub = laMatchKey(t.subject);
    const subjectOk = sub === key || sub.includes(key) || key.includes(sub);
    if (!subjectOk) return false;
    return filterTeachersByLaGrade([t], { subject: t.subject, grade }).length > 0;
  });
}

async function getTeacherPerformanceAnalytics(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const [grading, teachers, summary] = await Promise.all([
    runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream }),
    listTeachers(institutionId),
    scopeCatalog.getPerformanceSummary(dbQuery || query, { institutionId, batchId, grade, stream })
  ]);
  const gradeMean = Number(grading.grade_mean ?? summary.mean_mark ?? 0) || null;
  const laMeans = grading.learning_area_means || {};
  const rows = [];
  const teacherMap = new Map();

  for (const [la, stats] of Object.entries(laMeans)) {
    const mean = stats?.mean != null ? Number(stats.mean) : null;
    const matched = matchTeachersForLa(teachers, la, grade);
    const delta = mean != null && gradeMean != null ? Math.round((mean - gradeMean) * 10) / 10 : null;
    if (matched.length) {
      matched.forEach((t) => {
        const key = `${t.teacher_code}|${t.teacher_name}`;
        if (!teacherMap.has(key)) {
          teacherMap.set(key, {
            teacher_code: t.teacher_code,
            teacher_name: t.teacher_name,
            learning_areas: [],
            la_count: 0,
            mean_sum: 0,
            mean_count: 0
          });
        }
        const rec = teacherMap.get(key);
        rec.learning_areas.push({
          learning_area: la,
          mean,
          entries: stats?.count ?? 0,
          grade_mean: gradeMean,
          delta
        });
        if (mean != null) {
          rec.mean_sum += mean;
          rec.mean_count += 1;
        }
        rec.la_count = rec.learning_areas.length;
      });
    } else {
      rows.push({
        teacher_code: "—",
        teacher_name: "Unassigned",
        learning_area: la,
        mean,
        entries: stats?.count ?? 0,
        grade_mean: gradeMean,
        delta
      });
    }
  }

  const teachersOut = [...teacherMap.values()]
    .map((t) => ({
      ...t,
      overall_mean: t.mean_count ? Math.round((t.mean_sum / t.mean_count) * 10) / 10 : null
    }))
    .sort((a, b) => (b.overall_mean || 0) - (a.overall_mean || 0));

  const flatRows = [
    ...teachersOut.flatMap((t) =>
      t.learning_areas.map((la) => ({
        teacher_code: t.teacher_code,
        teacher_name: t.teacher_name,
        learning_area: la.learning_area,
        mean: la.mean,
        entries: la.entries,
        grade_mean: la.grade_mean,
        delta: la.delta
      }))
    ),
    ...rows
  ].sort((a, b) => (b.mean || 0) - (a.mean || 0));

  return {
    grade_mean: gradeMean,
    learner_count: grading.learner_count ?? summary.learners_with_marks ?? 0,
    teacher_count: teachersOut.length,
    teachers: teachersOut,
    rows: flatRows,
    elapsed_ms: Date.now() - t0
  };
}

async function getLearningAreaAnalytics(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const summary = await scopeCatalog.getPerformanceSummary(dbQuery || query, {
    institutionId,
    batchId,
    grade,
    stream
  });
  return {
    grade_mean: summary.mean_mark,
    learner_count: summary.learners_with_marks,
    completion_pct: summary.marks_completion_pct,
    learning_areas: summary.mean_per_learning_area || [],
    by_level: summary.mean_per_learning_area_by_level || [],
    top_3_overall: summary.top_3_overall || [],
    elapsed_ms: Date.now() - t0
  };
}

async function getCompetencyAnalytics(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const [grading, summary] = await Promise.all([
    runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream }),
    scopeCatalog.getPerformanceSummary(dbQuery || query, { institutionId, batchId, grade, stream })
  ]);
  const counts = {};
  (grading.learners || []).forEach((r) => {
    const band = r.overall || r._gradeResult?.overallGrade || "—";
    counts[band] = (counts[band] || 0) + 1;
  });
  const bands = Object.entries(counts)
    .map(([band, count]) => ({
      band,
      count,
      share_pct: grading.learner_count ? Math.round((count / grading.learner_count) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.count - a.count);
  return {
    learner_count: grading.learner_count ?? 0,
    completion_pct: summary.marks_completion_pct,
    curriculum: grading.curriculum || summary.batch_meta?.exam_session || "CBC",
    bands,
    elapsed_ms: Date.now() - t0
  };
}

async function getTrendAnalytics(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, grade, stream } = parseScope(scope);
  const gradeLabel = String(grade || "").trim();
  const batches = await scopeCatalog.listBatches(dbQuery || query, institutionId, {});
  const limit = Math.min(12, batches.length);
  const points = [];
  for (const batch of batches.slice(0, limit)) {
    try {
      const summary = await scopeCatalog.getPerformanceSummary(dbQuery || query, {
        institutionId,
        batchId: batch.id,
        grade: gradeLabel,
        stream
      });
      points.push({
        batch_id: batch.id,
        batch_number: batch.batch_number,
        academic_year: batch.academic_year,
        term: batch.term,
        exam_session: batch.exam_session,
        status: batch.status,
        mean_mark: summary.mean_mark,
        completion_pct: summary.marks_completion_pct,
        learners_with_marks: summary.learners_with_marks,
        registered_learners: summary.registered_learners
      });
    } catch (_) {
      /* skip batch */
    }
  }
  return {
    grade: gradeLabel,
    batch_count: batches.length,
    compared: points.length,
    points,
    elapsed_ms: Date.now() - t0
  };
}

async function getAssessmentIntelligenceSummary(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const [summary, grading, competency] = await Promise.all([
    scopeCatalog.getPerformanceSummary(dbQuery || query, { institutionId, batchId, grade, stream }),
    runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream }).catch(() => ({})),
    getCompetencyAnalytics(dbQuery, { institutionId, batchId, grade, stream })
  ]);
  const alerts = [];
  if (summary.marks_completion_pct != null && summary.marks_completion_pct < 95) {
    alerts.push({
      level: "warning",
      message: `Marks completion at ${summary.marks_completion_pct}% — ${summary.learners_with_incomplete_marks || 0} learners incomplete.`
    });
  }
  if (summary.mean_mark != null && summary.mean_mark < 40) {
    alerts.push({ level: "critical", message: `Grade mean ${summary.mean_mark}% below institution target (40%).` });
  }
  const beBand = competency.bands.find((b) => /^BE/i.test(String(b.band)));
  if (beBand && beBand.share_pct > 20) {
    alerts.push({ level: "warning", message: `${beBand.share_pct}% of learners in BE band.` });
  }
  const topLa = (summary.mean_per_learning_area || []).slice().sort((a, b) => (b.mean || 0) - (a.mean || 0))[0];
  const weakLa = (summary.mean_per_learning_area || []).slice().sort((a, b) => (a.mean || 0) - (b.mean || 0))[0];
  return {
    summary: {
      mean_mark: summary.mean_mark,
      completion_pct: summary.marks_completion_pct,
      registered: summary.registered_learners,
      with_marks: summary.learners_with_marks
    },
    top_learning_area: topLa || null,
    weakest_learning_area: weakLa || null,
    top_3_overall: summary.top_3_overall || [],
    competency,
    learner_count: grading.learner_count ?? summary.learners_with_marks ?? 0,
    alerts,
    elapsed_ms: Date.now() - t0
  };
}

module.exports = {
  getTeacherPerformanceAnalytics,
  getLearningAreaAnalytics,
  getCompetencyAnalytics,
  getTrendAnalytics,
  getAssessmentIntelligenceSummary
};
