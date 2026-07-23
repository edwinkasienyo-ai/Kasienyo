"use strict";

/**
 * HR Vacancies hub API — positions, applications, dashboard (presentation-ready).
 */
const REV = "rev398";

function clean(v) {
  return String(v ?? "").trim();
}

async function ensureVacancyTables(query) {
  await query(`
    CREATE TABLE IF NOT EXISTS hr_vacancies (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      vacancy_type VARCHAR(80) DEFAULT 'teacher',
      slots INT DEFAULT 1,
      deployment_level VARCHAR(120) NULL,
      status VARCHAR(40) DEFAULT 'OPEN',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_hr_vac_inst (institution_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_vacancy_applications (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      vacancy_id BIGINT UNSIGNED NULL,
      tracking_number VARCHAR(64) NULL,
      applicant_name VARCHAR(255) NOT NULL,
      applicant_email VARCHAR(255) NULL,
      applicant_phone VARCHAR(60) NULL,
      status VARCHAR(40) DEFAULT 'SUBMITTED',
      reviewer_comment TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_hr_vac_app_inst (institution_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_vacancy_audit (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      action_label VARCHAR(255) NOT NULL,
      detail_text TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_hr_vac_audit_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

async function seedDemoVacancies(query, institutionId) {
  const existing = await query(
    `SELECT COUNT(*) AS c FROM hr_vacancies WHERE institution_id = ?`,
    [institutionId]
  );
  if (Number(existing[0]?.c || 0) >= 2) return { seeded: false };

  const positions = [
    { title: "Demo Mathematics Teacher", vacancy_type: "teacher", slots: 2, deployment_level: "Junior Secondary" },
    { title: "Demo Laboratory Assistant", vacancy_type: "support_staff", slots: 1, deployment_level: "Senior Secondary" }
  ];
  const vacIds = [];
  for (const p of positions) {
    const r = await query(
      `INSERT INTO hr_vacancies (institution_id, title, vacancy_type, slots, deployment_level, status)
       VALUES (?, ?, ?, ?, ?, 'OPEN')`,
      [institutionId, p.title, p.vacancy_type, p.slots, p.deployment_level]
    );
    vacIds.push(r.insertId);
  }

  const apps = [
    { name: "DEMO APPLICANT ONE", email: "demo.applicant1@imis-demo.local", status: "SUBMITTED", vac: vacIds[0] },
    { name: "DEMO APPLICANT TWO", email: "demo.applicant2@imis-demo.local", status: "SHORTLISTED", vac: vacIds[0] },
    { name: "DEMO APPLICANT THREE", email: "demo.applicant3@imis-demo.local", status: "UNDER_VETTING", vac: vacIds[1] },
    { name: "DEMO APPLICANT FOUR", email: "demo.applicant4@imis-demo.local", status: "APPROVED", vac: vacIds[1] }
  ];
  for (let i = 0; i < apps.length; i += 1) {
    const a = apps[i];
    await query(
      `INSERT INTO hr_vacancy_applications
        (institution_id, vacancy_id, tracking_number, applicant_name, applicant_email, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [institutionId, a.vac, `VAC-DEMO-${String(i + 1).padStart(4, "0")}`, a.name, a.email, a.status]
    );
  }

  await query(
    `INSERT INTO hr_vacancy_audit (institution_id, action_label, detail_text)
     VALUES (?, 'Demo vacancy seed', 'Presentation demo vacancies and applications created.')`,
    [institutionId]
  );
  return { seeded: true, positions: positions.length, applications: apps.length };
}

function mountVacanciesHub(app, deps) {
  const { auth, asyncHandler, query, auditLog } = deps;
  const guard = [auth, asyncHandler];

  app.get(
    "/api/vacancies/dashboard",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      await ensureVacancyTables(query);
      await seedDemoVacancies(query, institutionId);
      const open = await query(
        `SELECT COUNT(*) AS c FROM hr_vacancies WHERE institution_id = ? AND status = 'OPEN'`,
        [institutionId]
      );
      const pending = await query(
        `SELECT COUNT(*) AS c FROM hr_vacancy_applications WHERE institution_id = ? AND status IN ('SUBMITTED','SHORTLISTED','UNDER_VETTING')`,
        [institutionId]
      );
      const approved = await query(
        `SELECT COUNT(*) AS c FROM hr_vacancy_applications WHERE institution_id = ? AND status = 'APPROVED'`,
        [institutionId]
      );
      res.json({
        open_vacancies: Number(open[0]?.c || 0),
        pending_applications: Number(pending[0]?.c || 0),
        approved_applications: Number(approved[0]?.c || 0)
      });
    }
  );

  app.get(
    "/api/vacancies/positions",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      await ensureVacancyTables(query);
      await seedDemoVacancies(query, institutionId);
      const rows = await query(
        `SELECT id, title, vacancy_type, slots, deployment_level, status, created_at
         FROM hr_vacancies WHERE institution_id = ? ORDER BY id DESC LIMIT 100`,
        [institutionId]
      );
      res.json({ positions: rows });
    }
  );

  app.post(
    "/api/vacancies/positions",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const title = clean(req.body?.title);
      if (!title) return res.status(400).json({ error: "title is required." });
      await ensureVacancyTables(query);
      const result = await query(
        `INSERT INTO hr_vacancies (institution_id, title, vacancy_type, slots, deployment_level, status)
         VALUES (?, ?, ?, ?, ?, 'OPEN')`,
        [
          institutionId,
          title,
          clean(req.body?.vacancy_type || req.body?.type || "teacher"),
          Math.max(1, Number(req.body?.slots || 1)),
          clean(req.body?.deployment_level || req.body?.level || "") || null
        ]
      );
      if (auditLog) await auditLog(req.user, "VACANCY_DECLARE", "hr_vacancies", result.insertId, { title }).catch(() => null);
      res.status(201).json({ id: result.insertId, message: "Vacancy declared." });
    }
  );

  app.get(
    "/api/vacancies/applications",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const status = clean(req.query?.status || "");
      await ensureVacancyTables(query);
      await seedDemoVacancies(query, institutionId);
      const params = [institutionId];
      let sql = `SELECT id, vacancy_id, tracking_number, applicant_name, applicant_email, applicant_phone, status, created_at
                 FROM hr_vacancy_applications WHERE institution_id = ?`;
      if (status) {
        sql += " AND status = ?";
        params.push(status);
      }
      sql += " ORDER BY id DESC LIMIT 200";
      const applications = await query(sql, params);
      res.json({ applications });
    }
  );

  app.patch(
    "/api/vacancies/applications/:id",
    ...guard,
    async (req, res) => {
      const id = Number(req.params.id || 0);
      const institutionId = Number(req.user?.institution_id || 0);
      const status = clean(req.body?.status);
      if (!id || !status) return res.status(400).json({ error: "status is required." });
      await query(
        `UPDATE hr_vacancy_applications SET status = ?, reviewer_comment = ?, updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [status, clean(req.body?.reviewer_comment || "") || null, id, institutionId]
      );
      res.json({ ok: true, message: "Application updated." });
    }
  );

  app.get(
    "/api/vacancies/audit",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      await ensureVacancyTables(query);
      await seedDemoVacancies(query, institutionId);
      const rows = await query(
        `SELECT id, action_label, detail_text, created_at FROM hr_vacancy_audit
         WHERE institution_id = ? ORDER BY id DESC LIMIT 100`,
        [institutionId]
      );
      res.json({ rows });
    }
  );

  app.post(
    "/api/vacancies/demo-data",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      await ensureVacancyTables(query);
      const result = await seedDemoVacancies(query, institutionId);
      res.json({ message: result.seeded ? "Demo vacancies seeded." : "Demo data already present.", ...result });
    }
  );

  app.get(
    "/api/vacancies/vacancy-advertisements",
    ...guard,
    async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      await ensureVacancyTables(query);
      await seedDemoVacancies(query, institutionId);
      const rows = await query(
        `SELECT id, title, vacancy_type, slots, deployment_level, status, created_at
         FROM hr_vacancies WHERE institution_id = ? AND status = 'OPEN' ORDER BY id DESC`,
        [institutionId]
      );
      res.json({
        advertisements: rows.map((r) => ({
          ...r,
          headline: r.title,
          published: true
        }))
      });
    }
  );

  app.post(
    "/api/vacancies/vacancy-advertisements",
    ...guard,
    async (req, res) => {
      req.body = req.body || {};
      req.body.status = "OPEN";
      const institutionId = Number(req.user?.institution_id || 0);
      const title = clean(req.body?.title || req.body?.headline);
      if (!title) return res.status(400).json({ error: "title is required." });
      await ensureVacancyTables(query);
      const result = await query(
        `INSERT INTO hr_vacancies (institution_id, title, vacancy_type, slots, deployment_level, status)
         VALUES (?, ?, ?, ?, ?, 'OPEN')`,
        [institutionId, title, clean(req.body?.vacancy_type || "teacher"), 1, clean(req.body?.deployment_level || "") || null]
      );
      res.status(201).json({ id: result.insertId, message: "Advertisement published." });
    }
  );

  app.delete(
    "/api/vacancies/vacancy-advertisements/:id",
    ...guard,
    async (req, res) => {
      const id = Number(req.params.id || 0);
      const institutionId = Number(req.user?.institution_id || 0);
      await query(`UPDATE hr_vacancies SET status = 'CLOSED' WHERE id = ? AND institution_id = ?`, [id, institutionId]);
      res.json({ ok: true });
    }
  );
}

module.exports = { mountVacanciesHub, ensureVacancyTables, seedDemoVacancies, REV };
