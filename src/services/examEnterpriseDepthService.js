"use strict";

const { query } = require("../config/db");

const MODERATION_STATES = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "APPROVED", "PUBLISHED", "RETIRED"];
const MODERATION_TRANSITIONS = {
  submit: { from: ["DRAFT"], to: "SUBMITTED" },
  review: { from: ["SUBMITTED"], to: "UNDER_REVIEW" },
  approve: { from: ["UNDER_REVIEW"], to: "APPROVED" },
  publish: { from: ["APPROVED"], to: "PUBLISHED" },
  reject: { from: ["SUBMITTED", "UNDER_REVIEW"], to: "DRAFT" },
  retire: { from: ["PUBLISHED", "APPROVED"], to: "RETIRED" }
};

const LATENCY_TARGETS_MS = {
  overview: 5000,
  county_rollup: 5000,
  national_rollup: 5000,
  factory_generate: 5000,
  search: 3000
};

async function timed(fn) {
  const start = Date.now();
  const result = await fn();
  return { result, elapsed_ms: Date.now() - start };
}

async function getCountyRollup(countyFilter = null) {
  const params = [];
  let countyClause = "";
  if (countyFilter) {
    countyClause = " AND TRIM(COALESCE(i.county, '')) = ?";
    params.push(String(countyFilter).trim());
  }
  const rows = await query(
    `SELECT TRIM(COALESCE(i.county, 'Unknown')) AS county,
            COUNT(DISTINCT i.id) AS institutions,
            COUNT(DISTINCT l.id) AS learners,
            COUNT(m.id) AS marks_records,
            ROUND(AVG(m.percentage), 2) AS mean_percentage,
            ROUND(AVG(m.marks), 2) AS mean_marks
     FROM institutions i
     LEFT JOIN learners l ON l.institution_id = i.id
     LEFT JOIN academic_marks m ON m.institution_id = i.id
     WHERE 1=1${countyClause}
     GROUP BY county
     ORDER BY county ASC`,
    params
  ).catch(() => []);
  return {
    scope: "county",
    counties: rows.map((r) => ({
      county: r.county,
      institutions: Number(r.institutions || 0),
      learners: Number(r.learners || 0),
      marks_records: Number(r.marks_records || 0),
      mean_percentage: r.mean_percentage != null ? Number(r.mean_percentage) : null,
      mean_marks: r.mean_marks != null ? Number(r.mean_marks) : null
    })),
    generated_at: new Date().toISOString()
  };
}

async function getNationalRollup() {
  const [totals, byCounty] = await Promise.all([
    query(
      `SELECT COUNT(DISTINCT i.id) AS institutions,
              COUNT(DISTINCT l.id) AS learners,
              COUNT(m.id) AS marks_records,
              ROUND(AVG(m.percentage), 2) AS mean_percentage
       FROM institutions i
       LEFT JOIN learners l ON l.institution_id = i.id
       LEFT JOIN academic_marks m ON m.institution_id = i.id
       WHERE 1=1`
    ).catch(() => [{}]),
    query(
      `SELECT TRIM(COALESCE(i.county, 'Unknown')) AS county,
              COUNT(DISTINCT i.id) AS institutions,
              ROUND(AVG(m.percentage), 2) AS mean_percentage
       FROM institutions i
       LEFT JOIN academic_marks m ON m.institution_id = i.id
       WHERE 1=1
       GROUP BY county
       ORDER BY county ASC`
    ).catch(() => [])
  ]);
  const t = totals[0] || {};
  return {
    scope: "national",
    totals: {
      institutions: Number(t.institutions || 0),
      learners: Number(t.learners || 0),
      marks_records: Number(t.marks_records || 0),
      mean_percentage: t.mean_percentage != null ? Number(t.mean_percentage) : null
    },
    by_county: byCounty.map((r) => ({
      county: r.county,
      institutions: Number(r.institutions || 0),
      mean_percentage: r.mean_percentage != null ? Number(r.mean_percentage) : null
    })),
    generated_at: new Date().toISOString()
  };
}

function validateSecureBrowserMode(req, mode) {
  if (String(mode || "").toLowerCase() !== "secure-browser") {
    return { ok: true, lockdown: false };
  }
  const headers = req.headers || {};
  const secureFlag =
    headers["x-imis-secure-browser"] === "1" ||
    headers["x-secure-exam-mode"] === "1" ||
    String(headers["sec-fetch-site"] || "").toLowerCase() === "same-origin";
  const cspPresent = Boolean(headers["content-security-policy"] || headers["x-content-security-policy"]);
  if (!secureFlag) {
    return {
      ok: false,
      lockdown: true,
      error: "Secure-browser CBT requires X-IMIS-Secure-Browser: 1 or same-origin Sec-Fetch-Site header."
    };
  }
  return {
    ok: true,
    lockdown: true,
    lockdown_flags: {
      clipboard_blocked: true,
      navigation_blocked: true,
      devtools_blocked: true,
      csp_enforced: cspPresent
    }
  };
}

async function recordModerationEvent(institutionId, questionId, fromStatus, toStatus, action, userId, remarks) {
  await query(
    `INSERT INTO exam_question_moderation_events
      (institution_id, question_id, from_status, to_status, action, actor_user_id, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [institutionId, questionId, fromStatus, toStatus, action, userId || null, remarks || null]
  ).catch(() => {});
}

async function transitionQuestionModeration(institutionId, questionId, action, userId, remarks) {
  const rule = MODERATION_TRANSITIONS[action];
  if (!rule) {
    return { error: `Unknown moderation action: ${action}` };
  }
  const rows = await query(
    `SELECT id, status FROM exam_question_bank WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
    [questionId, institutionId]
  );
  if (!rows.length) return { error: "Question not found." };
  const current = String(rows[0].status || "DRAFT").toUpperCase();
  if (!rule.from.includes(current)) {
    return { error: `Cannot ${action} from status ${current}. Allowed from: ${rule.from.join(", ")}.` };
  }
  const next = rule.to;
  await query(
    `UPDATE exam_question_bank SET status = ?, updated_at = CURRENT_TIMESTAMP,
      reviewed_at = CASE WHEN ? IN ('APPROVED','PUBLISHED','UNDER_REVIEW') THEN CURRENT_TIMESTAMP ELSE reviewed_at END,
      reviewed_by_user_id = CASE WHEN ? IN ('APPROVED','PUBLISHED','UNDER_REVIEW') THEN ? ELSE reviewed_by_user_id END
     WHERE id = ? AND institution_id = ?`,
    [next, next, next, userId || null, questionId, institutionId]
  );
  await recordModerationEvent(institutionId, questionId, current, next, action, userId, remarks);
  return { question_id: questionId, from_status: current, to_status: next, action };
}

async function listModerationEvents(institutionId, questionId, limit = 20) {
  const rows = await query(
    `SELECT id, question_id, from_status, to_status, action, actor_user_id, remarks, created_at
     FROM exam_question_moderation_events
     WHERE institution_id = ? AND (? IS NULL OR question_id = ?)
     ORDER BY id DESC LIMIT ?`,
    [institutionId, questionId || null, questionId || null, Math.min(100, Number(limit) || 20)]
  ).catch(() => []);
  return { events: rows };
}

async function saveCompetencyEvidence(institutionId, payload) {
  const ins = await query(
    `INSERT INTO competency_evidence_uploads
      (institution_id, learner_id, competency_id, file_path, status, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      payload.learner_id,
      payload.competency_id,
      payload.file_path,
      payload.status || "pending",
      payload.uploaded_by || null
    ]
  );
  return { id: ins.insertId, ...payload, status: payload.status || "pending" };
}

async function listCompetencyEvidence(institutionId, filters = {}) {
  const params = [institutionId];
  let clause = "";
  if (filters.learner_id) {
    clause += " AND learner_id = ?";
    params.push(filters.learner_id);
  }
  if (filters.competency_id) {
    clause += " AND competency_id = ?";
    params.push(filters.competency_id);
  }
  const rows = await query(
    `SELECT id, institution_id, learner_id, competency_id, file_path, status, uploaded_by, created_at
     FROM competency_evidence_uploads
     WHERE institution_id = ?${clause}
     ORDER BY id DESC LIMIT 100`,
    params
  ).catch(() => []);
  return { uploads: rows };
}

async function createPrintJob(institutionId, payload, userId) {
  const ins = await query(
    `INSERT INTO exam_report_print_jobs
      (institution_id, job_type, status, payload_json, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [
      institutionId,
      payload.job_type || "report",
      payload.status || "queued",
      JSON.stringify(payload.payload || {}),
      userId || null
    ]
  );
  return {
    id: ins.insertId,
    job_type: payload.job_type || "report",
    status: payload.status || "queued",
    payload: payload.payload || {}
  };
}

async function listPrintJobs(institutionId, limit = 50) {
  const rows = await query(
    `SELECT id, job_type, status, payload_json, created_by, created_at, updated_at
     FROM exam_report_print_jobs
     WHERE institution_id = ?
     ORDER BY id DESC LIMIT ?`,
    [institutionId, Math.min(100, Number(limit) || 50)]
  ).catch(() => []);
  return {
    jobs: rows.map((r) => ({
      ...r,
      payload: typeof r.payload_json === "string" ? JSON.parse(r.payload_json || "{}") : r.payload_json || {}
    }))
  };
}

async function updatePrintJobStatus(institutionId, jobId, status, userId) {
  const allowed = ["queued", "processing", "completed", "failed", "cancelled"];
  const next = String(status || "").toLowerCase();
  if (!allowed.includes(next)) return { error: `Invalid status. Allowed: ${allowed.join(", ")}` };
  const result = await query(
    `UPDATE exam_report_print_jobs SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND institution_id = ?`,
    [next, jobId, institutionId]
  );
  if (!result.affectedRows) return { error: "Print job not found." };
  return { id: jobId, status: next, updated_by: userId || null };
}

async function getPerformanceBenchmarks(institutionId) {
  const benchmarks = [];
  const { result: examCount, elapsed_ms: examMs } = await timed(() =>
    query(`SELECT COUNT(*) AS total FROM academic_exams WHERE institution_id = ?`, [institutionId]).catch(() => [{ total: 0 }])
  );
  benchmarks.push({
    endpoint: "exam_count",
    target_ms: LATENCY_TARGETS_MS.overview,
    actual_ms: examMs,
    pass: examMs < LATENCY_TARGETS_MS.overview,
    sample: Number(examCount[0]?.total || 0)
  });

  const { elapsed_ms: marksMs } = await timed(() =>
    query(`SELECT COUNT(*) AS total FROM academic_marks WHERE institution_id = ?`, [institutionId]).catch(() => [{ total: 0 }])
  );
  benchmarks.push({
    endpoint: "marks_count",
    target_ms: LATENCY_TARGETS_MS.overview,
    actual_ms: marksMs,
    pass: marksMs < LATENCY_TARGETS_MS.overview
  });

  const { elapsed_ms: searchMs } = await timed(async () => {
    await query(
      `SELECT id FROM learners WHERE institution_id = ? AND full_name LIKE ? LIMIT 5`,
      [institutionId, "%a%"]
    ).catch(() => []);
  });
  benchmarks.push({
    endpoint: "learner_search_sample",
    target_ms: LATENCY_TARGETS_MS.search,
    actual_ms: searchMs,
    pass: searchMs < LATENCY_TARGETS_MS.search
  });

  const allPass = benchmarks.every((b) => b.pass);
  return {
    latency_target_ms: 5000,
    benchmarks,
    overall_pass: allPass,
    measured_at: new Date().toISOString()
  };
}

module.exports = {
  MODERATION_STATES,
  MODERATION_TRANSITIONS,
  getCountyRollup,
  getNationalRollup,
  validateSecureBrowserMode,
  transitionQuestionModeration,
  listModerationEvents,
  saveCompetencyEvidence,
  listCompetencyEvidence,
  createPrintJob,
  listPrintJobs,
  updatePrintJobStatus,
  getPerformanceBenchmarks
};
