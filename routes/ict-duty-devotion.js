"use strict";

function clean(v) {
  return String(v ?? "").trim();
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(
      req.user,
      req.query?.institution_id || req.body?.institution_id
    );
  }
  return Number(req.user?.institution_id || 0) || null;
}

let tableReady = false;

async function ensureDutyTable(query) {
  if (tableReady) return;
  await query(
    `CREATE TABLE IF NOT EXISTS imis_teacher_duty_devotion (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      institution_id BIGINT UNSIGNED NOT NULL,
      duty_date DATE NOT NULL,
      teacher_on_duty VARCHAR(160) NOT NULL,
      teacher_devotion VARCHAR(160) NOT NULL,
      week_label VARCHAR(80) DEFAULT NULL,
      notes TEXT DEFAULT NULL,
      created_by BIGINT UNSIGNED DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      deleted_at DATETIME DEFAULT NULL,
      PRIMARY KEY (id),
      KEY idx_duty_inst_date (institution_id, duty_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  tableReady = true;
}

function mountIctDutyDevotionRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceModuleAccess, MODULE_KEYS, query } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth, enforceModuleAccess ? enforceModuleAccess(MODULE_KEYS.MANAGEMENT_TEACHERS) : null].filter(Boolean);

  app.get(
    "/api/ict/duty-devotion",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureDutyTable(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.json({ rows: [] });
      const rows = await query(
        `SELECT id, duty_date, teacher_on_duty, teacher_devotion, week_label, notes, created_at
         FROM imis_teacher_duty_devotion
         WHERE institution_id = ? AND deleted_at IS NULL
         ORDER BY duty_date DESC, id DESC LIMIT 200`,
        [institutionId]
      ).catch(() => []);
      res.json({ rows });
    })
  );

  app.post(
    "/api/ict/duty-devotion",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureDutyTable(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const body = req.body || {};
      const dutyDate = clean(body.duty_date);
      const onDuty = clean(body.teacher_on_duty);
      const devotion = clean(body.teacher_devotion);
      if (!dutyDate || !onDuty || !devotion) {
        return res.status(400).json({ error: "Date, teacher on duty, and devotion teacher are required." });
      }
      const result = await query(
        `INSERT INTO imis_teacher_duty_devotion
         (institution_id, duty_date, teacher_on_duty, teacher_devotion, week_label, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          dutyDate,
          onDuty,
          devotion,
          clean(body.week_label) || null,
          clean(body.notes) || null,
          req.user?.id || null
        ]
      );
      res.status(201).json({ message: "Duty & devotion record saved.", id: result.insertId });
    })
  );

  app.put(
    "/api/ict/duty-devotion/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureDutyTable(query);
      const institutionId = await resolveInstitution(deps, req);
      const id = Number(req.params.id || 0);
      if (!institutionId || !id) return res.status(400).json({ error: "Invalid request." });
      const body = req.body || {};
      await query(
        `UPDATE imis_teacher_duty_devotion SET
          duty_date = COALESCE(?, duty_date),
          teacher_on_duty = COALESCE(?, teacher_on_duty),
          teacher_devotion = COALESCE(?, teacher_devotion),
          week_label = ?,
          notes = ?
         WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`,
        [
          clean(body.duty_date) || null,
          clean(body.teacher_on_duty) || null,
          clean(body.teacher_devotion) || null,
          clean(body.week_label) || null,
          clean(body.notes) || null,
          id,
          institutionId
        ]
      );
      res.json({ message: "Record updated." });
    })
  );
}

module.exports = { mountIctDutyDevotionRoutes, ensureDutyTable };
