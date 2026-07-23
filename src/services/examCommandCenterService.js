/**
 * IMIS Examination Command Center v2 — 21-section payload from live DB (Rev 305).
 */
"use strict";

const PIPELINE_STAGES = [
  { key: "planning", label: "Planning", module: "exam-planning" },
  { key: "creation", label: "Creation", module: "exam-generation" },
  { key: "approval", label: "Approval", module: "approval-matrix" },
  { key: "scheduling", label: "Scheduling", module: "exam-timetabling" },
  { key: "administration", label: "Administration", module: "exam-administration" },
  { key: "marking", label: "Marking", module: "exam-entry" },
  { key: "moderation", label: "Moderation", module: "moderation" },
  { key: "verification", label: "Verification", module: "verification" },
  { key: "release", label: "Release", module: "results-processing" }
];

const APPROVAL_ROLES = [
  { role: "teacher", label: "Teacher", module: "exam-entry" },
  { role: "hod", label: "HoD", module: "approval-matrix" },
  { role: "deputy", label: "Deputy", module: "approval-matrix" },
  { role: "principal", label: "Principal", module: "approval-matrix" }
];

const WIDGET_ACTIONS = ["view", "open", "export", "print", "refresh", "drill"];

function widgetMeta(module, api = "") {
  return { module: module || "", api, actions: WIDGET_ACTIONS };
}

function parseFilters(query = {}, settings = {}, overview = {}) {
  const ctx = overview.context || settings.exam_academic_context || {};
  return {
    institution_id: Number(query.institution_id) || 0,
    academic_year: String(query.academic_year || ctx.academic_year || "").trim() || null,
    term: String(query.term || ctx.term || "").trim() || null,
    grade: String(query.grade || ctx.grade || "").trim() || null,
    stream: String(query.stream || ctx.stream || "").trim() || null,
    learning_area: String(query.learning_area || ctx.learning_area || "").trim() || null
  };
}

function yearParam(academicYear) {
  if (!academicYear) return null;
  const m = String(academicYear).match(/\d{4}/);
  return m ? Number(m[0]) : null;
}

function appendScope(sqlParts, params, filters, tableAlias = "") {
  const p = tableAlias ? `${tableAlias}.` : "";
  sqlParts.push(`${p}institution_id = ?`);
  params.push(filters.institution_id);
  const yr = yearParam(filters.academic_year);
  if (yr != null) {
    sqlParts.push(`(${p}year = ? OR ${p}year IS NULL)`);
    params.push(yr);
  }
  if (filters.term) {
    sqlParts.push(`(${p}term = ? OR ${p}term IS NULL)`);
    params.push(filters.term);
  }
  if (filters.grade) {
    sqlParts.push(`(${p}grade = ? OR ${p}grade IS NULL OR ${p}grade = '')`);
    params.push(filters.grade);
  }
  if (filters.stream) {
    sqlParts.push(`(${p}stream = ? OR ${p}stream IS NULL OR ${p}stream = '')`);
    params.push(filters.stream);
  }
}

function appendSubjectScope(sqlParts, params, filters, col = "subject") {
  if (filters.learning_area) {
    sqlParts.push(`(${col} = ? OR ${col} IS NULL)`);
    params.push(filters.learning_area);
  }
}

async function safeCount(query, sql, params = []) {
  if (!query) return 0;
  try {
    const rows = await query(sql, params);
    return Number(rows[0]?.total ?? rows[0]?.count ?? 0);
  } catch (_) {
    return 0;
  }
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

function deriveCurrentStage(counts = {}) {
  const order = ["planning", "creation", "approval", "scheduling", "administration", "marking", "moderation", "verification", "release"];
  for (let i = order.length - 1; i >= 0; i -= 1) {
    if (Number(counts[order[i]] || 0) > 0) return PIPELINE_STAGES[i].label;
  }
  return "Planning";
}

function computeReadinessPct(metrics = []) {
  if (!metrics.length) return 0;
  const total = metrics.reduce((s, m) => s + Number(m.score_pct || 0), 0);
  return Math.round(total / metrics.length);
}

async function buildCommandCenterV2Payload(deps, institutionId, query = {}, overview = {}, settings = {}) {
  const q = deps?.query;
  const inst = Number(institutionId) || 0;
  const filters = parseFilters(query, settings, overview);
  filters.institution_id = inst;

  const examWhere = [];
  const examParams = [];
  appendScope(examWhere, examParams, filters);
  appendSubjectScope(examWhere, examParams, filters);
  const examClause = examWhere.length ? `WHERE ${examWhere.join(" AND ")}` : "";

  const markWhere = [...examWhere];
  const markParams = [...examParams];
  appendSubjectScope(markWhere, markParams, filters);
  const markClause = markWhere.length ? `WHERE ${markWhere.join(" AND ")}` : "";

  const [
    totalExams,
    activeSessions,
    marksTotal,
    resultsReleased,
    pendingModeration,
    pendingVerification,
    questionBankCount,
    approvedQuestions,
    draftQuestions,
    rejectedQuestions,
    roomsTotal,
    seatsAssigned,
    invigilatorsAssigned,
    registrationsTotal,
    incidentsOpen,
    sessionsToday
  ] = await Promise.all([
    safeCount(q, `SELECT COUNT(*) AS total FROM academic_exams ${examClause}`, examParams),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_sessions WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('ACTIVE','RUNNING','OPEN')`, [inst]),
    safeCount(q, `SELECT COUNT(*) AS total FROM academic_marks ${markClause}`, markParams),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_results_batches WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('RELEASED','PUBLISHED')`, [inst]),
    safeCount(q, `SELECT COUNT(*) AS total FROM mark_moderation_log WHERE institution_id = ? AND UPPER(COALESCE(status,'')) = 'PENDING'`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM mark_verification WHERE institution_id = ? AND UPPER(COALESCE(status,'')) = 'PENDING'`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM question_bank_items WHERE institution_id = ?`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM question_bank_items WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('APPROVED','PUBLISHED')`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM question_bank_items WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('DRAFT','PENDING')`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM question_bank_items WHERE institution_id = ? AND UPPER(COALESCE(status,'')) = 'REJECTED'`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_rooms WHERE institution_id = ?`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_seating WHERE institution_id = ?`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_invigilators WHERE institution_id = ?`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_registrations WHERE institution_id = ?`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_incidents WHERE institution_id = ? AND UPPER(COALESCE(status,'')) = 'OPEN'`, [inst]).catch(() => 0),
    safeCount(q, `SELECT COUNT(*) AS total FROM exam_sessions WHERE institution_id = ? AND DATE(start_date) = CURDATE()`, [inst]).catch(() => 0)
  ]);

  const pendingMarking = Math.max(0, totalExams > marksTotal ? totalExams - marksTotal : 0);
  const pendingApproval = await safeCount(
    q,
    `SELECT COUNT(*) AS total FROM exam_approval_queue WHERE institution_id = ? AND status = 'pending'`,
    [inst]
  ).catch(() => 0);

  const teacherRows = await safeQuery(
    q,
    `SELECT teacher_name, subject, grade, stream, due_date, submitted_at, status
     FROM teacher_assessment_submissions WHERE institution_id = ?
     ${filters.grade ? "AND (grade = ? OR grade IS NULL)" : ""}
     ORDER BY updated_at DESC LIMIT 40`,
    [inst, ...(filters.grade ? [filters.grade] : [])]
  );

  const trackerRows = teacherRows.length
    ? teacherRows
    : await safeQuery(
        q,
        `SELECT teacher_name, subject, grade, stream, due_date, submitted_at, status
         FROM exam_submission_tracker WHERE institution_id = ?
         ORDER BY updated_at DESC LIMIT 40`,
        [inst]
      );

  const submittedTeachers = trackerRows.filter((r) => String(r.status).toLowerCase() === "submitted");
  const pendingTeachers = trackerRows.filter((r) => String(r.status).toLowerCase() !== "submitted");

  const approvalRows = await safeQuery(
    q,
    `SELECT approval_role, approval_stage, entity_label, status, submitted_by, submitted_at
     FROM exam_approval_queue WHERE institution_id = ? AND status = 'pending'
     ORDER BY created_at DESC LIMIT 20`,
    [inst]
  );

  const upcomingExamRows = await safeQuery(
    q,
    `SELECT title, grade, stream, subject, term, year, created_at
     FROM academic_exams ${examClause}
     ORDER BY created_at DESC LIMIT 12`,
    examParams
  );

  const calRows = await safeQuery(
    q,
    `SELECT event_type, title, event_date, status, source_module
     FROM exam_command_calendar_events
     WHERE institution_id = ? AND event_date >= CURDATE()
     ORDER BY event_date ASC LIMIT 15`,
    [inst]
  );

  const alertRows = await safeQuery(
    q,
    `SELECT id, severity, alert_type, title, message, status, target_module
     FROM exam_alerts WHERE institution_id = ? AND status = 'open'
     ORDER BY FIELD(severity,'critical','warning','info'), created_at DESC LIMIT 15`,
    [inst]
  );

  const securityRows = await safeQuery(
    q,
    `SELECT incident_type, severity, description, candidate_name, room_code, logged_at, status
     FROM exam_security_logs WHERE institution_id = ? AND status = 'open'
     ORDER BY logged_at DESC LIMIT 8`,
    [inst]
  ).catch(() =>
    safeQuery(
      q,
      `SELECT incident_type AS incident_type, severity, description, NULL AS candidate_name, NULL AS room_code, created_at AS logged_at, status
       FROM exam_incidents WHERE institution_id = ? AND UPPER(COALESCE(status,'')) = 'OPEN'
       ORDER BY created_at DESC LIMIT 8`,
      [inst]
    )
  );

  const liveRows = await safeQuery(
    q,
    `SELECT session_name, grade, stream, room_code, candidates_expected, candidates_present, scripts_collected, status
     FROM exam_live_monitoring WHERE institution_id = ?
     ORDER BY updated_at DESC LIMIT 8`,
    [inst]
  ).catch(() =>
    safeQuery(
      q,
      `SELECT session_name, NULL AS grade, NULL AS stream, NULL AS room_code, 0 AS candidates_expected,
              0 AS candidates_present, 0 AS scripts_collected, status
       FROM exam_sessions WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('ACTIVE','RUNNING','OPEN')
       ORDER BY updated_at DESC LIMIT 8`,
      [inst]
    )
  );

  const readinessRows = await safeQuery(
    q,
    `SELECT readiness_key, readiness_label, score_pct, source_module FROM exam_readiness WHERE institution_id = ?`,
    [inst]
  ).catch(() =>
    safeQuery(
      q,
      `SELECT metric_key AS readiness_key, metric_label AS readiness_label, score_pct, source_module
       FROM exam_readiness_scores WHERE institution_id = ?`,
      [inst]
    )
  );

  const meanScore = Number(
    await safeScalar(q, `SELECT ROUND(AVG(percentage), 1) AS avg FROM academic_marks ${markClause}`, markParams, 0)
  );

  const bandRows = await safeQuery(
    q,
    `SELECT cbc_grade_band AS band, COUNT(*) AS total FROM academic_marks ${markClause}
     AND cbc_grade_band IS NOT NULL GROUP BY cbc_grade_band`,
    markParams
  );

  const bandMap = { EE: 0, ME: 0, AE: 0, BE: 0, EM: 0 };
  bandRows.forEach((r) => {
    const b = String(r.band || "").toUpperCase();
    if (bandMap[b] != null) bandMap[b] = Number(r.total || 0);
  });

  const pipelineCounts = {
    planning: await safeCount(q, `SELECT COUNT(*) AS total FROM exam_sessions WHERE institution_id = ? AND UPPER(COALESCE(status,'')) IN ('DRAFT','PLANNING')`, [inst]).catch(() => 0),
    creation: totalExams,
    approval: pendingApproval,
    scheduling: await safeCount(q, `SELECT COUNT(*) AS total FROM exam_command_calendar_events WHERE institution_id = ? AND event_date >= CURDATE()`, [inst]).catch(() => 0),
    administration: activeSessions,
    marking: pendingMarking,
    moderation: pendingModeration,
    verification: pendingVerification,
    release: resultsReleased
  };

  const defaultReadiness = [
    { readiness_key: "exams", readiness_label: "Exams Created", score_pct: totalExams ? 90 : 0, source_module: "exam-generation" },
    { readiness_key: "rooms", readiness_label: "Rooms & Seating", score_pct: roomsTotal ? Math.min(100, Math.round((seatsAssigned / Math.max(1, registrationsTotal)) * 100)) : 0, source_module: "room-seating" },
    { readiness_key: "invigilation", readiness_label: "Invigilation", score_pct: invigilatorsAssigned && activeSessions ? Math.min(100, Math.round((invigilatorsAssigned / activeSessions) * 100)) : 0, source_module: "invigilation" },
    { readiness_key: "marking", readiness_label: "Marking", score_pct: marksTotal && totalExams ? Math.min(100, Math.round((marksTotal / Math.max(1, totalExams)) * 100)) : 0, source_module: "exam-entry" },
    { readiness_key: "results", readiness_label: "Results", score_pct: resultsReleased ? 85 : 0, source_module: "results-processing" }
  ];

  const readinessMetrics = readinessRows.length ? readinessRows : defaultReadiness;
  const overallReadiness = computeReadinessPct(readinessMetrics);

  const ctx = overview.context || settings.exam_academic_context || {};
  const cal = overview.calendar || {};
  const k = overview.kpis || {};

  const dynamicAlerts = [];
  if (pendingMarking > 0) dynamicAlerts.push({ severity: "warning", alert_type: "marking", title: "Pending Marking", message: `${pendingMarking} exam(s) awaiting marks`, target_module: "exam-entry" });
  if (pendingApproval > 0) dynamicAlerts.push({ severity: "warning", alert_type: "approval", title: "Approval Queue", message: `${pendingApproval} item(s) pending sign-off`, target_module: "approval-matrix" });
  if (pendingTeachers.length > 0) dynamicAlerts.push({ severity: "info", alert_type: "submission", title: "Teacher Submissions", message: `${pendingTeachers.length} teacher(s) yet to submit`, target_module: "exam-entry" });
  if (incidentsOpen > 0) dynamicAlerts.push({ severity: "critical", alert_type: "security", title: "Security Incidents", message: `${incidentsOpen} open incident(s)`, target_module: "exam-malpractice" });

  const alerts = alertRows.length ? alertRows : dynamicAlerts;

  const approvalChain = APPROVAL_ROLES.map((def) => {
    const rolePending = approvalRows.filter((r) => String(r.approval_role).toLowerCase() === def.role);
    const teacherSubmitted = submittedTeachers.length;
    let count = rolePending.length;
    let status = count ? "active" : "pending";
    if (def.role === "teacher") {
      count = teacherSubmitted;
      status = teacherSubmitted ? "done" : "pending";
    } else if (count > 0) {
      status = "active";
    } else if (def.role === "hod" && pendingApproval === 0 && teacherSubmitted) {
      status = "done";
    }
    return {
      role: def.label,
      role_key: def.role,
      count,
      status,
      pending_items: rolePending.slice(0, 5),
      module: def.module
    };
  });

  const kpis = [
    { key: "total_exams", label: "Total Exams", value: totalExams, module: "exam-generation" },
    { key: "active_sessions", label: "Active Sessions", value: activeSessions, module: "exam-administration" },
    { key: "pending_approval", label: "Pending Approval", value: pendingApproval, module: "approval-matrix" },
    { key: "pending_marking", label: "Pending Marking", value: pendingMarking, module: "exam-entry" },
    { key: "results_released", label: "Results Released", value: resultsReleased, module: "results-processing" },
    { key: "mean_score", label: "Mean Score", value: `${meanScore}%`, module: "analytics" },
    { key: "at_risk", label: "At-Risk Learners", value: Number(k.at_risk || 0), module: "analytics" },
    { key: "exams_today", label: "Exams Today", value: sessionsToday, module: "exam-administration" }
  ];

  return {
    rev: "305",
    institution_id: inst,
    filters,
    sections: {
      header: {
        academic_year: filters.academic_year || ctx.academic_year || cal.active_year || "",
        term: filters.term || ctx.term || cal.active_term || "",
        exam_cycle: ctx.assessment_session || ctx.exam_cycle || "End Term",
        week: ctx.week || cal.active_week || "",
        current_stage: deriveCurrentStage(pipelineCounts),
        readiness_pct: overallReadiness,
        ...widgetMeta("operations-center", "/api/exam-engine/command-center/v2")
      },
      readiness_circle: {
        overall: overallReadiness,
        metrics: readinessMetrics,
        ...widgetMeta("operations-center", "/api/exam-engine/readiness")
      },
      pipeline: {
        stages: PIPELINE_STAGES.map((s) => ({
          ...s,
          count: pipelineCounts[s.key] || 0,
          status: Number(pipelineCounts[s.key] || 0) > 0 ? "active" : "pending"
        })),
        ...widgetMeta("workflow", "/api/exam-engine/dashboard/pipeline")
      },
      kpi_row: { kpis, ...widgetMeta("analytics", "/api/exam-engine/dashboard/kpis") },
      teacher_submissions: {
        submitted: submittedTeachers,
        not_submitted: pendingTeachers,
        ...widgetMeta("exam-entry", "/api/exam-engine/teacher-submissions")
      },
      approval_workflow: {
        chain: approvalChain,
        pending_total: pendingApproval,
        ...widgetMeta("approval-matrix", "/api/exam-engine/approval-matrix")
      },
      upcoming_exams: {
        exams: upcomingExamRows.map((e) => ({
          title: e.title,
          grade: e.grade,
          stream: e.stream,
          subject: e.subject,
          term: e.term,
          date: e.created_at
        })),
        ...widgetMeta("assessment-calendar", "/api/exam-engine/academic-calendar")
      },
      calendar: {
        view: "month",
        views: ["month", "week", "day"],
        events: calRows,
        ...widgetMeta("assessment-calendar", "/api/exam-engine/academic-calendar")
      },
      question_bank_health: {
        total: questionBankCount,
        approved: approvedQuestions,
        draft: draftQuestions,
        rejected: rejectedQuestions,
        health_pct: questionBankCount ? Math.round((approvedQuestions / questionBankCount) * 100) : 0,
        ...widgetMeta("question-bank", "/api/exam-engine/question-bank")
      },
      security: {
        open_incidents: incidentsOpen,
        logs: securityRows,
        ...widgetMeta("exam-malpractice", "/api/exam-engine/incidents")
      },
      candidate_readiness: {
        registered: registrationsTotal,
        seated: seatsAssigned,
        readiness_pct: registrationsTotal ? Math.round((seatsAssigned / registrationsTotal) * 100) : 0,
        ...widgetMeta("exam-registration", "/api/exam-engine/registrations")
      },
      room_seating: {
        rooms: roomsTotal,
        seats_assigned: seatsAssigned,
        capacity_pct: roomsTotal ? Math.min(100, Math.round((seatsAssigned / Math.max(1, roomsTotal * 40)) * 100)) : 0,
        ...widgetMeta("room-seating", "/api/exam-engine/rooms")
      },
      invigilation: {
        assigned: invigilatorsAssigned,
        active_sessions: activeSessions,
        coverage_pct: activeSessions ? Math.min(100, Math.round((invigilatorsAssigned / activeSessions) * 100)) : 0,
        ...widgetMeta("invigilation", "/api/exam-engine/invigilators")
      },
      live_monitor: {
        sessions: liveRows,
        ...widgetMeta("exam-administration", "/api/exam-engine/sessions")
      },
      marking_progress: {
        uploaded: marksTotal,
        marked: Math.max(0, marksTotal - pendingMarking),
        moderated: Math.max(0, marksTotal - pendingModeration),
        verified: Math.max(0, marksTotal - pendingVerification),
        pending: pendingMarking,
        bars: [
          { label: "Marked", pct: marksTotal ? Math.round(((marksTotal - pendingMarking) / marksTotal) * 100) : 0 },
          { label: "Moderated", pct: marksTotal ? Math.round(((marksTotal - pendingModeration) / marksTotal) * 100) : 0 },
          { label: "Verified", pct: marksTotal ? Math.round(((marksTotal - pendingVerification) / marksTotal) * 100) : 0 }
        ],
        ...widgetMeta("marking-center", "/api/exam-engine/marks")
      },
      results_processing: {
        released: resultsReleased,
        pending_moderation: pendingModeration,
        pending_verification: pendingVerification,
        pending_release: Math.max(0, pendingApproval),
        ...widgetMeta("results-processing", "/api/exam-engine/results/batches")
      },
      cbc_bands: {
        bands: Object.entries(bandMap).map(([band, total]) => ({ band, total })),
        ...widgetMeta("cbc-competency-dashboard", "/api/exam-engine/dashboard/cbc-competency")
      },
      performance_snapshot: {
        mean_score: meanScore,
        total_marks: marksTotal,
        top_subject: k.top_subject || "",
        weakest_subject: k.weakest_subject || "",
        ...widgetMeta("examination-analytics-dashboard", "/api/exam-engine/dashboard/exam-analytics")
      },
      alerts: {
        alerts,
        count: alerts.length,
        ...widgetMeta("operations-center", "/api/exam-engine/alerts")
      },
      quick_actions: {
        actions: [
          { id: "release-results", label: "Release Results", module: "results-processing" },
          { id: "approve-exams", label: "Approve Exams", module: "approval-matrix" },
          { id: "send-sms", label: "SMS Parents", module: "sms-results-publishing" },
          { id: "merit-list", label: "Merit List", module: "merit-list" },
          { id: "enter-marks", label: "Enter Marks", module: "exam-entry" },
          { id: "live-monitor", label: "Live Monitor", module: "exam-administration" }
        ],
        ...widgetMeta("operations-center")
      },
      summary_row: {
        items: [
          { label: "Exams", value: totalExams },
          { label: "Marks", value: marksTotal },
          { label: "Released", value: resultsReleased },
          { label: "Teachers Submitted", value: submittedTeachers.length },
          { label: "Alerts", value: alerts.length },
          { label: "Readiness", value: `${overallReadiness}%` }
        ],
        ...widgetMeta("dashboard")
      }
    }
  };
}

/** @deprecated use buildCommandCenterV2Payload */
async function buildCommandCenterSections(deps, institutionId, overview = {}, settings = {}) {
  const payload = await buildCommandCenterV2Payload(deps, institutionId, {}, overview, settings);
  return payload;
}

module.exports = {
  buildCommandCenterV2Payload,
  buildCommandCenterSections,
  parseFilters,
  PIPELINE_STAGES,
  WIDGET_ACTIONS
};
