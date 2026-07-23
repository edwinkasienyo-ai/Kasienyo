"use strict";

/**
 * SSD institution application queue — approval workflow (Uploads & Approval).
 */
function mountInstitutionApplicationsRoutes(app, deps = {}) {
  const { auth, asyncHandler, query, enforceRole, ROLES } = deps;
  if (!app || !auth || !query) return;

  const ssdRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.SYSTEM_DEVELOPER
  ].filter(Boolean);

  const guard = [auth, enforceRole?.(ssdRoles)].filter(Boolean);

  app.get(
    "/api/institution-applications",
    ...guard,
    asyncHandler(async (req, res) => {
      const status = String(req.query?.status || "").trim().toUpperCase();
      const params = [];
      let sql = `
        SELECT a.id,
               a.reference_number,
               a.school_level,
               a.status,
               a.application_type,
               a.description_text,
               a.requested_modules,
               a.reviewer_comment,
               a.reviewed_at,
               a.created_at,
               a.updated_at,
               p.full_name AS applicant_name,
               p.institution_name AS applicant_institution,
               p.email AS applicant_email,
               p.mobile_number AS applicant_mobile
        FROM institution_applications a
        LEFT JOIN institution_applicants p ON p.id = a.applicant_id
        WHERE 1=1`;
      if (status) {
        sql += " AND UPPER(TRIM(a.status)) = ?";
        params.push(status);
      }
      sql += " ORDER BY a.created_at DESC LIMIT 200";
      const rows = await query(sql, params);
      res.json({ items: rows, total: rows.length });
    })
  );

  app.patch(
    "/api/institution-applications/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id || 0);
      if (!id) return res.status(400).json({ error: "Application id required." });

      const status = String(req.body?.status || "").trim().toUpperCase();
      const allowed = new Set(["SUBMITTED", "UNDER_REVIEW", "APPROVED", "REGISTERED", "REJECTED", "ACCEPTED"]);
      if (!status || !allowed.has(status)) {
        return res.status(400).json({ error: "Valid status required." });
      }

      const reviewerComment = String(req.body?.reviewer_comment || "").trim() || null;
      const existing = await query(`SELECT id, status FROM institution_applications WHERE id = ? LIMIT 1`, [id]);
      if (!existing.length) return res.status(404).json({ error: "Application not found." });

      await query(
        `UPDATE institution_applications
         SET status = ?,
             reviewer_comment = COALESCE(?, reviewer_comment),
             reviewed_by_user_id = ?,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = ?`,
        [status, reviewerComment, req.user?.id || null, id]
      );

      const updated = await query(
        `SELECT a.*, p.full_name AS applicant_name
         FROM institution_applications a
         LEFT JOIN institution_applicants p ON p.id = a.applicant_id
         WHERE a.id = ? LIMIT 1`,
        [id]
      );
      res.json({ message: "Application updated.", item: updated[0] || null });
    })
  );
}

module.exports = { mountInstitutionApplicationsRoutes };
