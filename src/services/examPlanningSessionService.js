"use strict";

const crypto = require("crypto");

const SESSION_STATUSES = ["Draft", "Planned", "Approved", "Published", "Active", "Closed", "Archived"];
const STATUS_TRANSITIONS = {
  Draft: ["Planned", "Archived"],
  Planned: ["Approved", "Draft", "Archived"],
  Approved: ["Published", "Planned", "Archived"],
  Published: ["Active", "Approved", "Archived"],
  Active: ["Closed", "Published"],
  Closed: ["Archived", "Active"],
  Archived: ["Draft"]
};

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
}

function normalizeStatus(status) {
  const s = clean(status);
  if (!s) return "Draft";
  const match = SESSION_STATUSES.find((x) => x.toLowerCase() === s.toLowerCase());
  return match || "Draft";
}

function parseJson(val, fallback = null) {
  if (val == null) return fallback;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch (_) {
    return fallback;
  }
}

function sessionCodeFromName(name) {
  const base = clean(name).replace(/\s+/g, "-").slice(0, 24).toUpperCase() || "SESS";
  return `${base}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

async function fetchJunctions(query, institutionId, sessionId) {
  const [grades, streams, learningAreas] = await Promise.all([
    query(`SELECT grade FROM exam_session_grades WHERE institution_id=? AND session_id=? ORDER BY grade`, [institutionId, sessionId]).catch(() => []),
    query(`SELECT stream FROM exam_session_streams WHERE institution_id=? AND session_id=? ORDER BY stream`, [institutionId, sessionId]).catch(() => []),
    query(`SELECT learning_area FROM exam_session_learning_areas WHERE institution_id=? AND session_id=? ORDER BY learning_area`, [institutionId, sessionId]).catch(() => [])
  ]);
  return {
    grades: grades.map((r) => r.grade),
    streams: streams.map((r) => r.stream),
    learning_areas: learningAreas.map((r) => r.learning_area)
  };
}

async function syncJunctions(query, institutionId, sessionId, body = {}) {
  const grades = Array.isArray(body.grades) ? body.grades : parseJson(body.grades_json, []);
  const streams = Array.isArray(body.streams) ? body.streams : parseJson(body.streams_json, []);
  const learningAreas = Array.isArray(body.learning_areas) ? body.learning_areas : parseJson(body.learning_areas_json, []);

  await query(`DELETE FROM exam_session_grades WHERE institution_id=? AND session_id=?`, [institutionId, sessionId]).catch(() => {});
  await query(`DELETE FROM exam_session_streams WHERE institution_id=? AND session_id=?`, [institutionId, sessionId]).catch(() => {});
  await query(`DELETE FROM exam_session_learning_areas WHERE institution_id=? AND session_id=?`, [institutionId, sessionId]).catch(() => {});

  for (const grade of grades.map(clean).filter(Boolean)) {
    await query(
      `INSERT INTO exam_session_grades (institution_id, session_id, grade) VALUES (?,?,?)`,
      [institutionId, sessionId, grade]
    );
  }
  for (const stream of streams.map(clean).filter(Boolean)) {
    await query(
      `INSERT INTO exam_session_streams (institution_id, session_id, stream) VALUES (?,?,?)`,
      [institutionId, sessionId, stream]
    );
  }
  for (const la of learningAreas.map(clean).filter(Boolean)) {
    await query(
      `INSERT INTO exam_session_learning_areas (institution_id, session_id, learning_area) VALUES (?,?,?)`,
      [institutionId, sessionId, la]
    );
  }

  await query(
    `UPDATE exam_sessions SET grades_json=?, streams_json=?, learning_areas_json=? WHERE id=? AND institution_id=?`,
    [
      JSON.stringify(grades.map(clean).filter(Boolean)),
      JSON.stringify(streams.map(clean).filter(Boolean)),
      JSON.stringify(learningAreas.map(clean).filter(Boolean)),
      sessionId,
      institutionId
    ]
  );
}

async function enrichSession(query, row) {
  if (!row) return null;
  const junctions = await fetchJunctions(query, row.institution_id, row.id);
  return {
    ...row,
    grades_json: parseJson(row.grades_json, junctions.grades),
    streams_json: parseJson(row.streams_json, junctions.streams),
    learning_areas_json: parseJson(row.learning_areas_json, junctions.learning_areas),
    grades: junctions.grades,
    streams: junctions.streams,
    learning_areas: junctions.learning_areas,
    status: normalizeStatus(row.status)
  };
}

async function listSessions(query, institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT * FROM exam_sessions WHERE institution_id=?`;
  if (filters.status) {
    sql += ` AND LOWER(status)=LOWER(?)`;
    params.push(clean(filters.status));
  }
  if (filters.min_status) {
    const order = SESSION_STATUSES.map((s) => s.toLowerCase());
    const idx = order.indexOf(clean(filters.min_status).toLowerCase());
    if (idx >= 0) {
      const allowed = SESSION_STATUSES.slice(idx).map((s) => s.toLowerCase());
      sql += ` AND LOWER(status) IN (${allowed.map(() => "?").join(",")})`;
      params.push(...allowed);
    }
  }
  sql += ` ORDER BY created_at DESC LIMIT 200`;
  const rows = await query(sql, params).catch(() => []);
  const out = [];
  for (const row of rows) {
    out.push(await enrichSession(query, row));
  }
  return out;
}

async function getSession(query, institutionId, sessionId) {
  const rows = await query(
    `SELECT * FROM exam_sessions WHERE id=? AND institution_id=? LIMIT 1`,
    [sessionId, institutionId]
  ).catch(() => []);
  return enrichSession(query, rows[0]);
}

async function createSession(query, institutionId, body, userId) {
  const sessionName = clean(body.session_name) || clean(body.examination_name) || "New Examination Session";
  const sessionCode = clean(body.session_code) || sessionCodeFromName(sessionName);
  const result = await query(
    `INSERT INTO exam_sessions (
      institution_id, session_name, session_code, examination_name, examination_type,
      session_type, academic_year, term, start_date, end_date, window_start, window_end,
      total_marks, examination_weight, cbc_flag, status, registration_status,
      grades_json, streams_json, learning_areas_json, policy_json, created_by
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId,
      sessionName,
      sessionCode,
      clean(body.examination_name) || sessionName,
      clean(body.examination_type) || clean(body.session_type) || "summative",
      clean(body.session_type) || "summative",
      clean(body.academic_year),
      clean(body.term),
      body.start_date || null,
      body.end_date || null,
      body.window_start || null,
      body.window_end || null,
      body.total_marks != null ? Number(body.total_marks) : null,
      body.examination_weight != null ? Number(body.examination_weight) : null,
      body.cbc_flag ? 1 : 0,
      normalizeStatus(body.status || "Draft"),
      clean(body.registration_status) || "Closed",
      body.grades_json ? JSON.stringify(body.grades_json) : null,
      body.streams_json ? JSON.stringify(body.streams_json) : null,
      body.learning_areas_json ? JSON.stringify(body.learning_areas_json) : null,
      body.policy_json ? JSON.stringify(body.policy_json) : null,
      userId || null
    ]
  );
  await syncJunctions(query, institutionId, result.insertId, body);
  return getSession(query, institutionId, result.insertId);
}

async function updateSession(query, institutionId, sessionId, body) {
  const existing = await getSession(query, institutionId, sessionId);
  if (!existing) return null;

  await query(
    `UPDATE exam_sessions SET
      session_name=?, session_code=?, examination_name=?, examination_type=?,
      session_type=?, academic_year=?, term=?, start_date=?, end_date=?,
      window_start=?, window_end=?, total_marks=?, examination_weight=?, cbc_flag=?,
      status=?, registration_status=?, policy_json=?
     WHERE id=? AND institution_id=?`,
    [
      clean(body.session_name) || existing.session_name,
      clean(body.session_code) || existing.session_code,
      clean(body.examination_name) || existing.examination_name,
      clean(body.examination_type) || existing.examination_type,
      clean(body.session_type) || existing.session_type,
      clean(body.academic_year) || existing.academic_year,
      clean(body.term) || existing.term,
      body.start_date !== undefined ? body.start_date : existing.start_date,
      body.end_date !== undefined ? body.end_date : existing.end_date,
      body.window_start !== undefined ? body.window_start : existing.window_start,
      body.window_end !== undefined ? body.window_end : existing.window_end,
      body.total_marks !== undefined ? Number(body.total_marks) : existing.total_marks,
      body.examination_weight !== undefined ? Number(body.examination_weight) : existing.examination_weight,
      body.cbc_flag !== undefined ? (body.cbc_flag ? 1 : 0) : existing.cbc_flag,
      body.status ? normalizeStatus(body.status) : existing.status,
      body.registration_status !== undefined ? clean(body.registration_status) : existing.registration_status,
      body.policy_json ? JSON.stringify(body.policy_json) : existing.policy_json,
      sessionId,
      institutionId
    ]
  );

  if (body.grades || body.streams || body.learning_areas || body.grades_json || body.streams_json || body.learning_areas_json) {
    await syncJunctions(query, institutionId, sessionId, body);
  }
  return getSession(query, institutionId, sessionId);
}

async function deleteSession(query, institutionId, sessionId) {
  await query(`DELETE FROM exam_session_grades WHERE institution_id=? AND session_id=?`, [institutionId, sessionId]).catch(() => {});
  await query(`DELETE FROM exam_session_streams WHERE institution_id=? AND session_id=?`, [institutionId, sessionId]).catch(() => {});
  await query(`DELETE FROM exam_session_learning_areas WHERE institution_id=? AND session_id=?`, [institutionId, sessionId]).catch(() => {});
  await query(`DELETE FROM exam_sessions WHERE id=? AND institution_id=?`, [sessionId, institutionId]);
  return { deleted: true };
}

async function transitionStatus(query, institutionId, sessionId, targetStatus, userId) {
  const session = await getSession(query, institutionId, sessionId);
  if (!session) return { error: "Session not found.", status: 404 };
  const current = normalizeStatus(session.status);
  const target = normalizeStatus(targetStatus);
  const allowed = STATUS_TRANSITIONS[current] || [];
  if (!allowed.includes(target)) {
    return { error: `Cannot transition from ${current} to ${target}.`, status: 400 };
  }
  await query(
    `UPDATE exam_sessions SET status=? WHERE id=? AND institution_id=?`,
    [target, sessionId, institutionId]
  );
  if (target === "Published" || target === "Approved") {
    await query(
      `INSERT INTO exam_registration_sessions (institution_id, session_id, registration_status)
       VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE registration_status=VALUES(registration_status), updated_at=NOW()`,
      [institutionId, sessionId, target === "Published" ? "Published" : "Closed"]
    ).catch(() => {});
  }
  return { session: await getSession(query, institutionId, sessionId), transitioned_by: userId };
}

module.exports = {
  SESSION_STATUSES,
  STATUS_TRANSITIONS,
  normalizeStatus,
  listSessions,
  getSession,
  createSession,
  updateSession,
  deleteSession,
  transitionStatus,
  syncJunctions,
  enrichSession
};
