"use strict";

const { DPA_RESPONSE_WINDOW_DAYS } = require("../config/complianceConstants");

function mountComplianceRoutes(app, deps = {}) {
  const {
    auth,
    asyncHandler,
    query,
    auditLog,
    enforceModuleAccess,
    MODULE_KEYS,
    publicWriteRateLimit
  } = deps;
  if (!app || !query) return;

  const adminGuard = [
    auth,
    enforceModuleAccess?.(MODULE_KEYS?.SECURITY_AUDIT || "security-audit")
  ].filter(Boolean);

  app.post(
    "/api/public/data-subject-requests",
    publicWriteRateLimit || ((req, res, next) => next()),
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const institutionId = Number(body.institution_id || 0);
      const requestType = String(body.request_type || "").trim();
      const requesterName = String(body.requester_name || "").trim();
      const requesterEmail = String(body.requester_email || "").trim();
      const relationship = String(body.requester_relationship || "").trim();
      if (!institutionId || !requestType || !requesterName || !requesterEmail || !relationship) {
        return res.status(400).json({ error: "institution_id, request_type, requester_name, requester_email, and requester_relationship are required." });
      }
      const dueByPending = DPA_RESPONSE_WINDOW_DAYS === null;
      let dueBy = null;
      if (!dueByPending) {
        const d = new Date();
        d.setDate(d.getDate() + DPA_RESPONSE_WINDOW_DAYS);
        dueBy = d.toISOString().slice(0, 10);
      }
      const result = await query(
        `INSERT INTO data_subject_requests
          (request_type, requester_name, requester_email, requester_relationship,
           subject_learner_id, subject_user_id, institution_id, due_by, due_by_pending)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          requestType,
          requesterName,
          requesterEmail,
          relationship,
          Number(body.subject_learner_id || 0) || null,
          Number(body.subject_user_id || 0) || null,
          institutionId,
          dueBy,
          dueByPending ? 1 : 0
        ]
      );
      return res.status(201).json({
        id: result?.insertId,
        due_by: dueBy,
        due_by_pending: dueByPending,
        message: dueByPending
          ? "Request received. Response deadline pending legal confirmation."
          : "Request received."
      });
    })
  );

  app.get(
    "/api/compliance/data-subject-requests",
    ...adminGuard,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const rows = await query(
        `SELECT id, request_type, requester_name, requester_email, requester_relationship,
                subject_learner_id, status, received_at, due_by, due_by_pending, fulfilled_at
         FROM data_subject_requests
         WHERE institution_id = ?
         ORDER BY received_at DESC
         LIMIT 200`,
        [institutionId]
      );
      res.json({ requests: rows || [] });
    })
  );

  app.get(
    "/api/public/compliance/certificates",
    asyncHandler(async (_req, res) => {
      const rows = await query(
        `SELECT cert_type, cert_number, issued_date, expires_date, file_path, created_at
         FROM compliance_certificates
         ORDER BY created_at DESC
         LIMIT 5`
      ).catch(() => []);
      res.json({
        certificates: rows || [],
        odpc_registration_pending: !(rows || []).some((r) => r.cert_type === "odpc_controller")
      });
    })
  );

  app.post(
    "/api/compliance/certificates/upload",
    ...adminGuard,
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const certType = String(body.cert_type || "odpc_controller").trim();
      const result = await query(
        `INSERT INTO compliance_certificates
          (cert_type, cert_number, issued_date, expires_date, file_path, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          certType,
          String(body.cert_number || "").trim() || null,
          body.issued_date || null,
          body.expires_date || null,
          String(body.file_path || "").trim() || null,
          Number(req.user?.id || 0) || null
        ]
      );
      res.status(201).json({ id: result?.insertId, message: "Certificate record saved." });
    })
  );

  app.post(
    "/api/public/content-reports",
    publicWriteRateLimit || ((req, res, next) => next()),
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      const filePath = String(body.reported_file_path || "").trim();
      const reason = String(body.reason || "other").trim();
      if (!filePath) return res.status(400).json({ error: "reported_file_path is required." });
      const ip = String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim();
      const result = await query(
        `INSERT INTO content_reports
          (reported_file_path, reported_by_user_id, reporter_ip, reason, details, institution_id, source)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          filePath,
          Number(req.user?.id || 0) || null,
          ip || null,
          reason,
          String(body.details || "").trim() || null,
          Number(body.institution_id || 0) || null,
          String(body.source || "user")
        ]
      );
      if (reason === "illegal_content" && auditLog) {
        await auditLog(req.user || { id: null, role: "PUBLIC" }, "illegal_content_report", "content_reports", result?.insertId, {
          file_path: filePath,
          reporter_ip: ip
        }).catch(() => {});
      }
      if (reason === "illegal_content") {
        try {
          const { dispatchSecurityAlert } = require("../src/services/securityAlertService");
          await dispatchSecurityAlert({
            subject: "URGENT: Illegal content report",
            message: `Illegal content reported for ${filePath}\nInstitution: ${body.institution_id || "unknown"}\nReporter IP: ${ip}`,
            institutionId: Number(body.institution_id || 0) || null,
            urgent: true
          });
        } catch (_) { /* non-blocking */ }
      }
      return res.status(201).json({ id: result?.insertId, urgent: reason === "illegal_content" });
    })
  );

  app.get(
    "/api/compliance/content-reports",
    ...adminGuard,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user?.institution_id || 0);
      const rows = await query(
        `SELECT id, reported_file_path, reason, details, status, source, created_at, reporter_ip
         FROM content_reports
         WHERE institution_id = ? OR institution_id IS NULL
         ORDER BY created_at DESC
         LIMIT 200`,
        [institutionId]
      );
      res.json({ reports: rows || [] });
    })
  );

  app.patch(
    "/api/compliance/content-reports/:id",
    ...adminGuard,
    asyncHandler(async (req, res) => {
      const reportId = Number(req.params.id || 0);
      const status = String(req.body?.status || "").trim().toLowerCase();
      const allowed = new Set(["open", "reviewing", "removed", "dismissed"]);
      if (!reportId || !allowed.has(status)) {
        return res.status(400).json({ error: "Valid report id and status (open|reviewing|removed|dismissed) required." });
      }
      const institutionId = Number(req.user?.institution_id || 0);
      const result = await query(
        `UPDATE content_reports SET status = ?
         WHERE id = ? AND (institution_id = ? OR institution_id IS NULL)
         LIMIT 1`,
        [status, reportId, institutionId]
      );
      if (!result?.affectedRows) return res.status(404).json({ error: "Report not found." });
      if (auditLog) {
        await auditLog(req.user, "content_report_status", "content_reports", reportId, { status }).catch(() => {});
      }
      res.json({ id: reportId, status });
    })
  );

  app.post(
    "/api/compliance/content-reports/:id/resolve",
    ...adminGuard,
    asyncHandler(async (req, res) => {
      const reportId = Number(req.params.id || 0);
      const action = String(req.body?.action || "").trim().toLowerCase();
      const notes = String(req.body?.notes || "").trim() || null;
      const statusMap = { approve: "dismissed", flag: "reviewing", remove: "removed" };
      const status = statusMap[action];
      if (!reportId || !status) {
        return res.status(400).json({ error: "Valid report id and action (approve|flag|remove) required." });
      }
      const institutionId = Number(req.user?.institution_id || 0);
      const result = await query(
        `UPDATE content_reports SET status = ?, details = CONCAT(COALESCE(details,''), ?)
         WHERE id = ? AND (institution_id = ? OR institution_id IS NULL)
         LIMIT 1`,
        [status, notes ? `\n[${action}] ${notes}` : "", reportId, institutionId]
      );
      if (!result?.affectedRows) return res.status(404).json({ error: "Report not found." });
      if (auditLog) {
        await auditLog(req.user, "content_report_resolve", "content_reports", reportId, { action, notes }).catch(() => {});
      }
      res.json({ id: reportId, status, action });
    })
  );
}

module.exports = { mountComplianceRoutes };
