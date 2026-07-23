"use strict";

const { query } = require("../config/db");
const { getTableColumns, filterRowByTableColumns } = require("../utils/tableColumns");

const BATCH_STATUSES = ["draft", "entered", "validated", "moderated", "verified", "processed", "released", "archived"];

const BATCH_TRANSITIONS = {
  draft: ["entered"],
  entered: ["validated", "draft"],
  validated: ["moderated", "entered"],
  moderated: ["verified", "validated"],
  verified: ["processed", "moderated"],
  processed: ["released", "verified"],
  released: ["archived", "processed"],
  archived: ["released"]
};

const MARK_WORKFLOW_STATUSES = ["entered", "validated", "moderated", "verified", "processed", "released"];

function cleanValue(v) {
  return String(v ?? "").trim();
}

function canTransitionBatch(from, to) {
  const allowed = BATCH_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

async function listBatches(institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_results_batches WHERE institution_id = ?`;
  if (filters.grade) {
    sql += ` AND grade = ?`;
    params.push(cleanValue(filters.grade));
  }
  if (filters.workflow_status) {
    sql += ` AND workflow_status = ?`;
    params.push(cleanValue(filters.workflow_status));
  }
  sql += ` ORDER BY updated_at DESC, id DESC LIMIT 200`;
  return query(sql, params).catch(() => []);
}

async function getBatch(institutionId, batchId) {
  const rows = await query(
    `SELECT * FROM exam_results_batches WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  return rows[0] || null;
}

async function getBatchEvents(institutionId, batchId) {
  return query(
    `SELECT * FROM exam_results_batch_events WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 100`,
    [institutionId, batchId]
  ).catch(() => []);
}

async function getBatchMarks(institutionId, batchId) {
  return query(
    `SELECT m.* FROM academic_marks m
     INNER JOIN exam_results_batch_marks bm ON bm.mark_id = m.id
     WHERE bm.institution_id = ? AND bm.batch_id = ? AND m.institution_id = ?
     ORDER BY m.learner_name ASC`,
    [institutionId, batchId, institutionId]
  ).catch(() => []);
}

async function recordBatchEvent(institutionId, batchId, event) {
  const row = await filterRowByTableColumns("exam_results_batch_events", {
    institution_id: institutionId,
    batch_id: batchId,
    from_status: event.from_status || null,
    to_status: event.to_status || null,
    action: event.action || null,
    actor_user_id: event.actor_user_id || null,
    actor_role: event.actor_role || null,
    remarks: event.remarks || null,
    details_json: event.details_json ? JSON.stringify(event.details_json) : null
  });
  const cols = Object.keys(row);
  await query(
    `INSERT INTO exam_results_batch_events (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(row)
  );
}

async function updateBatchStatus(institutionId, batchId, toStatus, patch = {}) {
  const sets = ["workflow_status = ?", "updated_at = NOW()"];
  const vals = [toStatus];
  const timeFields = {
    validated: "validated_at",
    moderated: "moderated_at",
    verified: "verified_at",
    processed: "processed_at",
    released: "released_at"
  };
  const byFields = {
    validated: "validated_by_user_id",
    moderated: "moderated_by_user_id",
    verified: "verified_by_user_id",
    processed: "processed_by_user_id",
    released: "released_by_user_id"
  };
  if (timeFields[toStatus] && patch.actor_user_id) {
    sets.push(`${timeFields[toStatus]} = NOW()`);
    sets.push(`${byFields[toStatus]} = ?`);
    vals.push(patch.actor_user_id);
  }
  Object.entries(patch).forEach(([k, v]) => {
    if (["actor_user_id", "remarks"].includes(k)) return;
    if (k === "summary_json") {
      sets.push("summary_json = ?");
      vals.push(JSON.stringify(v));
    } else if (k === "marks_count" || k === "mean_percentage" || k === "integrity_passed") {
      sets.push(`${k} = ?`);
      vals.push(v);
    }
  });
  vals.push(institutionId, batchId);
  await query(`UPDATE exam_results_batches SET ${sets.join(", ")} WHERE institution_id = ? AND id = ?`, vals);
}

async function syncMarkWorkflowStatus(institutionId, batchId, status) {
  const cols = await getTableColumns("academic_marks");
  if (!cols.has("workflow_status")) return;
  await query(
    `UPDATE academic_marks m
     INNER JOIN exam_results_batch_marks bm ON bm.mark_id = m.id
     SET m.workflow_status = ?, m.updated_at = NOW()
     WHERE bm.institution_id = ? AND bm.batch_id = ? AND m.institution_id = ?`,
    [status, institutionId, batchId, institutionId]
  ).catch(() => {});
  if (cols.has("workflow_locked") && ["processed", "released", "archived"].includes(status)) {
    await query(
      `UPDATE academic_marks m
       INNER JOIN exam_results_batch_marks bm ON bm.mark_id = m.id
       SET m.workflow_locked = 1
       WHERE bm.institution_id = ? AND bm.batch_id = ? AND m.institution_id = ?`,
      [institutionId, batchId, institutionId]
    ).catch(() => {});
  }
}

function validateMarksIntegrity(marks = []) {
  const issues = [];
  const seen = new Set();
  marks.forEach((m) => {
    const key = `${m.learner_id}|${m.subject}|${m.exam_type}`;
    if (seen.has(key)) issues.push(`Duplicate mark: learner ${m.learner_id} · ${m.subject}`);
    seen.add(key);
    const markVal = Number(m.marks);
    const pct = Number(m.percentage);
    if (!Number.isFinite(markVal) || markVal < 0) issues.push(`Invalid marks for ${m.learner_name || m.learner_id}`);
    if (Number.isFinite(pct) && (pct < 0 || pct > 100)) issues.push(`Outlier percentage for ${m.learner_name || m.learner_id}`);
    if (!cleanValue(m.learner_id) || !cleanValue(m.subject)) issues.push(`Missing learner/subject on mark #${m.id}`);
  });
  if (!marks.length) issues.push("No marks in batch.");
  return { passed: issues.length === 0, issues };
}

async function createBatch(institutionId, userId, criteria = {}) {
  const grade = cleanValue(criteria.grade);
  const stream = cleanValue(criteria.stream);
  const subject = cleanValue(criteria.subject);
  const examType = cleanValue(criteria.exam_type);
  const term = cleanValue(criteria.term);
  const year = Number(criteria.year) || new Date().getFullYear();
  const params = [institutionId];
  let where = `institution_id = ?`;
  if (grade) {
    where += ` AND grade = ?`;
    params.push(grade);
  }
  if (stream) {
    where += ` AND stream = ?`;
    params.push(stream);
  }
  if (subject) {
    where += ` AND subject = ?`;
    params.push(subject);
  }
  if (examType) {
    where += ` AND exam_type = ?`;
    params.push(examType);
  }
  if (term) {
    where += ` AND term = ?`;
    params.push(term);
  }
  if (year) {
    where += ` AND year = ?`;
    params.push(year);
  }
  const markRows = await query(`SELECT id FROM academic_marks WHERE ${where}`, params).catch(() => []);
  if (!markRows.length) {
    const err = new Error("No marks found for the selected criteria.");
    err.status = 404;
    throw err;
  }
  const title =
    cleanValue(criteria.title) ||
    [examType || "Assessment", subject || "All subjects", grade || "All grades", term, year].filter(Boolean).join(" · ");
  const batchRow = await filterRowByTableColumns("exam_results_batches", {
    institution_id: institutionId,
    title,
    grade: grade || null,
    stream: stream || null,
    subject: subject || null,
    exam_type: examType || null,
    term: term || null,
    year,
    workflow_status: "entered",
    marks_count: markRows.length,
    created_by_user_id: userId || null
  });
  const cols = Object.keys(batchRow);
  const ins = await query(
    `INSERT INTO exam_results_batches (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(batchRow)
  );
  const batchId = Number(ins.insertId);
  for (const m of markRows) {
    const link = await filterRowByTableColumns("exam_results_batch_marks", {
      institution_id: institutionId,
      batch_id: batchId,
      mark_id: m.id
    });
    const lcols = Object.keys(link);
    await query(
      `INSERT IGNORE INTO exam_results_batch_marks (${lcols.join(", ")}) VALUES (${lcols.map(() => "?").join(", ")})`,
      Object.values(link)
    );
  }
  await syncMarkWorkflowStatus(institutionId, batchId, "entered");
  await recordBatchEvent(institutionId, batchId, {
    from_status: "draft",
    to_status: "entered",
    action: "CREATE_BATCH",
    actor_user_id: userId,
    remarks: `Linked ${markRows.length} marks`,
    details_json: { criteria, marks_count: markRows.length }
  });
  return getBatch(institutionId, batchId);
}

async function advanceBatch(institutionId, batchId, action, user = {}, opts = {}) {
  const batch = await getBatch(institutionId, batchId);
  if (!batch) {
    const err = new Error("Results batch not found.");
    err.status = 404;
    throw err;
  }
  const from = cleanValue(batch.workflow_status) || "entered";
  const actionMap = {
    validate: { to: "validated", required: "entered" },
    moderate: { to: "moderated", required: "validated" },
    verify: { to: "verified", required: "moderated" },
    process: { to: "processed", required: "verified" },
    release: { to: "released", required: "processed" },
    archive: { to: "archived", required: "released" }
  };
  const step = actionMap[action];
  if (!step) {
    const err = new Error(`Unknown workflow action: ${action}`);
    err.status = 400;
    throw err;
  }
  if (from !== step.required) {
    const err = new Error(`Batch must be in '${step.required}' status before ${action}. Current: ${from}`);
    err.status = 422;
    err.gate = { from, required: step.required, action };
    throw err;
  }
  if (!canTransitionBatch(from, step.to)) {
    const err = new Error(`Invalid transition ${from} → ${step.to}`);
    err.status = 422;
    throw err;
  }
  const marks = await getBatchMarks(institutionId, batchId);
  let integrity = { passed: true, issues: [] };
  if (action === "validate" || action === "process" || action === "release") {
    integrity = validateMarksIntegrity(marks);
    if (!integrity.passed && !opts.force) {
      const err = new Error("Marks validation failed.");
      err.status = 422;
      err.integrity = integrity;
      throw err;
    }
  }
  const patch = { actor_user_id: user.id || null };
  if (action === "process") {
    const mean =
      marks.length > 0
        ? Number(
            (
              marks.reduce((s, m) => s + Number(m.percentage != null ? m.percentage : m.marks || 0), 0) / marks.length
            ).toFixed(2)
          )
        : 0;
    patch.summary_json = {
      mean_percentage: mean,
      marks_count: marks.length,
      processed_at: new Date().toISOString()
    };
    patch.mean_percentage = mean;
    patch.marks_count = marks.length;
    patch.integrity_passed = integrity.passed ? 1 : 0;
  }
  await updateBatchStatus(institutionId, batchId, step.to, patch);
  await syncMarkWorkflowStatus(institutionId, batchId, step.to);
  await recordBatchEvent(institutionId, batchId, {
    from_status: from,
    to_status: step.to,
    action: action.toUpperCase(),
    actor_user_id: user.id,
    actor_role: user.role,
    remarks: opts.remarks || null,
    details_json: { integrity }
  });
  return {
    batch: await getBatch(institutionId, batchId),
    integrity,
    marks_count: marks.length
  };
}

async function getWorkflowSummary(institutionId) {
  const rows = await query(
    `SELECT workflow_status, COUNT(*) AS total FROM exam_results_batches WHERE institution_id = ? GROUP BY workflow_status`,
    [institutionId]
  ).catch(() => []);
  const byStatus = Object.fromEntries(rows.map((r) => [r.workflow_status, Number(r.total)]));
  return {
    batches_total: rows.reduce((s, r) => s + Number(r.total), 0),
    pending_validation: Number(byStatus.entered || 0),
    pending_moderation: Number(byStatus.validated || 0),
    pending_verification: Number(byStatus.moderated || 0),
    pending_processing: Number(byStatus.verified || 0),
    pending_release: Number(byStatus.processed || 0),
    released: Number(byStatus.released || 0)
  };
}

module.exports = {
  BATCH_STATUSES,
  BATCH_TRANSITIONS,
  MARK_WORKFLOW_STATUSES,
  listBatches,
  getBatch,
  getBatchEvents,
  getBatchMarks,
  createBatch,
  advanceBatch,
  validateMarksIntegrity,
  getWorkflowSummary,
  canTransitionBatch
};
