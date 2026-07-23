"use strict";

const { ROLES } = require("../src/config/constants");

function mountMisconductRoutes(app, deps) {
  const {
    auth,
    asyncHandler,
    query,
    cleanValue,
    cleanOptionalValue,
    resolveTenantInstitutionId,
    isSuperSystemDeveloperRole,
    assertInstitutionScopeAccess
  } = deps;

  async function resolveInstitutionId(req) {
    const scoped = Number(
      req.query?.institution_id || req.body?.institution_id || resolveTenantInstitutionId(req) || 0
    );
    if (isSuperSystemDeveloperRole(req.user?.role)) {
      return scoped || Number(req.user?.institution_id || 0) || null;
    }
    return resolveTenantInstitutionId(req);
  }

  async function assertScope(req, institutionId) {
    if (!institutionId) {
      return { status: 400, error: "institution_id is required." };
    }
    if (isSuperSystemDeveloperRole(req.user?.role)) return null;
    const scopeError = await assertInstitutionScopeAccess(
      req,
      institutionId,
      "You can only access misconduct records within your institution."
    );
    return scopeError || null;
  }

  app.get(
    "/api/misconduct/health",
    auth,
    asyncHandler(async (_req, res) => {
      res.json({ ok: true, service: "misconduct-track", version: "rev158" });
    })
  );

  app.get(
    "/api/misconduct/offences",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(req);
      try {
        const rows = await query(
          `SELECT id, institution_id, offence_code, offence_name, severity, is_active, sort_order
           FROM misconduct_offences
           WHERE is_active = 1
             AND (institution_id IS NULL OR institution_id = ?)
           ORDER BY sort_order ASC, offence_name ASC`,
          [institutionId || 0]
        );
        res.json({ ok: true, rows });
      } catch (err) {
        res.json({ ok: true, rows: [], warning: err?.message || "Offence catalogue unavailable." });
      }
    })
  );

  app.get(
    "/api/misconduct/incidents",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(req);
      const scopeError = await assertScope(req, institutionId);
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });

      const params = [institutionId];
      let where = "WHERE institution_id = ?";
      const grade = cleanOptionalValue(req.query?.grade);
      const stream = cleanOptionalValue(req.query?.stream);
      const learnerId = Number(req.query?.learner_id || 0);
      const fromDate = cleanOptionalValue(req.query?.from_date);
      const toDate = cleanOptionalValue(req.query?.to_date);
      if (grade) {
        where += " AND grade = ?";
        params.push(grade);
      }
      if (stream) {
        where += " AND stream = ?";
        params.push(stream);
      }
      if (learnerId) {
        where += " AND learner_id = ?";
        params.push(learnerId);
      }
      if (fromDate) {
        where += " AND incident_date >= ?";
        params.push(fromDate);
      }
      if (toDate) {
        where += " AND incident_date <= ?";
        params.push(toDate);
      }

      const rows = await query(
        `SELECT id, institution_id, learner_id, learner_name, grade, stream, offence_id, offence_name,
                incident_date, incident_time, location, report_method, reported_to, investigated,
                investigation_outcome, action_taken, action_taken_by, severity, status, created_at, updated_at
         FROM misconduct_incidents
         ${where}
         ORDER BY incident_date DESC, id DESC
         LIMIT 500`,
        params
      );
      res.json({ ok: true, rows });
    })
  );

  app.post(
    "/api/misconduct/incidents",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(req);
      const scopeError = await assertScope(req, institutionId);
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });

      const offenceName = cleanValue(req.body?.offence_name || req.body?.offenceName || "");
      const incidentDate = cleanValue(req.body?.incident_date || req.body?.incidentDate || "");
      if (!offenceName || !incidentDate) {
        return res.status(400).json({ error: "offence_name and incident_date are required." });
      }

      const result = await query(
        `INSERT INTO misconduct_incidents (
          institution_id, learner_id, learner_name, grade, stream, offence_id, offence_name,
          incident_date, incident_time, location, report_method, reported_to, investigated,
          investigation_outcome, action_taken, action_taken_by, severity, status, recorded_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          Number(req.body?.learner_id || req.body?.learnerId || 0) || null,
          cleanOptionalValue(req.body?.learner_name || req.body?.learnerName),
          cleanOptionalValue(req.body?.grade),
          cleanOptionalValue(req.body?.stream),
          Number(req.body?.offence_id || req.body?.offenceId || 0) || null,
          offenceName,
          incidentDate,
          cleanOptionalValue(req.body?.incident_time || req.body?.incidentTime) || null,
          cleanOptionalValue(req.body?.location),
          cleanOptionalValue(req.body?.report_method || req.body?.reportMethod),
          cleanOptionalValue(req.body?.reported_to || req.body?.reportedTo),
          req.body?.investigated ? 1 : 0,
          cleanOptionalValue(req.body?.investigation_outcome || req.body?.investigationOutcome),
          cleanOptionalValue(req.body?.action_taken || req.body?.actionTaken),
          cleanOptionalValue(req.body?.action_taken_by || req.body?.actionTakenBy),
          cleanValue(req.body?.severity || "moderate"),
          cleanValue(req.body?.status || "open"),
          String(req.user?.id || req.user?.user_id || "")
        ]
      );

      res.status(201).json({
        ok: true,
        id: result?.insertId || null,
        message: "Misconduct incident recorded."
      });
    })
  );

  app.delete(
    "/api/misconduct/incidents/:id",
    auth,
    asyncHandler(async (req, res) => {
      const incidentId = Number(req.params.id || 0);
      if (!incidentId) return res.status(400).json({ error: "Invalid incident id." });

      const rows = await query(
        `SELECT id, institution_id FROM misconduct_incidents WHERE id = ? LIMIT 1`,
        [incidentId]
      );
      if (!rows.length) return res.status(404).json({ error: "Incident not found." });

      const scopeError = await assertScope(req, Number(rows[0].institution_id || 0));
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });

      await query(`DELETE FROM misconduct_incidents WHERE id = ? LIMIT 1`, [incidentId]);
      res.json({ ok: true, message: "Incident deleted." });
    })
  );

  app.get(
    "/api/misconduct/stats",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitutionId(req);
      const scopeError = await assertScope(req, institutionId);
      if (scopeError) return res.status(scopeError.status).json({ error: scopeError.error });

      const totals = await query(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count,
                SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed_count
         FROM misconduct_incidents
         WHERE institution_id = ?`,
        [institutionId]
      );
      const byOffence = await query(
        `SELECT offence_name, COUNT(*) AS total
         FROM misconduct_incidents
         WHERE institution_id = ?
         GROUP BY offence_name
         ORDER BY total DESC
         LIMIT 20`,
        [institutionId]
      );
      const byGrade = await query(
        `SELECT grade, COUNT(*) AS total
         FROM misconduct_incidents
         WHERE institution_id = ?
         GROUP BY grade
         ORDER BY total DESC
         LIMIT 20`,
        [institutionId]
      );

      res.json({
        ok: true,
        totals: totals[0] || { total: 0, open_count: 0, closed_count: 0 },
        by_offence: byOffence,
        by_grade: byGrade
      });
    })
  );

  app.post(
    "/api/misconduct/offences/upload",
    auth,
    asyncHandler(async (req, res) => {
      if (!isSuperSystemDeveloperRole(req.user?.role)) {
        return res.status(403).json({ error: "Only Super System Developer may upload offence catalogues." });
      }
      res.status(501).json({ error: "Bulk offence upload is not enabled on this deployment." });
    })
  );
}

module.exports = { mountMisconductRoutes };
