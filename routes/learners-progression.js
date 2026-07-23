"use strict";

const { ROLES } = require("../src/config/constants");

const TERMINAL_STATUSES = new Set(["alumni", "transferred", "deceased", "deserter", "inactive"]);
const ACTIVE_STATUSES = new Set(["active", "enrolled", ""]);

function mountLearnersProgressionRoutes(app, deps) {
  const {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    MODULE_KEYS,
    query,
    auditLog,
    cleanValue,
    resolveTenantInstitutionId,
    assertInstitutionScopeAccess
  } = deps;

  function nextGradeLabel(grade = "") {
    const match = String(grade || "").match(/(\d+)/);
    if (!match) return grade || null;
    const level = Number(match[1]);
    if (!Number.isFinite(level) || level >= 12) return "Grade 12";
    return `Grade ${level + 1}`;
  }

  async function resolveInstitutionId(req) {
    const institutionId = resolveTenantInstitutionId(req);
    if (!institutionId) return { error: "Institution scope is required.", status: 400 };
    const scopeError = await assertInstitutionScopeAccess(
      req,
      institutionId,
      "You can only access learners within your institution."
    );
    if (scopeError) return { error: scopeError.error, status: scopeError.status };
    return { institutionId };
  }

  app.get(
    "/api/learners/progression",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      const params = [scoped.institutionId];
      let sql = `
        SELECT id, full_name, grade, form_name, stream, status, learner_system_id, admission_number
        FROM learners
        WHERE institution_id = ?
          AND (status IS NULL OR TRIM(status) = '' OR LOWER(status) IN ('active', 'enrolled'))`;
      if (grade) {
        sql += " AND (grade = ? OR form_name = ?)";
        params.push(grade, grade);
      }
      if (stream) {
        sql += " AND LOWER(TRIM(COALESCE(stream, ''))) = LOWER(TRIM(?))";
        params.push(stream);
      }
      sql += " ORDER BY COALESCE(NULLIF(TRIM(stream), ''), 'zzz'), full_name ASC LIMIT 1000";
      const learners = await query(sql, params);
      res.json({ learners });
    })
  );

  app.post(
    "/api/learners/progression",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const learnerId = Number(req.body?.learner_id || 0);
      const changeType = cleanValue(req.body?.change_type || "promotion").toLowerCase();
      if (!learnerId) return res.status(400).json({ error: "learner_id is required." });
      const rows = await query(
        `SELECT id, grade, form_name, stream, status, full_name
         FROM learners
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [learnerId, scoped.institutionId]
      );
      if (!rows.length) return res.status(404).json({ error: "Learner not found in your institution." });
      const learner = rows[0];
      let nextGrade = learner.grade;
      let nextForm = learner.form_name;
      let nextStatus = learner.status;
      let reason = cleanValue(req.body?.reason_for_leaving || "");
      if (changeType === "promotion" || changeType === "transition") {
        nextGrade = nextGradeLabel(learner.grade || learner.form_name) || learner.grade;
        nextForm = nextGrade;
        nextStatus = "active";
      } else if (TERMINAL_STATUSES.has(changeType)) {
        nextStatus = changeType;
        if (!reason) reason = `Recorded as ${changeType}`;
      } else {
        return res.status(400).json({ error: "Unsupported change_type." });
      }
      await query(
        `UPDATE learners
         SET grade = ?,
             form_name = ?,
             status = ?,
             reason_for_leaving = CASE WHEN ? <> '' THEN ? ELSE reason_for_leaving END
         WHERE id = ? AND institution_id = ?`,
        [nextGrade, nextForm, nextStatus, reason, reason, learnerId, scoped.institutionId]
      );
      await auditLog(req.user, "LEARNER_PROGRESSION", "learners", learnerId, {
        change_type: changeType,
        previous_grade: learner.grade,
        next_grade: nextGrade,
        next_status: nextStatus
      });
      res.json({
        message: "Learner progression updated.",
        learner_id: learnerId,
        change_type: changeType,
        grade: nextGrade,
        status: nextStatus
      });
    })
  );

  app.get(
    "/api/learners/inactive",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.TEACHER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const status = cleanValue(req.query?.status || "").toLowerCase();
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      const params = [scoped.institutionId];
      let sql = `
        SELECT id, full_name, grade, form_name, stream, status, learner_system_id, reason_for_leaving
        FROM learners
        WHERE institution_id = ?`;
      if (status) {
        sql += " AND LOWER(TRIM(COALESCE(status, ''))) = ?";
        params.push(status);
      }
      if (grade) {
        sql += " AND (grade = ? OR form_name = ?)";
        params.push(grade, grade);
      }
      if (stream) {
        sql += " AND LOWER(TRIM(COALESCE(stream, ''))) = LOWER(TRIM(?))";
        params.push(stream);
      }
      sql += " ORDER BY COALESCE(NULLIF(TRIM(stream), ''), 'zzz'), full_name ASC LIMIT 2000";
      const learners = await query(sql, params);
      res.json({ learners });
    })
  );

  app.post(
    "/api/learners/auto-promote",
    auth,
    enforceModuleAccess(MODULE_KEYS.ADMISSION),
    enforceRole([
      ROLES.SUPER_SYSTEM_DEVELOPER,
      ROLES.SYSTEM_DEVELOPER,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER
    ]),
    asyncHandler(async (req, res) => {
      const scoped = await resolveInstitutionId(req);
      if (scoped.error) return res.status(scoped.status).json({ error: scoped.error });
      const rows = await query(
        `SELECT id, grade, form_name
         FROM learners
         WHERE institution_id = ?
           AND (status IS NULL OR TRIM(status) = '' OR LOWER(status) IN ('active', 'enrolled'))`,
        [scoped.institutionId]
      );
      let promoted = 0;
      for (const row of rows) {
        const next = nextGradeLabel(row.grade || row.form_name);
        if (!next || next === row.grade) continue;
        // eslint-disable-next-line no-await-in-loop
        await query(
          `UPDATE learners SET grade = ?, form_name = ? WHERE id = ? AND institution_id = ?`,
          [next, next, row.id, scoped.institutionId]
        );
        promoted += 1;
      }
      await auditLog(req.user, "LEARNER_AUTO_PROMOTE", "learners", null, { promoted });
      res.json({ message: `Auto-promoted ${promoted} learner(s).`, promoted });
    })
  );
}

module.exports = { mountLearnersProgressionRoutes };
