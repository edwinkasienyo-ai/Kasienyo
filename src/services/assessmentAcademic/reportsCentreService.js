"use strict";

const { query } = require("../../config/db");
const scopeCatalog = require("./scopeCatalogService");
const { runAutomaticGrading } = require("./automaticGradingService");
const { fetchScopedMarks } = require("./scopedMarksService");

function parseScope(scope = {}) {
  return {
    institutionId: Number(scope.institutionId || scope.institution_id || 0),
    batchId: Number(scope.batchId || scope.batch_id || 0),
    grade: String(scope.grade || "").trim(),
    stream: String(scope.stream || "").trim(),
    learnerId: Number(scope.learnerId || scope.learner_id || 0)
  };
}

async function getProgressReport(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, learnerId } = parseScope(scope);
  if (!learnerId) return { error: "learner_id required", status: 400 };

  const [learnerRows, markRows] = await Promise.all([
    (dbQuery || query)(
      `SELECT id, full_name, admission_number, grade, stream, gender FROM learners
       WHERE institution_id=? AND id=? LIMIT 1`,
      [institutionId, learnerId]
    ),
    (dbQuery || query)(
      `SELECT m.batch_id, m.learning_area, m.marks, m.percentage, m.cbc_grade_band,
              b.batch_number, b.academic_year, b.term, b.exam_session
       FROM exam_marks_records m
       INNER JOIN exam_batch_numbers b ON b.id=m.batch_id AND b.institution_id=m.institution_id
       WHERE m.institution_id=? AND m.learner_id=?
       ORDER BY b.academic_year DESC, b.term DESC, m.learning_area`,
      [institutionId, learnerId]
    )
  ]);
  const learner = learnerRows[0];
  if (!learner) return { error: "Learner not found", status: 404 };

  const byBatch = new Map();
  for (const row of markRows) {
    const key = `${row.batch_id}`;
    if (!byBatch.has(key)) {
      byBatch.set(key, {
        batch_id: row.batch_id,
        batch_number: row.batch_number,
        academic_year: row.academic_year,
        term: row.term,
        exam_session: row.exam_session,
        marks: []
      });
    }
    byBatch.get(key).marks.push({
      learning_area: row.learning_area,
      marks: row.marks,
      percentage: row.percentage,
      band: row.cbc_grade_band
    });
  }

  const sessions = [...byBatch.values()];
  const trend = sessions.map((s) => {
    const nums = s.marks.map((m) => Number(m.percentage ?? m.marks)).filter(Number.isFinite);
    const avg = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : null;
    return {
      academic_year: s.academic_year,
      term: s.term,
      exam_session: s.exam_session,
      batch_number: s.batch_number,
      avg,
      subject_count: s.marks.length
    };
  });

  return {
    learner: {
      id: learner.id,
      full_name: learner.full_name,
      admission_number: learner.admission_number,
      grade: learner.grade,
      stream: learner.stream
    },
    sessions,
    performance_trend: trend,
    elapsed_ms: Date.now() - t0
  };
}

async function getBatchLearnerList(dbQuery, scope = {}) {
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const scoped = await fetchScopedMarks(dbQuery || query, {
    institutionId,
    batchId,
    grade: grade || "All",
    stream,
    onlyWithMarks: false
  });
  return (scoped.learners || []).map((l) => ({
    learner_id: l.learner_id,
    full_name: l.full_name,
    admission_number: l.admission_number,
    grade: l.grade,
    stream: l.stream
  }));
}

async function getCbcReportsSummary(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const summary = await scopeCatalog.getPerformanceSummary(dbQuery || query, {
    institutionId,
    batchId,
    grade,
    stream
  });
  const grading = await runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream });
  const bandCounts = {};
  (grading.learners || []).forEach((r) => {
    const b = r.overall || "—";
    bandCounts[b] = (bandCounts[b] || 0) + 1;
  });
  return {
    batch_id: batchId,
    grade_mean: summary.mean_mark,
    completion_pct: summary.marks_completion_pct,
    learning_areas: summary.mean_per_learning_area || [],
    by_level: summary.mean_per_learning_area_by_level || [],
    band_distribution: Object.entries(bandCounts).map(([band, count]) => ({ band, count })),
    learner_count: grading.learner_count ?? 0,
    elapsed_ms: Date.now() - t0
  };
}

async function getTranscriptData(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const grading = await runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream });
  const learners = (grading.learners || []).map((r) => ({
    rank: r.rank,
    learner_id: r.learner_id,
    full_name: r.full_name,
    admission_number: r.admission_number,
    grade: r.grade,
    stream: r.stream,
    mean: r.mean ?? r._gradeResult?.meanScore ?? null,
    total: r._gradeResult?.totalScore ?? r._gradeResult?.grandTotal ?? null,
    overall: r.overall ?? r._gradeResult?.overallGrade ?? null,
    subjects: r._gradeResult?.subjectScores || r.subject_scores || {}
  }));
  return {
    batch_id: batchId,
    learner_count: learners.length,
    learners,
    elapsed_ms: Date.now() - t0
  };
}

async function getCertificatesData(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const grading = await runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream });
  const ranked = [...(grading.learners || [])].sort((a, b) => (a.rank || 999) - (b.rank || 999));
  const top = ranked.slice(0, 10);
  const achievers = ranked.filter((r) => {
    const mean = Number(r.mean ?? r._gradeResult?.meanScore ?? 0);
    return mean >= 75 || /^EE/i.test(String(r.overall || ""));
  });
  return {
    batch_id: batchId,
    top_performers: top.map((r) => ({
      rank: r.rank,
      learner_id: r.learner_id,
      full_name: r.full_name,
      grade: r.grade,
      stream: r.stream,
      mean: r.mean ?? r._gradeResult?.meanScore ?? null,
      overall: r.overall
    })),
    excellence_awards: achievers.slice(0, 50).map((r) => ({
      learner_id: r.learner_id,
      full_name: r.full_name,
      mean: r.mean ?? r._gradeResult?.meanScore ?? null,
      overall: r.overall
    })),
    elapsed_ms: Date.now() - t0
  };
}

async function getResultSlipsData(dbQuery, scope = {}) {
  const t0 = Date.now();
  const { institutionId, batchId, grade, stream } = parseScope(scope);
  const grading = await runAutomaticGrading(dbQuery || query, { institutionId, batchId, grade, stream });
  const slips = (grading.learners || []).map((r) => ({
    learner_id: r.learner_id,
    full_name: r.full_name,
    admission_number: r.admission_number,
    grade: r.grade,
    stream: r.stream,
    rank: r.rank,
    mean: r.mean ?? r._gradeResult?.meanScore ?? null,
    overall: r.overall ?? r._gradeResult?.overallGrade ?? null,
    pdf_url: `/api/exam-workflow-pipeline/exam-script/${r.learner_id}/pdf?batch_id=${batchId}&institution_id=${institutionId}`
  }));
  return {
    batch_id: batchId,
    learner_count: slips.length,
    slips,
    elapsed_ms: Date.now() - t0
  };
}

module.exports = {
  getProgressReport,
  getBatchLearnerList,
  getCbcReportsSummary,
  getTranscriptData,
  getCertificatesData,
  getResultSlipsData
};
