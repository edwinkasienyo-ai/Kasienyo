"use strict";

const crypto = require("crypto");
const { getSession } = require("./examPlanningSessionService");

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

async function inheritSessionContext(query, institutionId, sessionId, body = {}) {
  const session = await getSession(query, institutionId, sessionId);
  if (!session) return { error: "Session not found.", status: 404 };
  return {
    session,
    context: {
      session_id: sessionId,
      academic_year: session.academic_year,
      term: session.term,
      grades: session.grades,
      streams: session.streams,
      learning_areas: session.learning_areas,
      examination_name: session.examination_name || session.session_name,
      examination_type: session.examination_type || session.session_type,
      total_marks: session.total_marks,
      examination_weight: session.examination_weight,
      cbc_flag: session.cbc_flag
    },
    merged: {
      ...body,
      session_id: sessionId,
      academic_year: body.academic_year || session.academic_year,
      term: body.term || session.term,
      grade: body.grade || (session.grades?.[0] || null),
      learning_area: body.learning_area || (session.learning_areas?.[0] || null)
    }
  };
}

async function listAssessmentFactory(query, institutionId, sessionId) {
  const params = [institutionId];
  let sql = `SELECT * FROM assessment_factory WHERE institution_id=?`;
  if (sessionId) {
    sql += ` AND session_id=?`;
    params.push(sessionId);
  }
  sql += ` ORDER BY created_at DESC LIMIT 100`;
  return query(sql, params).catch(() => []);
}

async function upsertAssessmentFactory(query, institutionId, body, userId) {
  const sessionId = body.session_id ? Number(body.session_id) : null;
  if (sessionId) {
    const inherited = await inheritSessionContext(query, institutionId, sessionId, body);
    if (inherited.error) return inherited;
    body = inherited.merged;
  }
  const code = clean(body.factory_code) || `AF-${Date.now().toString(36).toUpperCase()}`;
  const existing = await query(
    `SELECT id FROM assessment_factory WHERE institution_id=? AND factory_code=? LIMIT 1`,
    [institutionId, code]
  ).catch(() => []);

  if (existing[0]) {
    await query(
      `UPDATE assessment_factory SET title=?, session_id=?, grade=?, learning_area=?, status=?, config_json=?, kpi_json=?, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [
        clean(body.title) || "Assessment Factory",
        sessionId,
        clean(body.grade),
        clean(body.learning_area),
        clean(body.status) || "draft",
        body.config_json ? JSON.stringify(body.config_json) : null,
        body.kpi_json ? JSON.stringify(body.kpi_json) : null,
        existing[0].id,
        institutionId
      ]
    );
    return { id: existing[0].id, factory_code: code };
  }

  const result = await query(
    `INSERT INTO assessment_factory (institution_id, session_id, factory_code, title, grade, learning_area, artifact_count, status, config_json, kpi_json, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId,
      sessionId,
      code,
      clean(body.title) || "Assessment Factory",
      clean(body.grade),
      clean(body.learning_area),
      Number(body.artifact_count || 0),
      clean(body.status) || "draft",
      body.config_json ? JSON.stringify(body.config_json) : null,
      body.kpi_json ? JSON.stringify(body.kpi_json) : null,
      userId || null
    ]
  );
  return { id: result.insertId, factory_code: code };
}

async function validateBlueprint(query, institutionId, blueprintId, sessionId) {
  let bp = null;
  const assessRows = await query(
    `SELECT * FROM assessment_blueprints WHERE id=? AND institution_id=? LIMIT 1`,
    [blueprintId, institutionId]
  ).catch(() => []);
  if (assessRows[0]) {
    bp = assessRows[0];
  } else {
    const examRows = await query(
      `SELECT * FROM exam_blueprints WHERE id=? AND institution_id=? LIMIT 1`,
      [blueprintId, institutionId]
    ).catch(() => []);
    bp = examRows[0];
  }
  if (!bp) return { valid: false, errors: ["Blueprint not found."] };

  const errors = [];
  const mix = parseJson(bp.cognitive_mix_json, {});
  const total = Object.values(mix).reduce((s, v) => s + Number(v || 0), 0);
  if (total && Math.abs(total - 100) > 0.01) {
    errors.push("Cognitive mix must total 100%.");
  }
  if (!clean(bp.grade)) errors.push("Grade is required.");
  if (!clean(bp.learning_area)) errors.push("Learning area is required.");

  if (sessionId) {
    const inherited = await inheritSessionContext(query, institutionId, sessionId);
    if (!inherited.error) {
      const ctx = inherited.context;
      if (ctx.grades?.length && bp.grade && !ctx.grades.includes(bp.grade)) {
        errors.push(`Grade ${bp.grade} not in session scope.`);
      }
      if (ctx.learning_areas?.length && bp.learning_area && !ctx.learning_areas.includes(bp.learning_area)) {
        errors.push(`Learning area ${bp.learning_area} not in session scope.`);
      }
    }
  }

  const valid = errors.length === 0;
  await query(
    `UPDATE assessment_blueprints SET validation_status=?, validation_errors_json=? WHERE id=? AND institution_id=?`,
    [valid ? "valid" : "invalid", JSON.stringify(errors), blueprintId, institutionId]
  ).catch(() => {});

  return { valid, errors, cognitive_mix: mix, blueprint_id: blueprintId };
}

async function checkGenerationGate(query, institutionId, sessionId, blueprintId) {
  const gate = { ready: true, blockers: [] };

  const session = await getSession(query, institutionId, sessionId);
  if (!session) {
    gate.ready = false;
    gate.blockers.push("Examination session not found.");
    return gate;
  }
  const status = String(session.status || "").toLowerCase();
  if (!["approved", "published", "active"].includes(status)) {
    gate.ready = false;
    gate.blockers.push(`Session status must be Approved+ (current: ${session.status}).`);
  }

  const regCount = await query(
    `SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id=? AND session_id=?`,
    [institutionId, sessionId]
  ).catch(() => [{ c: 0 }]);
  if (Number(regCount[0]?.c || 0) === 0) {
    gate.ready = false;
    gate.blockers.push("No registered candidates for session.");
  }

  if (blueprintId) {
    const bpCheck = await validateBlueprint(query, institutionId, blueprintId, sessionId);
    if (!bpCheck.valid) {
      gate.ready = false;
      gate.blockers.push(...(bpCheck.errors || ["Blueprint validation failed."]));
    }
  } else {
    gate.ready = false;
    gate.blockers.push("Blueprint required.");
  }

  return gate;
}

async function generateExamination(query, institutionId, body, userId) {
  const sessionId = Number(body.session_id || 0);
  const blueprintId = Number(body.blueprint_id || 0);
  if (!sessionId) return { error: "session_id required.", status: 400 };

  const gate = await checkGenerationGate(query, institutionId, sessionId, blueprintId);
  if (!gate.ready) {
    return { error: "Generation blocked.", blockers: gate.blockers, status: 422 };
  }

  const inherited = await inheritSessionContext(query, institutionId, sessionId, body);
  if (inherited.error) return inherited;
  const merged = inherited.merged;
  const ctx = inherited.context;

  let markingSchemeId = body.marking_scheme_id ? Number(body.marking_scheme_id) : null;
  if (!markingSchemeId) {
    const schemes = await query(
      `SELECT id FROM marking_schemes WHERE institution_id=? AND session_id=? AND status IN ('approved','draft') ORDER BY id DESC LIMIT 1`,
      [institutionId, sessionId]
    ).catch(() => []);
    markingSchemeId = schemes[0]?.id || null;
  }
  if (!markingSchemeId) {
    return { error: "Marking scheme required before generation.", status: 422 };
  }

  const serial = clean(body.serial_number) || `EX-${new Date().getFullYear()}-${clean(merged.grade).replace(/\s+/g, "").slice(0, 6).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  const title = clean(body.title) || `${ctx.examination_name} — ${clean(merged.learning_area)}`;

  const result = await query(
    `INSERT INTO generated_examinations
     (institution_id, session_id, blueprint_id, marking_scheme_id, serial_number, title, grade, learning_area, generation_status, approval_chain_json, content_json, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      institutionId,
      sessionId,
      blueprintId || null,
      markingSchemeId,
      serial,
      title,
      clean(merged.grade),
      clean(merged.learning_area),
      "draft",
      JSON.stringify(body.approval_chain || defaultApprovalChain()),
      body.content_json ? JSON.stringify(body.content_json) : null,
      userId || null
    ]
  );

  await query(
    `INSERT INTO exam_serial_numbers (institution_id, session_id, generated_examination_id, serial_number, grade, learning_area)
     VALUES (?,?,?,?,?,?)`,
    [institutionId, sessionId, result.insertId, serial, clean(merged.grade), clean(merged.learning_area)]
  ).catch(() => {});

  const qrPayload = Buffer.from(JSON.stringify({
    type: "IMIS_EXAM_QR_V1",
    generated_examination_id: result.insertId,
    serial,
    session_id: sessionId,
    institution_id: institutionId
  })).toString("base64url");

  await query(
    `INSERT INTO exam_qr_codes (institution_id, session_id, generated_examination_id, serial_number, qr_payload, watermark)
     VALUES (?,?,?,?,?,?)`,
    [institutionId, sessionId, result.insertId, serial, qrPayload, clean(body.watermark) || "DRAFT"]
  ).catch(() => {});

  return {
    id: result.insertId,
    serial_number: serial,
    session_id: sessionId,
    academic_year: ctx.academic_year,
    term: ctx.term,
    grade: merged.grade,
    learning_area: merged.learning_area,
    qr_payload: qrPayload,
    gate
  };
}

function defaultApprovalChain() {
  return [
    { role: "teacher", status: "pending", order: 1 },
    { role: "hod", status: "pending", order: 2 },
    { role: "deputy", status: "pending", order: 3 },
    { role: "principal", status: "pending", order: 4 }
  ];
}

async function publishExamination(query, institutionId, generatedId, body, userRole) {
  const rows = await query(
    `SELECT * FROM generated_examinations WHERE id=? AND institution_id=? LIMIT 1`,
    [generatedId, institutionId]
  ).catch(() => []);
  const exam = rows[0];
  if (!exam) return { error: "Generated examination not found.", status: 404 };

  if (!exam.session_id || !exam.blueprint_id || !exam.marking_scheme_id) {
    return {
      error: "Publish blocked: session, blueprint, and marking scheme required.",
      status: 422
    };
  }

  const role = String(userRole || "").toLowerCase();
  if (!["principal", "head_of_institution", "admin", "super_system_developer", "system_developer", "deputy_principal"].includes(role.replace(/\s+/g, "_"))) {
    return { error: "Principal or Deputy approval required to publish.", status: 403 };
  }

  await query(
    `UPDATE generated_examinations SET generation_status='published', approval_chain_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
    [JSON.stringify(body.approval_chain || defaultApprovalChain().map((s) => ({ ...s, status: "approved" }))), generatedId, institutionId]
  );

  return { id: generatedId, status: "published" };
}

async function getFactoryKpis(query, institutionId, sessionId) {
  const params = [institutionId];
  let clause = "";
  if (sessionId) {
    clause = " AND session_id=?";
    params.push(sessionId);
  }
  const [factories, blueprints, generated, schemes] = await Promise.all([
    query(`SELECT COUNT(*) AS c FROM assessment_factory WHERE institution_id=?${clause}`, params).catch(() => [{ c: 0 }]),
    query(`SELECT COUNT(*) AS c FROM assessment_blueprints WHERE institution_id=?${clause}`, params).catch(() => [{ c: 0 }]),
    query(`SELECT COUNT(*) AS c FROM generated_examinations WHERE institution_id=?${clause}`, params).catch(() => [{ c: 0 }]),
    query(`SELECT COUNT(*) AS c FROM marking_schemes WHERE institution_id=?${clause}`, params).catch(() => [{ c: 0 }])
  ]);
  return {
    factories: Number(factories[0]?.c || 0),
    blueprints: Number(blueprints[0]?.c || 0),
    generated: Number(generated[0]?.c || 0),
    marking_schemes: Number(schemes[0]?.c || 0)
  };
}

module.exports = {
  inheritSessionContext,
  listAssessmentFactory,
  upsertAssessmentFactory,
  validateBlueprint,
  checkGenerationGate,
  generateExamination,
  publishExamination,
  getFactoryKpis,
  defaultApprovalChain
};
