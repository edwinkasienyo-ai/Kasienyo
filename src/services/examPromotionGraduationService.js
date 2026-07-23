"use strict";

const { query } = require("../config/db");
const { filterRowByTableColumns } = require("../utils/tableColumns");

function cleanValue(v) {
  return String(v ?? "").trim();
}

async function resolveLearnerId(institutionId, learnerRef) {
  const ref = cleanValue(learnerRef);
  if (!ref) return null;
  if (/^\d+$/.test(ref)) {
    const byId = await query(
      `SELECT id FROM learners WHERE institution_id = ? AND id = ? LIMIT 1`,
      [institutionId, Number(ref)]
    ).catch(() => []);
    if (byId[0]?.id) return Number(byId[0].id);
  }
  const byAdm = await query(
    `SELECT id FROM learners WHERE institution_id = ? AND (admission_number = ? OR assessment_number = ? OR upi_number = ?) LIMIT 1`,
    [institutionId, ref, ref, ref]
  ).catch(() => []);
  return byAdm[0]?.id ? Number(byAdm[0].id) : null;
}

async function listPromotionDecisions(institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT pd.*, l.full_name AS learner_full_name, l.admission_number
             FROM promotion_decisions pd
             LEFT JOIN learners l ON l.id = pd.learner_id AND l.institution_id = pd.institution_id
             WHERE pd.institution_id = ?`;
  if (filters.grade) {
    sql += ` AND pd.grade = ?`;
    params.push(cleanValue(filters.grade));
  }
  sql += ` ORDER BY pd.decided_at DESC, pd.id DESC LIMIT 500`;
  return query(sql, params).catch(() => []);
}

async function listGraduationDecisions(institutionId, filters = {}) {
  const params = [institutionId];
  let sql = `SELECT gd.*, l.full_name AS learner_full_name, l.admission_number
             FROM graduation_decisions gd
             LEFT JOIN learners l ON l.id = gd.learner_id AND l.institution_id = gd.institution_id
             WHERE gd.institution_id = ?`;
  if (filters.grade) {
    sql += ` AND gd.grade = ?`;
    params.push(cleanValue(filters.grade));
  }
  sql += ` ORDER BY gd.decided_at DESC, gd.id DESC LIMIT 500`;
  return query(sql, params).catch(() => []);
}

async function createPromotionDecision(institutionId, userId, body = {}) {
  const learnerId = await resolveLearnerId(institutionId, body.learner_id);
  if (!learnerId) {
    const err = new Error("learner_id must resolve to a registered learner.");
    err.status = 400;
    throw err;
  }
  const row = await filterRowByTableColumns("promotion_decisions", {
    institution_id: institutionId,
    learner_id: learnerId,
    grade: cleanValue(body.grade) || null,
    academic_year: Number(body.academic_year || body.year) || new Date().getFullYear(),
    term: cleanValue(body.term) || null,
    decision: cleanValue(body.decision || "promoted"),
    remarks: cleanValue(body.remarks) || null,
    teacher_recommendation: cleanValue(body.teacher_recommendation) || null,
    hod_recommendation: cleanValue(body.hod_recommendation) || null,
    principal_approval: cleanValue(body.principal_approval) || null,
    performance_summary_json: body.performance_summary ? JSON.stringify(body.performance_summary) : null,
    workflow_status: cleanValue(body.workflow_status) || "recorded",
    decided_by_user_id: userId || null,
    decided_at: new Date()
  });
  const cols = Object.keys(row);
  const ins = await query(
    `INSERT INTO promotion_decisions (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(row)
  );
  return { id: ins.insertId, ...row, learner_id: learnerId };
}

async function createGraduationDecision(institutionId, userId, body = {}) {
  const learnerId = await resolveLearnerId(institutionId, body.learner_id);
  if (!learnerId) {
    const err = new Error("learner_id must resolve to a registered learner.");
    err.status = 400;
    throw err;
  }
  const row = await filterRowByTableColumns("graduation_decisions", {
    institution_id: institutionId,
    learner_id: learnerId,
    grade: cleanValue(body.grade) || null,
    academic_year: Number(body.academic_year || body.year) || new Date().getFullYear(),
    term: cleanValue(body.term) || null,
    eligible: body.eligible === false ? 0 : 1,
    decision: cleanValue(body.decision || (body.eligible === false ? "deferred" : "graduated")),
    remarks: cleanValue(body.remarks) || null,
    competencies_summary_json: body.competencies_summary ? JSON.stringify(body.competencies_summary) : null,
    workflow_status: cleanValue(body.workflow_status) || "recorded",
    decided_by_user_id: userId || null,
    decided_at: new Date()
  });
  const cols = Object.keys(row);
  const ins = await query(
    `INSERT INTO graduation_decisions (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    Object.values(row)
  );
  return { id: ins.insertId, ...row, learner_id: learnerId };
}

async function migrateFromJsonStore(institutionId, settings = {}) {
  const promoJson = Array.isArray(settings.promotion_decisions) ? settings.promotion_decisions : [];
  const gradJson = Array.isArray(settings.graduation_decisions) ? settings.graduation_decisions : [];
  const [{ total: promoCount } = { total: 0 }] = await query(
    `SELECT COUNT(*) AS total FROM promotion_decisions WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  const [{ total: gradCount } = { total: 0 }] = await query(
    `SELECT COUNT(*) AS total FROM graduation_decisions WHERE institution_id = ?`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  let migratedPromo = 0;
  let migratedGrad = 0;
  if (Number(promoCount) === 0 && promoJson.length) {
    for (const entry of promoJson) {
      try {
        await createPromotionDecision(institutionId, entry.decided_by, {
          learner_id: entry.learner_id,
          grade: entry.grade,
          decision: entry.decision,
          remarks: entry.remarks,
          academic_year: new Date(entry.decided_at || Date.now()).getFullYear()
        });
        migratedPromo += 1;
      } catch (_) {
        /* skip unresolved learners */
      }
    }
  }
  if (Number(gradCount) === 0 && gradJson.length) {
    for (const entry of gradJson) {
      try {
        await createGraduationDecision(institutionId, entry.decided_by, {
          learner_id: entry.learner_id,
          grade: entry.grade,
          eligible: entry.eligible,
          remarks: entry.remarks,
          academic_year: new Date(entry.decided_at || Date.now()).getFullYear()
        });
        migratedGrad += 1;
      } catch (_) {
        /* skip */
      }
    }
  }
  return { migrated_promotion: migratedPromo, migrated_graduation: migratedGrad };
}

module.exports = {
  resolveLearnerId,
  listPromotionDecisions,
  listGraduationDecisions,
  createPromotionDecision,
  createGraduationDecision,
  migrateFromJsonStore
};
