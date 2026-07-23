/**
 * IMIS Staff Appraisal — records, cycles, and dashboard counts (rev001).
 */
const REV = "rev001";

function toNum(v) {
  return Number(v || 0);
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

async function ensureStaffAppraisalTables(query) {
  await query(
    `CREATE TABLE IF NOT EXISTS hr_appraisals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      staff_id VARCHAR(64) NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_category VARCHAR(32) DEFAULT 'Teacher',
      appraisal_cycle VARCHAR(64) NULL,
      period_start DATE NULL,
      period_end DATE NULL,
      due_date DATE NULL,
      score DECIMAL(5,2) NULL,
      rating VARCHAR(32) NULL,
      status VARCHAR(32) DEFAULT 'pending',
      reviewer_name VARCHAR(255) NULL,
      notes TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_by_user_id VARCHAR(100) NULL,
      updated_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_hr_appr_inst_status (institution_id, status),
      INDEX idx_hr_appr_due (institution_id, due_date)
    )`
  );
}

function mountStaffAppraisal(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const guard = [auth].filter(Boolean);

  const inst = (req) =>
    Number(req.query?.institution_id || req.body?.institution_id || req.user?.institution_id || 0);

  app.get(
    "/api/staff-appraisal/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({ ok: true, rev: REV });
    })
  );

  app.get(
    "/api/staff-appraisal/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureStaffAppraisalTables(query);
      const institutionId = inst(req);
      const [pendingRow, dueRow, completedRow] = await Promise.all([
        query(
          `SELECT COUNT(*) AS total FROM hr_appraisals
           WHERE institution_id = ? AND deleted_at IS NULL
             AND LOWER(COALESCE(status,'')) IN ('pending','submitted','draft')`,
          [institutionId]
        ).then((r) => r[0] || {}),
        query(
          `SELECT COUNT(*) AS total FROM hr_appraisals
           WHERE institution_id = ? AND deleted_at IS NULL
             AND LOWER(COALESCE(status,'')) IN ('pending','submitted','draft')
             AND due_date IS NOT NULL AND due_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)`,
          [institutionId]
        ).then((r) => r[0] || {}),
        query(
          `SELECT COUNT(*) AS total FROM hr_appraisals
           WHERE institution_id = ? AND deleted_at IS NULL
             AND LOWER(COALESCE(status,'')) IN ('completed','approved')`,
          [institutionId]
        ).then((r) => r[0] || {})
      ]);
      res.json({
        rev: REV,
        institution_id: institutionId,
        pendingAppraisals: toNum(pendingRow.total),
        staffDueAppraisal: toNum(dueRow.total),
        completedAppraisals: toNum(completedRow.total)
      });
    })
  );

  app.get(
    "/api/staff-appraisal/records",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureStaffAppraisalTables(query);
      const institutionId = inst(req);
      const status = cleanValue(req.query?.status);
      const params = [institutionId];
      let where = "institution_id = ? AND deleted_at IS NULL";
      if (status) {
        where += " AND LOWER(COALESCE(status,'')) = LOWER(?)";
        params.push(status);
      }
      const rows = await query(
        `SELECT id, staff_id, staff_name, staff_category, appraisal_cycle, period_start, period_end,
                due_date, score, rating, status, reviewer_name, notes, created_at, updated_at
         FROM hr_appraisals WHERE ${where} ORDER BY COALESCE(due_date, created_at) DESC LIMIT 500`,
        params
      );
      res.json({ rev: REV, rows: rows || [] });
    })
  );

  app.post(
    "/api/staff-appraisal/records",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureStaffAppraisalTables(query);
      const institutionId = inst(req);
      const body = req.body || {};
      const staffName = cleanValue(body.staff_name);
      if (!staffName) return res.status(400).json({ error: "Staff name is required." });
      const result = await query(
        `INSERT INTO hr_appraisals
         (institution_id, staff_id, staff_name, staff_category, appraisal_cycle, period_start, period_end,
          due_date, score, rating, status, reviewer_name, notes, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          cleanValue(body.staff_id) || null,
          staffName,
          cleanValue(body.staff_category) || "Teacher",
          cleanValue(body.appraisal_cycle) || null,
          cleanValue(body.period_start) || null,
          cleanValue(body.period_end) || null,
          cleanValue(body.due_date) || null,
          body.score != null && body.score !== "" ? Number(body.score) : null,
          cleanValue(body.rating) || null,
          cleanValue(body.status) || "pending",
          cleanValue(body.reviewer_name) || null,
          cleanValue(body.notes) || null,
          req.user?.id || null
        ]
      );
      await auditLog?.(req.user, "STAFF_APPRAISAL_CREATE", "hr_appraisals", result.insertId, body);
      res.status(201).json({ message: "Appraisal record saved.", id: result.insertId });
    })
  );

  app.put(
    "/api/staff-appraisal/records/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureStaffAppraisalTables(query);
      const institutionId = inst(req);
      const id = Number(req.params.id);
      const body = req.body || {};
      const result = await query(
        `UPDATE hr_appraisals SET
           staff_id = COALESCE(?, staff_id),
           staff_name = COALESCE(?, staff_name),
           staff_category = COALESCE(?, staff_category),
           appraisal_cycle = COALESCE(?, appraisal_cycle),
           period_start = COALESCE(?, period_start),
           period_end = COALESCE(?, period_end),
           due_date = COALESCE(?, due_date),
           score = ?,
           rating = COALESCE(?, rating),
           status = COALESCE(?, status),
           reviewer_name = COALESCE(?, reviewer_name),
           notes = COALESCE(?, notes),
           updated_by_user_id = ?,
           updated_at = NOW()
         WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`,
        [
          cleanValue(body.staff_id) || null,
          cleanValue(body.staff_name) || null,
          cleanValue(body.staff_category) || null,
          cleanValue(body.appraisal_cycle) || null,
          cleanValue(body.period_start) || null,
          cleanValue(body.period_end) || null,
          cleanValue(body.due_date) || null,
          body.score != null && body.score !== "" ? Number(body.score) : null,
          cleanValue(body.rating) || null,
          cleanValue(body.status) || null,
          cleanValue(body.reviewer_name) || null,
          cleanValue(body.notes) || null,
          req.user?.id || null,
          id,
          institutionId
        ]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Appraisal record not found." });
      await auditLog?.(req.user, "STAFF_APPRAISAL_UPDATE", "hr_appraisals", id, body);
      res.json({ message: "Appraisal record updated." });
    })
  );

  app.delete(
    "/api/staff-appraisal/records/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureStaffAppraisalTables(query);
      const institutionId = inst(req);
      const id = Number(req.params.id);
      const result = await query(
        `UPDATE hr_appraisals SET deleted_at = NOW(), updated_by_user_id = ? WHERE id = ? AND institution_id = ?`,
        [req.user?.id || null, id, institutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Appraisal record not found." });
      res.json({ message: "Appraisal record archived." });
    })
  );
}

module.exports = { mountStaffAppraisal, ensureStaffAppraisalTables, REV };
