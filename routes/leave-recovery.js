"use strict";

const leaveRecovery = require("../src/services/leaveRecoveryService");
const { query } = require("../src/config/db");

function registerLeaveRoutes(app, basePath, deps) {
  const { auth, asyncHandler, enforceRole, ROLES } = deps;
  const hrRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES?.HEAD_OF_DEPARTMENT,
    ROLES?.TEACHER
  ].filter(Boolean);

  const approverRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION,
    "PRINCIPAL",
    "DEPUTY_PRINCIPAL"
  ].filter(Boolean);

  const adminRoles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION
  ].filter(Boolean);

  function inst(req) {
    return Number(req.query?.institution_id || req.body?.institution_id || req.user?.institution_id || 0);
  }

  const ensureLeaveTables = asyncHandler(async (_req, _res, next) => {
    await leaveRecovery.ensureLeaveRecoveryTables();
    next();
  });

  app.get(`${basePath}/leave-types`, auth, ensureLeaveTables, asyncHandler(async (_req, res) => {
    res.json({ leave_types: leaveRecovery.LEAVE_TYPES });
  }));

  app.get(`${basePath}/staff-categories`, auth, ensureLeaveTables, asyncHandler(async (_req, res) => {
    res.json({ staff_categories: leaveRecovery.STAFF_CATEGORIES });
  }));

  app.get(`${basePath}/status-workflow`, auth, ensureLeaveTables, asyncHandler(async (_req, res) => {
    res.json({ statuses: leaveRecovery.STATUS_WORKFLOW, approval_stages: leaveRecovery.APPROVAL_STAGES });
  }));

  app.get(`${basePath}/leave/dashboard`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.getLeaveDashboard(inst(req)));
  }));

  app.get(`${basePath}/recovery/dashboard`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.getRecoveryDashboard(inst(req)));
  }));

  app.get(`${basePath}/leave/applications`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const rows = await leaveRecovery.listApplications(inst(req), {
      status: req.query?.status || null,
      pending_approval: req.query?.pending === "1"
    });
    res.json({ rows });
  }));

  app.get(`${basePath}/leave/applications/:id`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const row = await leaveRecovery.getApplication(Number(req.params.id), inst(req));
    if (!row) return res.status(404).json({ error: "Leave request not found." });
    res.json({ row });
  }));

  app.post(`${basePath}/leave/applications`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.createApplication(inst(req), req.body, req.user);
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    res.status(201).json({ message: result.message || "Leave application saved.", ...result });
  }));

  app.put(`${basePath}/leave/applications/:id`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.updateApplication(Number(req.params.id), inst(req), req.body, req.user);
    if (!result) return res.status(404).json({ error: "Leave request not found." });
    res.json({ message: "Leave application updated.", ...result });
  }));

  app.delete(`${basePath}/leave/applications/:id`, auth, ensureLeaveTables, enforceRole?.(adminRoles), asyncHandler(async (req, res) => {
    await leaveRecovery.softDeleteApplication(Number(req.params.id), inst(req), req.user);
    res.json({ message: "Leave request archived." });
  }));

  app.get(`${basePath}/leave/my`, auth, ensureLeaveTables, asyncHandler(async (req, res) => {
    const rows = await leaveRecovery.listApplications(inst(req), { applicant_user_id: req.user?.id });
    res.json({ rows });
  }));

  app.get(`${basePath}/leave/approvals`, auth, ensureLeaveTables, enforceRole?.(approverRoles), asyncHandler(async (req, res) => {
    const rows = await leaveRecovery.listApplications(inst(req), { pending_approval: true });
    res.json({ rows });
  }));

  app.put(`${basePath}/leave/applications/:id/decide`, auth, ensureLeaveTables, enforceRole?.(approverRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.decideApplication(Number(req.params.id), inst(req), req.body, req.user);
    if (result.error) return res.status(result.status || 404).json({ error: result.error });
    res.json({ message: result.message || `Leave ${result.status.toLowerCase()}.`, ...result });
  }));

  app.post(`${basePath}/leave/application-preview/pdf`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const { sendLeaveApplicationPdf, formatPrintTimestamp } = require("../src/services/exportService");
    const institutionId = inst(req);
    let headerMeta = null;
    try {
      const rows = await query(
        `SELECT institution_name, postal_code, postal_address, town, county, letterhead_file_path FROM institutions WHERE id = ? LIMIT 1`,
        [institutionId]
      );
      const instRow = rows[0] || {};
      const isJoelOmino =
        Number(institutionId) === 3 || /joel\s*omino/i.test(String(instRow.institution_name || ""));
      if (isJoelOmino) {
        headerMeta = {
          institution_id: institutionId,
          institution_name: instRow.institution_name,
          po_box: instRow.postal_code ? `PO BOX ${String(instRow.postal_code).replace(/\D/g, "")}-40100` : "PO BOX 4286-40100",
          town: instRow.town || instRow.county || "KISUMU",
          document_title: "LEAVE APPLICATION FORM",
          letterhead_file_path: instRow.letterhead_file_path || ""
        };
      }
    } catch (_) {
      /* optional header */
    }
    const printMeta = {
      printed_by: String(req.user?.full_name || req.user?.username || "User"),
      printed_at: formatPrintTimestamp()
    };
    return sendLeaveApplicationPdf(res, req.body || {}, headerMeta, printMeta);
  }));

  app.post(`${basePath}/leave/projected-lessons`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.projectLessonsDuringLeave(inst(req), req.user, req.body));
  }));

  app.post(`${basePath}/leave/conflicts/check`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.checkConflicts(inst(req), req.body));
  }));

  app.get(`${basePath}/leave/balances`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const rows = await leaveRecovery.listBalances(inst(req));
    res.json({ rows });
  }));

  app.put(`${basePath}/leave/balances`, auth, ensureLeaveTables, enforceRole?.(adminRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.upsertBalance(inst(req), req.body, req.user);
    res.json({ message: "Balance saved.", ...result });
  }));

  app.get(`${basePath}/leave/calendar`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.getCalendar(inst(req), req.query?.month));
  }));

  app.get(`${basePath}/leave/handover`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.listHandover(inst(req)));
  }));

  app.post(`${basePath}/leave/handover`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.saveHandover(inst(req), req.body, req.user);
    res.status(201).json({ message: "Handover saved.", ...result });
  }));

  app.get(`${basePath}/leave/analytics`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.getAnalytics(inst(req)));
  }));

  app.get(`${basePath}/leave/reports/:format`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const format = String(req.params.format || "csv").toLowerCase();
    const report = await leaveRecovery.exportReport(inst(req), format);
    if (format === "csv") {
      res.setHeader("Content-Type", report.content_type);
      res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
      return res.send(report.body);
    }
    if (format === "print" || format === "html") {
      res.setHeader("Content-Type", "text/html");
      return res.send(report.body);
    }
    res.json(report);
  }));

  app.get(`${basePath}/leave/policies`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const rows = await leaveRecovery.listPolicies(inst(req));
    res.json({ rows });
  }));

  app.post(`${basePath}/leave/policies`, auth, ensureLeaveTables, enforceRole?.(adminRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.savePolicy(inst(req), req.body, req.user);
    res.status(201).json({ message: "Policy saved.", ...result });
  }));

  app.put(`${basePath}/leave/policies/:id`, auth, ensureLeaveTables, enforceRole?.(adminRoles), asyncHandler(async (req, res) => {
    const result = await leaveRecovery.savePolicy(inst(req), { ...req.body, id: Number(req.params.id) }, req.user);
    res.json({ message: "Policy updated.", ...result });
  }));

  app.get(`${basePath}/leave/audit`, auth, ensureLeaveTables, enforceRole?.(adminRoles), asyncHandler(async (req, res) => {
    const rows = await leaveRecovery.listAudit(inst(req), req.query?.limit);
    res.json({ rows });
  }));

  app.get(`${basePath}/leave/ai/recommendations`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.getAiRecommendations(inst(req)));
  }));

  app.post(`${basePath}/leave/seed-demo`, auth, ensureLeaveTables, enforceRole?.(adminRoles), asyncHandler(async (req, res) => {
    res.json(await leaveRecovery.seedDemoData(inst(req), req.user));
  }));

  app.get(`${basePath}/recovery/register`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT * FROM lesson_recovery_records WHERE institution_id = ? ORDER BY date_missed DESC, id DESC LIMIT 300`,
      [inst(req)]
    );
    res.json({ rows });
  }));

  app.post(`${basePath}/recovery/plan`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const recoveryNumber = leaveRecovery.nextCode("RCV");
    await query(
      `INSERT INTO lesson_recovery_records
        (institution_id, recovery_number, leave_request_id, teacher_name, grade_name, stream_name, learning_area,
         date_missed, lesson_time, reason_missed, lessons_lost, recovery_date, recovery_time,
         recovery_method, venue, status, learners_expected)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        inst(req),
        recoveryNumber,
        req.body?.leave_request_id || null,
        req.body?.teacher_name || req.user?.full_name,
        req.body?.grade_name || null,
        req.body?.stream_name || null,
        req.body?.learning_area || null,
        req.body?.date_missed,
        req.body?.lesson_time || null,
        req.body?.reason_missed || null,
        Number(req.body?.lessons_lost || 1),
        req.body?.recovery_date || null,
        req.body?.recovery_time || null,
        req.body?.recovery_method || null,
        req.body?.venue || null,
        req.body?.submit ? "Submitted" : "Draft",
        Number(req.body?.learners_expected || 0) || null
      ]
    );
    res.status(201).json({ message: "Recovery plan saved.", recovery_number: recoveryNumber });
  }));

  app.get(`${basePath}/leave/substitutes`, auth, ensureLeaveTables, enforceRole?.(hrRoles), asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT s.*, l.applicant_name, l.request_number FROM hr_leave_substitutes s
       JOIN hr_leave_requests l ON l.id = s.leave_request_id
       WHERE s.institution_id = ? AND s.deleted_at IS NULL ORDER BY s.id DESC LIMIT 200`,
      [inst(req)]
    );
    res.json({ rows });
  }));
}

function mountLeaveRecovery(app, deps = {}) {
  const { auth } = deps;
  if (!app || !auth) return;
  registerLeaveRoutes(app, "/api/leave-recovery", deps);
  registerLeaveRoutes(app, "/api/leave-time-off", deps);
}

module.exports = { mountLeaveRecovery, registerLeaveRoutes };
