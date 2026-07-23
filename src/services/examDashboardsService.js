/**
 * IMIS Exam Analytics Dashboards — four distinct data builders (Rev 305).
 */
"use strict";

const { parseFilters } = require("./examCommandCenterService");

function yearParam(academicYear) {
  if (!academicYear) return null;
  const m = String(academicYear).match(/\d{4}/);
  return m ? Number(m[0]) : null;
}

function buildMarkScope(filters) {
  const parts = ["institution_id = ?"];
  const params = [filters.institution_id];
  const yr = yearParam(filters.academic_year);
  if (yr != null) {
    parts.push("(year = ? OR year IS NULL)");
    params.push(yr);
  }
  if (filters.term) {
    parts.push("(term = ? OR term IS NULL)");
    params.push(filters.term);
  }
  if (filters.grade) {
    parts.push("(grade = ? OR grade IS NULL OR grade = '')");
    params.push(filters.grade);
  }
  if (filters.stream) {
    parts.push("(stream = ? OR stream IS NULL OR stream = '')");
    params.push(filters.stream);
  }
  if (filters.learning_area) {
    parts.push("(subject = ? OR subject IS NULL)");
    params.push(filters.learning_area);
  }
  return { clause: `WHERE ${parts.join(" AND ")}`, params };
}

async function safeQuery(query, sql, params = []) {
  if (!query) return [];
  try {
    return await query(sql, params);
  } catch (_) {
    return [];
  }
}

async function safeScalar(query, sql, params = [], fallback = 0) {
  if (!query) return fallback;
  try {
    const rows = await query(sql, params);
    const v = rows[0]?.value ?? rows[0]?.avg ?? rows[0]?.total ?? rows[0]?.score;
    return v == null ? fallback : v;
  } catch (_) {
    return fallback;
  }
}

async function buildAchievementLevelDashboard(deps, institutionId, query = {}, settings = {}, overview = {}) {
  const q = deps?.query;
  const filters = parseFilters(query, settings, overview);
  filters.institution_id = Number(institutionId) || 0;
  const { clause, params } = buildMarkScope(filters);

  const bandRows = await safeQuery(
    q,
    `SELECT cbc_grade_band AS band, COUNT(*) AS total FROM academic_marks ${clause}
     AND cbc_grade_band IS NOT NULL GROUP BY cbc_grade_band ORDER BY total DESC`,
    params
  );

  const gradeRows = await safeQuery(
    q,
    `SELECT grade, cbc_grade_band AS band, COUNT(*) AS total FROM academic_marks ${clause}
     AND cbc_grade_band IS NOT NULL GROUP BY grade, cbc_grade_band ORDER BY grade`,
    params
  );

  const streamRows = await safeQuery(
    q,
    `SELECT stream, ROUND(AVG(percentage), 1) AS mean_score, COUNT(*) AS learners
     FROM academic_marks ${clause} AND percentage IS NOT NULL
     GROUP BY stream ORDER BY mean_score DESC LIMIT 12`,
    params
  );

  const laRows = await safeQuery(
    q,
    `SELECT subject AS learning_area, ROUND(AVG(percentage), 1) AS mean_score, COUNT(*) AS learners
     FROM academic_marks ${clause} AND percentage IS NOT NULL
     GROUP BY subject ORDER BY mean_score DESC LIMIT 15`,
    params
  );

  const topPerformers = await safeQuery(
    q,
    `SELECT learner_name, grade, stream, subject, percentage, cbc_grade_band
     FROM academic_marks ${clause} AND percentage IS NOT NULL
     ORDER BY percentage DESC LIMIT 10`,
    params
  );

  const supportList = await safeQuery(
    q,
    `SELECT learner_name, grade, stream, subject, percentage, cbc_grade_band
     FROM academic_marks ${clause} AND (percentage < 50 OR cbc_grade_band IN ('BE','EM'))
     ORDER BY percentage ASC LIMIT 12`,
    params
  );

  const totalLearners = Number(await safeScalar(q, `SELECT COUNT(DISTINCT learner_id) AS total FROM academic_marks ${clause}`, params, 0));
  const bandMap = { EE: 0, ME: 0, AE: 0, BE: 0, EM: 0 };
  bandRows.forEach((r) => {
    const b = String(r.band || "").toUpperCase();
    if (bandMap[b] != null) bandMap[b] = Number(r.total || 0);
  });

  const promotionReady = Number(
    await safeScalar(
      q,
      `SELECT COUNT(DISTINCT learner_id) AS total FROM academic_marks ${clause}
       AND cbc_grade_band IN ('EE','ME','AE') AND percentage >= 50`,
      params,
      0
    )
  );

  return {
    rev: "305",
    dashboard: "achievement-level",
    filters,
    kpis: [
      { label: "Cohort Size", value: totalLearners },
      { label: "EE", value: bandMap.EE },
      { label: "ME", value: bandMap.ME },
      { label: "AE", value: bandMap.AE },
      { label: "BE", value: bandMap.BE },
      { label: "EM", value: bandMap.EM },
      { label: "Promotion Ready", value: promotionReady }
    ],
    band_distribution: Object.entries(bandMap).map(([band, total]) => ({ band, total })),
    grade_analysis: gradeRows,
    stream_analysis: streamRows,
    learning_area_analysis: laRows,
    top_performers: topPerformers,
    support_list: supportList,
    promotion_readiness: {
      ready: promotionReady,
      total: totalLearners,
      pct: totalLearners ? Math.round((promotionReady / totalLearners) * 100) : 0
    },
    quick_actions: [
      { id: "configure-bands", label: "Configure Bands", module: "outcome-engine" },
      { id: "interventions", label: "Interventions", module: "academic-interventions" },
      { id: "report-cards", label: "Report Cards", module: "report-cards" }
    ]
  };
}

async function buildCbcCompetencyDashboard(deps, institutionId, query = {}, settings = {}, overview = {}) {
  const q = deps?.query;
  const filters = parseFilters(query, settings, overview);
  filters.institution_id = Number(institutionId) || 0;
  const { clause, params } = buildMarkScope(filters);

  const strandRows = await safeQuery(
    q,
    `SELECT strand, COUNT(*) AS assessed, ROUND(AVG(percentage), 1) AS mastery
     FROM academic_marks ${clause} AND strand IS NOT NULL AND TRIM(strand) != ''
     GROUP BY strand ORDER BY assessed DESC LIMIT 20`,
    params
  ).catch(() => []);

  const subStrandRows = await safeQuery(
    q,
    `SELECT sub_strand, COUNT(*) AS assessed, ROUND(AVG(percentage), 1) AS mastery
     FROM academic_marks ${clause} AND sub_strand IS NOT NULL AND TRIM(sub_strand) != ''
     GROUP BY sub_strand ORDER BY assessed DESC LIMIT 20`,
    params
  ).catch(() => []);

  const heatMap = await safeQuery(
    q,
    `SELECT subject AS learning_area, cbc_grade_band AS band, COUNT(*) AS total
     FROM academic_marks ${clause} AND cbc_grade_band IS NOT NULL
     GROUP BY subject, cbc_grade_band ORDER BY subject, band`,
    params
  );

  const riskRows = await safeQuery(
    q,
    `SELECT learner_name, grade, stream, subject, percentage, cbc_grade_band
     FROM academic_marks ${clause} AND (percentage < 50 OR cbc_grade_band IN ('BE','EM'))
     ORDER BY percentage ASC LIMIT 15`,
    params
  );

  const evidenceCount = Number(
    await safeScalar(q, `SELECT COUNT(*) AS total FROM competency_evidence_uploads WHERE institution_id = ?`, [filters.institution_id], 0)
  );

  const interventions = riskRows.slice(0, 8).map((r, i) => ({
    id: i + 1,
    learner_name: r.learner_name,
    grade: r.grade,
    stream: r.stream,
    learning_area: r.subject,
    band: r.cbc_grade_band,
    status: "open",
    action: "Competency support plan"
  }));

  return {
    rev: "305",
    dashboard: "cbc-competency",
    filters,
    kpis: [
      { label: "Strands Assessed", value: strandRows.length },
      { label: "Sub-Strands", value: subStrandRows.length },
      { label: "At-Risk", value: riskRows.length },
      { label: "Evidence Files", value: evidenceCount },
      { label: "Heat Cells", value: heatMap.length }
    ],
    strands: strandRows,
    sub_strands: subStrandRows,
    heat_map: heatMap,
    risk_learners: riskRows,
    intervention_tracker: interventions,
    quick_actions: [
      { id: "competency-tracking", label: "Competency Tracking", module: "competency-tracking" },
      { id: "portfolio", label: "Portfolio", module: "portfolio-mgmt" },
      { id: "interventions", label: "Interventions", module: "academic-interventions" }
    ]
  };
}

async function buildExamAnalyticsDashboard(deps, institutionId, query = {}, settings = {}, overview = {}) {
  const q = deps?.query;
  const filters = parseFilters(query, settings, overview);
  filters.institution_id = Number(institutionId) || 0;
  const { clause, params } = buildMarkScope(filters);

  const examWhere = ["institution_id = ?"];
  const examParams = [filters.institution_id];
  const yr = yearParam(filters.academic_year);
  if (yr != null) {
    examWhere.push("(year = ? OR year IS NULL)");
    examParams.push(yr);
  }
  if (filters.term) {
    examWhere.push("(term = ? OR term IS NULL)");
    examParams.push(filters.term);
  }
  if (filters.grade) examWhere.push("(grade = ? OR grade IS NULL)"), examParams.push(filters.grade);
  if (filters.stream) examWhere.push("(stream = ? OR stream IS NULL)"), examParams.push(filters.stream);
  if (filters.learning_area) examWhere.push("(subject = ? OR subject IS NULL)"), examParams.push(filters.learning_area);
  const examClause = `WHERE ${examWhere.join(" AND ")}`;

  const meanScore = Number(await safeScalar(q, `SELECT ROUND(AVG(percentage), 1) AS avg FROM academic_marks ${clause} AND exam_type LIKE '%exam%'`, params, 0));
  const totalExams = Number(await safeScalar(q, `SELECT COUNT(*) AS total FROM academic_exams ${examClause}`, examParams, 0));
  const marksCount = Number(await safeScalar(q, `SELECT COUNT(*) AS total FROM academic_marks ${clause} AND exam_type LIKE '%exam%'`, params, 0));

  const gradePerf = await safeQuery(
    q,
    `SELECT grade, ROUND(AVG(percentage), 1) AS mean_score, COUNT(*) AS scripts
     FROM academic_marks ${clause} AND exam_type LIKE '%exam%' AND percentage IS NOT NULL
     GROUP BY grade ORDER BY grade`,
    params
  );

  const streamPerf = await safeQuery(
    q,
    `SELECT stream, ROUND(AVG(percentage), 1) AS mean_score, COUNT(*) AS scripts
     FROM academic_marks ${clause} AND exam_type LIKE '%exam%' AND percentage IS NOT NULL
     GROUP BY stream ORDER BY mean_score DESC`,
    params
  );

  const laPerf = await safeQuery(
    q,
    `SELECT subject AS learning_area, ROUND(AVG(percentage), 1) AS mean_score, COUNT(*) AS scripts
     FROM academic_marks ${clause} AND exam_type LIKE '%exam%' AND percentage IS NOT NULL
     GROUP BY subject ORDER BY mean_score DESC`,
    params
  );

  const questionAnalysis = await safeQuery(
    q,
    `SELECT subject, COUNT(*) AS items FROM question_bank_items WHERE institution_id = ?
     GROUP BY subject ORDER BY items DESC LIMIT 10`,
    [filters.institution_id]
  ).catch(() => []);

  const termTrend = await safeQuery(
    q,
    `SELECT term, ROUND(AVG(percentage), 1) AS mean_score, COUNT(*) AS scripts
     FROM academic_marks ${clause} AND exam_type LIKE '%exam%' AND percentage IS NOT NULL
     GROUP BY term ORDER BY term`,
    params
  );

  const pendingModeration = Number(
    await safeScalar(q, `SELECT COUNT(*) AS total FROM mark_moderation_log WHERE institution_id = ? AND status = 'PENDING'`, [filters.institution_id], 0)
  );

  const securityCount = Number(
    await safeScalar(q, `SELECT COUNT(*) AS total FROM exam_incidents WHERE institution_id = ? AND status = 'OPEN'`, [filters.institution_id], 0)
  );

  return {
    rev: "305",
    dashboard: "exam-analytics",
    filters,
    kpis: [
      { label: "Exam Mean", value: `${meanScore}%` },
      { label: "Exams Created", value: totalExams },
      { label: "Scripts Marked", value: marksCount },
      { label: "Pending Moderation", value: pendingModeration },
      { label: "Security Flags", value: securityCount }
    ],
    exam_performance: { mean_score: meanScore, total_exams: totalExams, scripts_marked: marksCount },
    grade_analysis: gradePerf,
    stream_analysis: streamPerf,
    learning_area_analysis: laPerf,
    question_analysis: questionAnalysis,
    term_trends: termTrend,
    marking: {
      scripts: marksCount,
      pending_moderation: pendingModeration,
      pct_complete: marksCount ? Math.max(0, 100 - Math.round((pendingModeration / marksCount) * 100)) : 0
    },
    security: { open_incidents: securityCount },
    quick_actions: [
      { id: "exam-analytics", label: "Deep Analytics", module: "analytics" },
      { id: "moderation", label: "Moderation", module: "moderation" },
      { id: "malpractice", label: "Security Log", module: "exam-malpractice" }
    ]
  };
}

async function buildAssessmentAnalyticsDashboard(deps, institutionId, query = {}, settings = {}, overview = {}) {
  const q = deps?.query;
  const filters = parseFilters(query, settings, overview);
  filters.institution_id = Number(institutionId) || 0;

  const subWhere = ["institution_id = ?"];
  const subParams = [filters.institution_id];
  if (filters.grade) {
    subWhere.push("(grade = ? OR grade IS NULL)");
    subParams.push(filters.grade);
  }
  const subClause = `WHERE ${subWhere.join(" AND ")}`;

  const teacherRows = await safeQuery(
    q,
    `SELECT teacher_name, subject, grade, stream, due_date, submitted_at, status
     FROM teacher_assessment_submissions ${subClause} ORDER BY updated_at DESC LIMIT 50`,
    subParams
  );

  const trackerRows = teacherRows.length
    ? teacherRows
    : await safeQuery(
        q,
        `SELECT teacher_name, subject, grade, stream, due_date, submitted_at, status
         FROM exam_submission_tracker ${subClause} ORDER BY updated_at DESC LIMIT 50`,
        subParams
      );

  const submitted = trackerRows.filter((r) => String(r.status).toLowerCase() === "submitted");
  const pending = trackerRows.filter((r) => String(r.status).toLowerCase() !== "submitted");
  const overdue = pending.filter((r) => r.due_date && new Date(r.due_date) < new Date());

  const teacherAnalysis = await safeQuery(
    q,
    `SELECT teacher_name,
            SUM(CASE WHEN LOWER(status) = 'submitted' THEN 1 ELSE 0 END) AS submitted,
            SUM(CASE WHEN LOWER(status) != 'submitted' THEN 1 ELSE 0 END) AS pending
     FROM teacher_assessment_submissions ${subClause}
     GROUP BY teacher_name ORDER BY pending DESC LIMIT 20`,
    subParams
  ).catch(() => {
    const map = {};
    trackerRows.forEach((r) => {
      if (!map[r.teacher_name]) map[r.teacher_name] = { teacher_name: r.teacher_name, submitted: 0, pending: 0 };
      if (String(r.status).toLowerCase() === "submitted") map[r.teacher_name].submitted += 1;
      else map[r.teacher_name].pending += 1;
    });
    return Object.values(map);
  });

  const caWhere = ["institution_id = ?"];
  const caParams = [filters.institution_id];
  if (filters.term) {
    caWhere.push("(term = ? OR term IS NULL)");
    caParams.push(filters.term);
  }
  if (filters.grade) caWhere.push("(grade = ? OR grade IS NULL)"), caParams.push(filters.grade);
  if (filters.learning_area) caWhere.push("(subject = ? OR subject IS NULL)"), caParams.push(filters.learning_area);
  const caClause = `WHERE ${caWhere.join(" AND ")} AND exam_type NOT LIKE '%exam%'`;

  const caMean = Number(await safeScalar(q, `SELECT ROUND(AVG(percentage), 1) AS avg FROM academic_marks ${caClause}`, caParams, 0));
  const caCount = Number(await safeScalar(q, `SELECT COUNT(*) AS total FROM academic_marks ${caClause}`, caParams, 0));

  return {
    rev: "305",
    dashboard: "assessment-analytics",
    filters,
    kpis: [
      { label: "Submitted", value: submitted.length },
      { label: "Not Submitted", value: pending.length },
      { label: "Overdue", value: overdue.length },
      { label: "CA Entries", value: caCount },
      { label: "CA Mean", value: `${caMean}%` }
    ],
    submission_status: { submitted: submitted.length, pending: pending.length, overdue: overdue.length },
    teachers_submitted: submitted,
    teachers_pending: pending,
    teacher_analysis: teacherAnalysis,
    overdue_center: overdue.map((r) => ({
      teacher_name: r.teacher_name,
      subject: r.subject,
      grade: r.grade,
      due_date: r.due_date
    })),
    quick_actions: [
      { id: "remind-teachers", label: "Remind Teachers", module: "parent-engagement" },
      { id: "ca-entry", label: "CA Entry", module: "continuous-assessment" },
      { id: "submission-tracker", label: "Submission Tracker", module: "exam-entry" }
    ]
  };
}

module.exports = {
  buildAchievementLevelDashboard,
  buildCbcCompetencyDashboard,
  buildExamAnalyticsDashboard,
  buildAssessmentAnalyticsDashboard
};
