"use strict";

const crypto = require("crypto");
const { getSession, listSessions } = require("./examPlanningSessionService");

function clean(v) {
  if (v == null) return "";
  return String(v).trim();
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

async function ensureRegistrationSessionRow(query, institutionId, sessionId) {
  await query(
    `INSERT INTO exam_registration_sessions (institution_id, session_id, registration_status)
     VALUES (?,?,?)
     ON DUPLICATE KEY UPDATE updated_at=NOW()`,
    [institutionId, sessionId, "Closed"]
  ).catch(() => {});
}

async function listRegistrationSessions(query, institutionId) {
  const sessions = await listSessions(query, institutionId, { min_status: "Approved" });
  const regRows = await query(
    `SELECT * FROM exam_registration_sessions WHERE institution_id=?`,
    [institutionId]
  ).catch(() => []);
  const regMap = new Map(regRows.map((r) => [Number(r.session_id), r]));
  return sessions.map((s) => {
    const reg = regMap.get(Number(s.id));
    return {
      ...s,
      registration_status: reg?.registration_status || s.registration_status || "Closed",
      registration_window_start: reg?.window_start || s.window_start,
      registration_window_end: reg?.window_end || s.window_end
    };
  });
}

async function setRegistrationWindow(query, institutionId, sessionId, action, userId) {
  await ensureRegistrationSessionRow(query, institutionId, sessionId);
  const statusMap = { open: "Open", close: "Closed", publish: "Published" };
  const regStatus = statusMap[clean(action).toLowerCase()] || "Closed";
  await query(
    `UPDATE exam_registration_sessions SET registration_status=?, opened_by=?, updated_at=NOW()
     WHERE institution_id=? AND session_id=?`,
    [regStatus, userId || null, institutionId, sessionId]
  );
  await query(
    `UPDATE exam_sessions SET registration_status=? WHERE id=? AND institution_id=?`,
    [regStatus, sessionId, institutionId]
  ).catch(() => {});
  return { session_id: sessionId, registration_status: regStatus };
}

async function fetchLearners(query, institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT id, full_name, admission_number, grade, form_name, stream, status, conduct_status
             FROM learners WHERE institution_id=? AND (status IS NULL OR status = '' OR LOWER(status) IN ('active', 'in session', 'in_session'))`;
  if (filters.grade) {
    sql += ` AND (grade=? OR form_name=?)`;
    params.push(clean(filters.grade), clean(filters.grade));
  }
  if (filters.stream) {
    sql += ` AND stream=?`;
    params.push(clean(filters.stream));
  }
  if (filters.learner_ids?.length) {
    sql += ` AND id IN (${filters.learner_ids.map(() => "?").join(",")})`;
    params.push(...filters.learner_ids.map(Number));
  }
  sql += ` ORDER BY grade, stream, full_name LIMIT 2000`;
  const rows = await query(sql, params).catch(() => []);
  return rows.map((r) => ({
    learner_id: r.id,
    learner_name: r.full_name,
    admission_number: r.admission_number,
    grade: r.grade || r.form_name,
    stream: r.stream,
    status: r.status,
    conduct_status: r.conduct_status
  }));
}

async function listRegisteredCandidates(query, institutionId, sessionId, filters = {}) {
  const params = [institutionId, sessionId];
  let sql = `SELECT * FROM exam_candidate_registrations WHERE institution_id=? AND session_id=?`;
  if (filters.grade) {
    sql += ` AND grade=?`;
    params.push(clean(filters.grade));
  }
  if (filters.stream) {
    sql += ` AND stream=?`;
    params.push(clean(filters.stream));
  }
  sql += ` ORDER BY learner_name LIMIT 2000`;
  return query(sql, params).catch(() => []);
}

async function registerCandidates(query, institutionId, body, userId) {
  const sessionId = Number(body.session_id || 0);
  if (!sessionId) return { error: "session_id required.", status: 400 };

  const session = await getSession(query, institutionId, sessionId);
  if (!session) return { error: "Examination session not found.", status: 404 };

  const mode = clean(body.mode) || "single";
  let learners = [];

  if (Array.isArray(body.learners) && body.learners.length) {
    learners = body.learners;
  } else if (body.learner_id) {
    learners = [{ learner_id: body.learner_id }];
  } else if (mode === "grade" && body.grade) {
    learners = await fetchLearners(query, institutionId, { grade: body.grade, stream: body.stream });
  } else if (mode === "stream" && body.stream) {
    learners = await fetchLearners(query, institutionId, { grade: body.grade, stream: body.stream });
  } else if (mode === "bulk" && body.grade) {
    learners = await fetchLearners(query, institutionId, { grade: body.grade, stream: body.stream });
  } else {
    return { error: "Provide learner_id, learners[], or mode with grade/stream.", status: 400 };
  }

  const registered = [];
  const skipped = [];

  for (const row of learners) {
    const learnerId = Number(row.learner_id || row.id || 0);
    if (!learnerId) continue;

    let learner = row;
    if (!learner.learner_name) {
      const lr = await query(
        `SELECT id, full_name, admission_number, grade, form_name, stream FROM learners WHERE id=? AND institution_id=? LIMIT 1`,
        [learnerId, institutionId]
      ).catch(() => []);
      if (!lr[0]) {
        skipped.push({ learner_id: learnerId, reason: "Learner not found." });
        continue;
      }
      learner = {
        learner_id: lr[0].id,
        learner_name: lr[0].full_name,
        admission_number: lr[0].admission_number,
        grade: lr[0].grade || lr[0].form_name,
        stream: lr[0].stream
      };
    }

    try {
      const result = await query(
        `INSERT INTO exam_candidate_registrations
         (institution_id, session_id, learner_id, admission_number, learner_name, grade, stream, registration_mode, status, registered_by)
         VALUES (?,?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           learner_name=VALUES(learner_name), grade=VALUES(grade), stream=VALUES(stream),
           status='registered', updated_at=NOW()`,
        [
          institutionId,
          sessionId,
          learnerId,
          clean(learner.admission_number),
          clean(learner.learner_name),
          clean(learner.grade),
          clean(learner.stream),
          mode,
          "registered",
          userId || null
        ]
      );
      registered.push({ id: result.insertId, learner_id: learnerId, learner_name: learner.learner_name });
    } catch (err) {
      skipped.push({ learner_id: learnerId, reason: err.message });
    }
  }

  return { session_id: sessionId, mode, registered_count: registered.length, registered, skipped };
}

async function assignSubjects(query, institutionId, body, userId) {
  const sessionId = Number(body.session_id || 0);
  const learningAreas = Array.isArray(body.learning_areas) ? body.learning_areas : [body.learning_area].filter(Boolean);
  const candidateIds = Array.isArray(body.candidate_registration_ids) ? body.candidate_registration_ids : [];
  const learnerIds = Array.isArray(body.learner_ids) ? body.learner_ids : [];

  if (!sessionId || !learningAreas.length) {
    return { error: "session_id and learning_area(s) required.", status: 400 };
  }

  const session = await getSession(query, institutionId, sessionId);
  const sessionLAs = session?.learning_areas || parseJson(session?.learning_areas_json, []);

  let candidates = [];
  if (candidateIds.length) {
    candidates = await query(
      `SELECT * FROM exam_candidate_registrations WHERE institution_id=? AND session_id=? AND id IN (${candidateIds.map(() => "?").join(",")})`,
      [institutionId, sessionId, ...candidateIds.map(Number)]
    ).catch(() => []);
  } else if (learnerIds.length) {
    candidates = await query(
      `SELECT * FROM exam_candidate_registrations WHERE institution_id=? AND session_id=? AND learner_id IN (${learnerIds.map(() => "?").join(",")})`,
      [institutionId, sessionId, ...learnerIds.map(Number)]
    ).catch(() => []);
  } else {
    candidates = await listRegisteredCandidates(query, institutionId, sessionId, body);
  }

  const assigned = [];
  const validation_errors = [];

  for (const cand of candidates) {
    for (const la of learningAreas.map(clean).filter(Boolean)) {
      let validation_message = null;
      if (sessionLAs.length && !sessionLAs.includes(la)) {
        validation_message = `${la} is not in session learning areas.`;
        validation_errors.push({ learner_id: cand.learner_id, learning_area: la, message: validation_message });
      }
      await query(
        `INSERT INTO exam_candidate_subjects
         (institution_id, session_id, candidate_registration_id, learner_id, learning_area, status, validation_message)
         VALUES (?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE status=VALUES(status), validation_message=VALUES(validation_message)`,
        [
          institutionId,
          sessionId,
          cand.id,
          cand.learner_id,
          la,
          validation_message ? "invalid" : "assigned",
          validation_message
        ]
      );
      assigned.push({ learner_id: cand.learner_id, learning_area: la, valid: !validation_message });
    }
  }

  return { session_id: sessionId, assigned_count: assigned.length, assigned, validation_errors };
}

async function listCandidateSubjects(query, institutionId, sessionId, filters = {}) {
  const params = [institutionId, sessionId];
  let sql = `SELECT cs.*, cr.learner_name, cr.admission_number, cr.grade, cr.stream
             FROM exam_candidate_subjects cs
             JOIN exam_candidate_registrations cr ON cr.id=cs.candidate_registration_id
             WHERE cs.institution_id=? AND cs.session_id=?`;
  if (filters.grade) {
    sql += ` AND cr.grade=?`;
    params.push(clean(filters.grade));
  }
  if (filters.learning_area) {
    sql += ` AND cs.learning_area=?`;
    params.push(clean(filters.learning_area));
  }
  sql += ` ORDER BY cr.learner_name, cs.learning_area LIMIT 2000`;
  return query(sql, params).catch(() => []);
}

async function verifyEligibility(query, institutionId, body, userId) {
  const sessionId = Number(body.session_id || 0);
  if (!sessionId) return { error: "session_id required.", status: 400 };

  const candidates = await listRegisteredCandidates(query, institutionId, sessionId, body);
  const subjects = await listCandidateSubjects(query, institutionId, sessionId, body);
  const subjectsByLearner = new Map();
  subjects.forEach((s) => {
    if (!subjectsByLearner.has(s.learner_id)) subjectsByLearner.set(s.learner_id, []);
    subjectsByLearner.get(s.learner_id).push(s);
  });

  const results = [];

  for (const cand of candidates) {
    const subs = subjectsByLearner.get(cand.learner_id) || [];
    const reasons = [];
    let status = "Eligible";

    if (!subs.length) {
      status = "Not Eligible";
      reasons.push("No learning areas assigned.");
    } else if (subs.some((s) => s.status === "invalid" || s.validation_message)) {
      status = "Provisionally Eligible";
      reasons.push("One or more learning areas failed validation.");
    }
    if (String(cand.conduct_status || "").toLowerCase() === "suspended") {
      status = "Not Eligible";
      reasons.push("Learner suspended.");
    }
    if (String(cand.conduct_status || "").toLowerCase() === "expelled") {
      status = "Not Eligible";
      reasons.push("Learner expelled.");
    }

    await query(
      `INSERT INTO exam_candidate_eligibility
       (institution_id, session_id, candidate_registration_id, learner_id, eligibility_status, reasons_json, verified_by, verified_at)
       VALUES (?,?,?,?,?,?,?,NOW())
       ON DUPLICATE KEY UPDATE eligibility_status=VALUES(eligibility_status), reasons_json=VALUES(reasons_json),
         verified_by=VALUES(verified_by), verified_at=NOW()`,
      [
        institutionId,
        sessionId,
        cand.id,
        cand.learner_id,
        status,
        JSON.stringify(reasons),
        userId || null
      ]
    );

    results.push({
      learner_id: cand.learner_id,
      learner_name: cand.learner_name,
      admission_number: cand.admission_number,
      grade: cand.grade,
      stream: cand.stream,
      eligibility_status: status,
      reasons
    });
  }

  return { session_id: sessionId, items: results, counts: summarizeEligibility(results) };
}

function summarizeEligibility(items) {
  const counts = { Eligible: 0, "Provisionally Eligible": 0, "Not Eligible": 0 };
  items.forEach((i) => {
    counts[i.eligibility_status] = (counts[i.eligibility_status] || 0) + 1;
  });
  return counts;
}

async function nextCandidateNumber(query, institutionId, sessionId, grade) {
  const year = new Date().getFullYear();
  const gradeCode = clean(grade).replace(/\s+/g, "").slice(0, 6).toUpperCase() || "G7";
  const rows = await query(
    `SELECT COUNT(*) AS c FROM exam_candidate_numbers WHERE institution_id=? AND session_id=?`,
    [institutionId, sessionId]
  ).catch(() => [{ c: 0 }]);
  const seq = Number(rows[0]?.c || 0) + 1;
  return `CN-${year}-${gradeCode}-${String(seq).padStart(5, "0")}`;
}

async function generateCandidateNumbers(query, institutionId, body, userId) {
  const sessionId = Number(body.session_id || 0);
  if (!sessionId) return { error: "session_id required.", status: 400 };

  const eligFilter = body.eligible_only !== false;
  let candidates = await listRegisteredCandidates(query, institutionId, sessionId, body);

  if (eligFilter) {
    const eligRows = await query(
      `SELECT learner_id, eligibility_status FROM exam_candidate_eligibility WHERE institution_id=? AND session_id=?`,
      [institutionId, sessionId]
    ).catch(() => []);
    const eligMap = new Map(eligRows.map((r) => [Number(r.learner_id), r.eligibility_status]));
    candidates = candidates.filter((c) => {
      const st = eligMap.get(Number(c.learner_id));
      return !st || st === "Eligible" || st === "Provisionally Eligible";
    });
  }

  const generated = [];
  for (const cand of candidates) {
    const existing = await query(
      `SELECT candidate_number FROM exam_candidate_numbers WHERE institution_id=? AND session_id=? AND learner_id=? LIMIT 1`,
      [institutionId, sessionId, cand.learner_id]
    ).catch(() => []);
    if (existing[0]) {
      generated.push({ learner_id: cand.learner_id, candidate_number: existing[0].candidate_number, existing: true });
      continue;
    }
    const num = await nextCandidateNumber(query, institutionId, sessionId, cand.grade);
    await query(
      `INSERT INTO exam_candidate_numbers (institution_id, session_id, candidate_registration_id, learner_id, candidate_number, generated_by)
       VALUES (?,?,?,?,?,?)`,
      [institutionId, sessionId, cand.id, cand.learner_id, num, userId || null]
    );
    const qrPayload = Buffer.from(JSON.stringify({
      type: "IMIS_CANDIDATE_QR_V1",
      institution_id: institutionId,
      session_id: sessionId,
      learner_id: cand.learner_id,
      candidate_number: num
    })).toString("base64url");
    await query(
      `INSERT INTO exam_candidate_qrcodes (institution_id, session_id, candidate_registration_id, learner_id, candidate_number, qr_payload, card_json)
       VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE candidate_number=VALUES(candidate_number), qr_payload=VALUES(qr_payload)`,
      [
        institutionId,
        sessionId,
        cand.id,
        cand.learner_id,
        num,
        qrPayload,
        JSON.stringify({ learner_name: cand.learner_name, grade: cand.grade, stream: cand.stream })
      ]
    );
    generated.push({ learner_id: cand.learner_id, learner_name: cand.learner_name, candidate_number: num, qr_payload: qrPayload });
  }

  return { session_id: sessionId, generated_count: generated.length, items: generated };
}

async function getRegistrationReport(query, institutionId, type, sessionId, filters = {}) {
  const sid = Number(sessionId || filters.session_id || 0);
  if (!sid) return { error: "session_id required.", status: 400 };

  if (type === "candidates") {
    return { type, items: await listRegisteredCandidates(query, institutionId, sid, filters) };
  }
  if (type === "subjects") {
    return { type, items: await listCandidateSubjects(query, institutionId, sid, filters) };
  }
  if (type === "eligibility") {
    const rows = await query(
      `SELECT e.*, cr.learner_name, cr.admission_number, cr.grade, cr.stream
       FROM exam_candidate_eligibility e
       JOIN exam_candidate_registrations cr ON cr.id=e.candidate_registration_id
       WHERE e.institution_id=? AND e.session_id=? ORDER BY cr.learner_name`,
      [institutionId, sid]
    ).catch(() => []);
    return { type, items: rows };
  }
  if (type === "numbers") {
    const rows = await query(
      `SELECT n.*, cr.learner_name, cr.admission_number, cr.grade, cr.stream, q.qr_payload
       FROM exam_candidate_numbers n
       JOIN exam_candidate_registrations cr ON cr.id=n.candidate_registration_id
       LEFT JOIN exam_candidate_qrcodes q ON q.learner_id=n.learner_id AND q.session_id=n.session_id
       WHERE n.institution_id=? AND n.session_id=? ORDER BY n.candidate_number`,
      [institutionId, sid]
    ).catch(() => []);
    return { type, items: rows };
  }
  return { error: "Unknown report type.", status: 400 };
}

async function getRegistrationAnalytics(query, institutionId, sessionId) {
  const sid = Number(sessionId || 0);
  const params = sid ? [institutionId, sid] : [institutionId];
  const sessionClause = sid ? " AND session_id=?" : "";

  const [regCount, subjectCount, eligCounts, numberCount] = await Promise.all([
    query(`SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id=?${sessionClause}`, params).catch(() => [{ c: 0 }]),
    query(`SELECT COUNT(*) AS c FROM exam_candidate_subjects WHERE institution_id=?${sessionClause}`, params).catch(() => [{ c: 0 }]),
    query(
      `SELECT eligibility_status, COUNT(*) AS c FROM exam_candidate_eligibility WHERE institution_id=?${sessionClause} GROUP BY eligibility_status`,
      params
    ).catch(() => []),
    query(`SELECT COUNT(*) AS c FROM exam_candidate_numbers WHERE institution_id=?${sessionClause}`, params).catch(() => [{ c: 0 }])
  ]);

  const eligibility = { Eligible: 0, "Provisionally Eligible": 0, "Not Eligible": 0 };
  eligCounts.forEach((r) => {
    eligibility[r.eligibility_status] = Number(r.c || 0);
  });

  const learnerTotal = await query(
    `SELECT COUNT(*) AS c FROM learners WHERE institution_id=? AND (is_active=1 OR is_active IS NULL)`,
    [institutionId]
  ).catch(() => [{ c: 0 }]);

  return {
    session_id: sid || null,
    kpis: {
      registered: Number(regCount[0]?.c || 0),
      subjects_assigned: Number(subjectCount[0]?.c || 0),
      candidate_numbers: Number(numberCount[0]?.c || 0),
      institution_learners: Number(learnerTotal[0]?.c || 0),
      eligibility
    }
  };
}

module.exports = {
  listRegistrationSessions,
  setRegistrationWindow,
  fetchLearners,
  listRegisteredCandidates,
  registerCandidates,
  assignSubjects,
  listCandidateSubjects,
  verifyEligibility,
  generateCandidateNumbers,
  getRegistrationReport,
  getRegistrationAnalytics
};
