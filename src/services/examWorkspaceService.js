"use strict";

const { query } = require("../config/db");
const examMarksWorkflowService = require("./examMarksWorkflowService");

async function getOperationsOverview(institutionId) {
  const summary = await examMarksWorkflowService.getWorkflowSummary(institutionId);
  const [examRows, markRows] = await Promise.all([
    query(`SELECT COUNT(*) AS total FROM academic_exams WHERE institution_id = ?`, [institutionId]).catch(() => [{ total: 0 }]),
    query(`SELECT COUNT(*) AS total FROM academic_marks WHERE institution_id = ?`, [institutionId]).catch(() => [{ total: 0 }])
  ]);
  const pipeline = [
    { stage: "Draft / Entered", count: summary.pending_validation || 0 },
    { stage: "Validated", count: summary.pending_moderation || 0 },
    { stage: "Moderated", count: summary.pending_verification || 0 },
    { stage: "Verified", count: summary.pending_processing || 0 },
    { stage: "Processed", count: summary.pending_release || 0 },
    { stage: "Released", count: summary.released || 0 }
  ];
  const pending = [
    { label: "Awaiting validation", count: summary.pending_validation || 0 },
    { label: "Awaiting moderation", count: summary.pending_moderation || 0 },
    { label: "Awaiting verification", count: summary.pending_verification || 0 },
    { label: "Awaiting processing", count: summary.pending_processing || 0 },
    { label: "Awaiting release", count: summary.pending_release || 0 }
  ];
  return {
    generated_exams: Number(examRows[0]?.total || 0),
    marks_records: Number(markRows[0]?.total || 0),
    batches_total: summary.batches_total || 0,
    pipeline,
    pending,
    sla: {
      overdue_marking: summary.pending_validation || 0,
      overdue_verification: summary.pending_verification || 0
    }
  };
}

async function getOrchestrationLog(institutionId, settings = {}) {
  const fromBatches = await query(
    `SELECT action, from_status, to_status, created_at AS at, actor_user_id
     FROM exam_results_batch_events WHERE institution_id = ? ORDER BY id DESC LIMIT 40`,
    [institutionId]
  ).catch(() => []);
  const workflowRecords = Array.isArray(settings.workflow_records) ? settings.workflow_records : [];
  const engineEvents = Array.isArray(settings.exam_engine_events) ? settings.exam_engine_events : [];
  const events = [
    ...fromBatches.map((r) => ({ ...r, source: "results_batch" })),
    ...workflowRecords.map((r) => ({
      action: "WORKFLOW_TRANSITION",
      from_status: r.from_status,
      to_status: r.to_status,
      at: r.transitioned_at,
      source: "assessment_workflow"
    })),
    ...engineEvents.slice(0, 20).map((r) => ({
      action: r.type,
      from_status: null,
      to_status: null,
      at: r.at,
      source: "event_bus"
    }))
  ];
  events.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  return { events: events.slice(0, 50) };
}

function getApprovalMatrix(settings = {}) {
  const chains = settings.approval_matrix_chains || [
    { assessment_type: "Homework", chain: "Teacher → Publish" },
    { assessment_type: "CAT", chain: "Teacher → HOD → Publish" },
    { assessment_type: "End Term", chain: "Teacher → HOD → Principal → Publish" },
    { assessment_type: "County Exam", chain: "Teacher → HOD → Principal → County Admin → Publish" }
  ];
  return { chains };
}

async function saveApprovalChain(institutionId, userId, assessmentType, chain) {
  return { assessment_type: assessmentType, chain, saved_by: userId, institution_id: institutionId };
}

async function enterpriseSearch(institutionId, q) {
  const term = `%${String(q || "").trim()}%`;
  if (!term || term === "%%") return { results: [] };
  const [learners, exams, marks] = await Promise.all([
    query(
      `SELECT id, full_name, admission_number FROM learners WHERE institution_id = ? AND (full_name LIKE ? OR admission_number LIKE ?) LIMIT 15`,
      [institutionId, term, term]
    ).catch(() => []),
    query(
      `SELECT id, title, subject FROM academic_exams WHERE institution_id = ? AND (title LIKE ? OR subject LIKE ?) LIMIT 15`,
      [institutionId, term, term]
    ).catch(() => []),
    query(
      `SELECT id, learner_name, subject FROM academic_marks WHERE institution_id = ? AND (learner_name LIKE ? OR subject LIKE ?) LIMIT 15`,
      [institutionId, term, term]
    ).catch(() => [])
  ]);
  const results = [
    ...learners.map((r) => ({ type: "Learner", label: r.full_name, ref: r.admission_number, id: r.id })),
    ...exams.map((r) => ({ type: "Assessment", label: r.title, ref: r.subject, id: r.id })),
    ...marks.map((r) => ({ type: "Mark", label: r.learner_name, ref: r.subject, id: r.id }))
  ];
  return { results, query: q };
}

async function runDataQualityScan(institutionId) {
  const issues = [];
  const [dupMarks, missingBands, orphanMarks] = await Promise.all([
    query(
      `SELECT learner_id, subject, exam_type, COUNT(*) AS c FROM academic_marks WHERE institution_id = ?
       GROUP BY learner_id, subject, exam_type HAVING c > 1 LIMIT 20`,
      [institutionId]
    ).catch(() => []),
    query(
      `SELECT COUNT(*) AS total FROM academic_marks WHERE institution_id = ? AND (cbc_grade_band IS NULL OR cbc_grade_band = '')`,
      [institutionId]
    ).catch(() => [{ total: 0 }]),
    query(
      `SELECT COUNT(*) AS total FROM academic_marks m LEFT JOIN learners l ON l.id = m.learner_id
       WHERE m.institution_id = ? AND l.id IS NULL`,
      [institutionId]
    ).catch(() => [{ total: 0 }])
  ]);
  dupMarks.forEach((r) => {
    issues.push({ code: "DUPLICATE_MARKS", severity: "high", message: `Duplicate marks: learner ${r.learner_id} · ${r.subject}` });
  });
  if (Number(missingBands[0]?.total || 0) > 0) {
    issues.push({
      code: "MISSING_CBC_BANDS",
      severity: "medium",
      message: `${missingBands[0].total} marks without CBC achievement band`
    });
  }
  if (Number(orphanMarks[0]?.total || 0) > 0) {
    issues.push({
      code: "ORPHAN_MARKS",
      severity: "high",
      message: `${orphanMarks[0].total} marks without valid learner FK`
    });
  }
  if (!issues.length) {
    issues.push({ code: "CLEAN", severity: "info", message: "No critical data quality issues detected." });
  }
  return { issues, scanned_at: new Date().toISOString() };
}

function buildAcademicYearRange(start = 2017, end = 2069) {
  const years = [];
  for (let y = start; y <= end; y += 1) years.push(`${y}/${y + 1}`);
  return years;
}

function defaultAcademicCalendarTerms(settings = {}) {
  const custom = settings.academic_calendar?.terms;
  if (Array.isArray(custom) && custom.length) return custom.map((t) => String(t.label || t.name || t));
  const termModes = settings.term_modes || ["Term 1", "Term 2", "Term 3"];
  const extras = settings.custom_terms || [];
  const semesters = ["Semester 1", "Semester 2", "Semester 3"];
  const quarters = ["Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4"];
  return [...termModes, ...extras, ...semesters, ...quarters].filter(Boolean);
}

function defaultAcademicCalendarWeeks(settings = {}, maxWeeks = 20) {
  const custom = settings.academic_calendar?.weeks;
  if (Array.isArray(custom) && custom.length) {
    return custom.map((w) => (typeof w === "object" ? String(w.label || w.name || w.week) : String(w)));
  }
  const count = Math.max(20, Number(settings.academic_calendar?.week_count || maxWeeks));
  return Array.from({ length: count }, (_, i) => `Week ${i + 1}`);
}

async function getContextOptions(institutionId, settings = {}, actor = {}) {
  const scope = await resolveInstitutionScope(institutionId, settings);
  return {
    institution_id: institutionId,
    institution_name: scope.institution_name,
    active_academic_year: settings.active_academic_year || settings.academic_calendar?.active_year || "2026/2027",
    academic_years: buildAcademicYearRange(),
    grades: scope.grades,
    streams: scope.streams,
    learning_areas: scope.learning_areas,
    departments: scope.departments,
    terms: defaultAcademicCalendarTerms(settings),
    weeks: defaultAcademicCalendarWeeks(settings),
    assessment_sessions: scope.assessment_sessions,
    assessment_types: scope.assessment_types,
    current_user: actor.full_name || actor.username || "",
    current_role: actor.role || ""
  };
}

async function resolveInstitutionScope(institutionId, settings = {}) {
  let institutionName = settings.institution_name || "";
  let grades = [];
  let streams = [];
  let learningAreas = [];
  let departments = [];

  if (institutionId) {
    const [instRows, streamRows, learnerStreams, deptRows, curriculumAreas] = await Promise.all([
      query(`SELECT institution_name, institution_level, category FROM institutions WHERE id = ? LIMIT 1`, [institutionId]).catch(() => []),
      query(
        `SELECT DISTINCT stream_name FROM institution_streams WHERE institution_id = ? AND is_active = 1 ORDER BY stream_name`,
        [institutionId]
      ).catch(() => []),
      query(
        `SELECT DISTINCT stream FROM learners WHERE institution_id = ? AND stream IS NOT NULL AND TRIM(stream) != '' ORDER BY stream`,
        [institutionId]
      ).catch(() => []),
      query(
        `SELECT DISTINCT position_department AS department FROM staff_profiles WHERE institution_id = ? AND position_department IS NOT NULL AND TRIM(position_department) != '' ORDER BY position_department`,
        [institutionId]
      ).catch(() => []),
      query(
        `SELECT DISTINCT learning_area FROM cbc_curriculum_entries WHERE institution_id = ? AND learning_area IS NOT NULL AND TRIM(learning_area) != '' ORDER BY learning_area`,
        [institutionId]
      ).catch(() => [])
    ]);

    if (instRows[0]) {
      institutionName = institutionName || instRows[0].institution_name || "";
      const levelCode = String(instRows[0].institution_level || instRows[0].category || "").trim();
      try {
        const { getGradesForInstitutionLevelCode, getLearningAreasForInstitutionLevelCode } = require("../config/cbcLibrary");
        grades = getGradesForInstitutionLevelCode(levelCode) || [];
        if (!learningAreas.length) {
          learningAreas = getLearningAreasForInstitutionLevelCode(levelCode) || [];
        }
      } catch (_) {
        /* fallback below */
      }
    }

    const streamSet = new Set();
    streamRows.forEach((r) => { if (r.stream_name) streamSet.add(String(r.stream_name).trim()); });
    learnerStreams.forEach((r) => { if (r.stream) streamSet.add(String(r.stream).trim()); });
    streams = Array.from(streamSet).sort();

    if (curriculumAreas.length) {
      learningAreas = curriculumAreas.map((r) => String(r.learning_area).trim()).filter(Boolean);
    }

    departments = deptRows.map((r) => String(r.department).trim()).filter(Boolean);
    if (!departments.length && settings.departments) {
      departments = Array.isArray(settings.departments) ? settings.departments : [];
    }
  }

  if (!grades.length && Array.isArray(settings.scoped_grade_options)) {
    grades = settings.scoped_grade_options;
  }

  const sessionCatalog = settings.assessment_session_catalog || [];
  const assessmentSessions = sessionCatalog.length
    ? sessionCatalog.map((s) => String(s.label || s.id || s))
    : ["CAT 1", "CAT 2", "Midterm", "End Term", "County Exam", "Baseline", "Holiday Work"];

  const assessmentTypes = settings.assessment_types || [
    "Homework", "CAT", "Assignment", "Project", "Practical", "Oral", "Observation", "Portfolio", "End Term"
  ];

  return {
    institution_name: institutionName,
    grades,
    streams,
    learning_areas: learningAreas,
    departments,
    assessment_sessions: assessmentSessions,
    assessment_types: assessmentTypes
  };
}

async function getAcademicCalendar(institutionId, settings = {}, academicYear = "") {
  const year = academicYear || settings.active_academic_year || settings.academic_calendar?.active_year || "2026/2027";
  const cal = settings.academic_calendar && typeof settings.academic_calendar === "object" ? settings.academic_calendar : {};
  let terms = defaultAcademicCalendarTerms(settings);
  let weeks = defaultAcademicCalendarWeeks(settings);

  if (institutionId) {
    const financeTerms = await query(
      `SELECT DISTINCT term_name FROM finance_session_sync WHERE institution_id = ? AND academic_year_label = ? ORDER BY term_name`,
      [institutionId, year]
    ).catch(() => []);
    if (financeTerms.length) {
      terms = financeTerms.map((r) => String(r.term_name).trim()).filter(Boolean);
    }
  }

  const yearCal = cal.by_year?.[year];
  if (yearCal?.terms?.length) terms = yearCal.terms.map((t) => String(t.label || t.name || t));
  if (yearCal?.weeks?.length) {
    weeks = yearCal.weeks.map((w) => (typeof w === "object" ? String(w.label || w.name || w.week) : String(w)));
  }

  const upcoming = Array.isArray(cal.upcoming) ? cal.upcoming.slice(0, 8) : [];
  return {
    academic_year: year,
    terms,
    weeks,
    sessions: cal.sessions || [],
    upcoming,
    active_term: cal.active_term || terms[0] || "",
    active_week: cal.active_week || weeks[0] || ""
  };
}

function loadSavedContext(settings = {}) {
  return settings.exam_academic_context && typeof settings.exam_academic_context === "object"
    ? settings.exam_academic_context
    : null;
}

async function saveContext(institutionId, userId, context = {}, settings = {}) {
  const merged = {
    ...(settings.exam_academic_context || {}),
    ...context,
    saved_at: new Date().toISOString(),
    saved_by: userId
  };
  return { context: merged, patch: { exam_academic_context: merged, active_academic_year: merged.academic_year || settings.active_academic_year } };
}

async function getCommandCenterData(institutionId, overview = {}, settings = {}, deps = null) {
  const ops = await getOperationsOverview(institutionId);
  const cal = await getAcademicCalendar(institutionId, settings, overview?.context?.academic_year);
  const k = overview.kpis || {};
  const p = overview.workflow?.pipeline || {};
  const { buildCommandCenterSections } = require("./examCommandCenterService");
  let sectionsPayload = {};
  try {
    sectionsPayload = await buildCommandCenterSections(deps || {}, institutionId, { ...overview, calendar: cal }, settings);
  } catch (_) {
    sectionsPayload = { sections: {} };
  }
  const assessmentStats = {
    total_assessments: k.generated_exams || ops.generated_exams || 0,
    active_pipeline: p.batches_total || p.assessments || k.generated_exams || 0,
    pending_approval: k.pending_approval || p.pending_approval || 0,
    pending_generation: p.pending_generation || 0,
    published_assessments: p.published || p.released_results || 0,
    curriculum_mapped: k.curriculum_rows || 0,
    factory_batches: settings.factory_batches?.length || 0,
    question_bank_items: settings.question_bank_count || 0
  };
  const resultsStats = {
    marks_captured: k.marks_records || ops.marks_records || 0,
    pending_marking: k.pending_marking || p.pending_marking || ops.sla?.overdue_marking || 0,
    pending_moderation: k.pending_moderation || p.pending_moderation || 0,
    pending_verification: k.pending_verification || p.pending_verification || 0,
    pending_processing: p.pending_processing || 0,
    pending_release: p.pending_release || 0,
    released_results: k.released_results || p.released_results || 0,
    mean_percentage: k.mean_percentage || "0.00"
  };
  const academicStats = {
    assessed_learners: k.assessed_learners || 0,
    cbc_completion_pct: k.cbc_completion_pct || p.cbc_completion_pct || 0,
    promotion_candidates: k.promotion_candidates || p.promotion_candidates || 0,
    graduation_candidates: k.graduation_candidates || p.graduation_candidates || 0,
    learning_areas_tracked: (overview.trends?.learning_areas || []).length,
    audit_events_30d: k.audit_events_30d || 0,
    institution_mean: k.mean_percentage || "0.00",
    active_term: cal.active_term || ""
  };
  const workflowStages = [
    { stage: "Planning", count: p.planning || 0, module: "exam-planning" },
    { stage: "Curriculum Mapping", count: k.curriculum_rows || 0, module: "curriculum-mapping" },
    { stage: "Generation", count: k.generated_exams || 0, module: "exam-generation" },
    { stage: "Approval", count: k.pending_approval || 0, module: "approval-matrix" },
    { stage: "Printing", count: p.printing || 0, module: "print-management" },
    { stage: "Administration", count: p.administration || 0, module: "exam-administration" },
    { stage: "Attendance", count: p.attendance || 0, module: "exam-attendance" },
    { stage: "Mark Entry", count: k.pending_marking || 0, module: "exam-entry" },
    { stage: "Moderation", count: k.pending_moderation || 0, module: "moderation" },
    { stage: "Verification", count: k.pending_verification || 0, module: "verification" },
    { stage: "Results Processing", count: p.pending_processing || 0, module: "results-processing" },
    { stage: "Archive", count: p.archived || 0, module: "archives" }
  ];
  return {
    ...sectionsPayload,
    assessment_statistics: assessmentStats,
    results_statistics: resultsStats,
    academic_statistics: academicStats,
    workflow_monitor: workflowStages,
    academic_calendar: cal,
    notifications: Array.isArray(settings.exam_notifications) ? settings.exam_notifications.slice(0, 6) : [],
    ai_insights: Array.isArray(settings.ai_insights) ? settings.ai_insights.slice(0, 4) : [
      { label: "CBC coverage", text: `${academicStats.cbc_completion_pct}% achievement band completion` },
      { label: "Marking queue", text: `${resultsStats.pending_marking} batches awaiting marks` }
    ],
    live_analytics: {
      trends: overview.trends || {},
      pipeline: ops.pipeline || []
    },
    operations: ops
  };
}

module.exports = {
  getOperationsOverview,
  getOrchestrationLog,
  getApprovalMatrix,
  saveApprovalChain,
  enterpriseSearch,
  runDataQualityScan,
  getContextOptions,
  getAcademicCalendar,
  loadSavedContext,
  saveContext,
  getCommandCenterData,
  buildAcademicYearRange,
  defaultAcademicCalendarTerms,
  defaultAcademicCalendarWeeks
};
