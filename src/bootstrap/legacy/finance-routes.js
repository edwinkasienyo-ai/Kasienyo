"use strict";

const {
  MODULE_KEYS,
  PERMISSIONS,
  ROLES,
  asyncHandler,
  auditLog,
  auth,
  cleanOptionalValue,
  cleanValue,
  dayjs,
  enforceModuleAccess,
  enforcePermission,
  enforceRole,
  normalizeRole,
  query
} = require("../shared");

function registerFinanceLegacyRoutes(app) {

  app.post(
    "/api/finance/session-sync",
    auth,
    enforceModuleAccess(MODULE_KEYS.FINANCE_FEE_PAYMENTS),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionId = req.user.institution_id;
      const academicYear = cleanValue(req.body?.academic_year);
      const termName = cleanValue(req.body?.term_name);
      const capitationReceived = Number(req.body?.capitation_received || 0);
      const feePaid = Number(req.body?.fee_paid || 0);
      const grantOther = Number(req.body?.grant_other || 0);
      const availableBalance = Number(req.body?.available_balance || 0);
      const outstandingBalance = Number(req.body?.outstanding_balance || 0);
      const liabilities = Number(req.body?.liabilities || 0);

      if (!academicYear || !termName) {
        return res.status(400).json({ error: "academic_year and term_name are required." });
      }

      const existing = await query(
        `SELECT id FROM finance_session_sync
         WHERE institution_id = ? AND academic_year_label = ? AND term_name = ?
         LIMIT 1`,
        [institutionId, academicYear, termName]
      );

      if (existing.length) {
        await query(
          `UPDATE finance_session_sync
           SET capitation_received = ?, fee_paid = ?, grant_other = ?, available_balance = ?,
               outstanding_balance = ?, liabilities = ?, updated_at = NOW()
           WHERE id = ?`,
          [
            capitationReceived,
            feePaid,
            grantOther,
            availableBalance,
            outstandingBalance,
            liabilities,
            existing[0].id
          ]
        );
      } else {
        await query(
          `INSERT INTO finance_session_sync
            (institution_id, academic_year_label, term_name, capitation_received, fee_paid, grant_other, available_balance, outstanding_balance, liabilities, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            institutionId,
            academicYear,
            termName,
            capitationReceived,
            feePaid,
            grantOther,
            availableBalance,
            outstandingBalance,
            liabilities,
            req.user.id
          ]
        );
      }

      await auditLog(req.user, "UPSERT_FINANCE_SESSION_SYNC", "finance_session_sync", null, {
        academic_year: academicYear,
        term_name: termName
      });

      res.json({ message: "Academic session finance synchronization saved successfully." });
    })
  );

  const {
    flattenVoteHeadTemplate,
    mergeStoredVoteHeads,
    groupVoteHeadsByAccount
  } = require("../../config/capitationVoteHeads");

  app.get(
    "/api/finance/capitation/vote-heads",
    auth,
    enforceModuleAccess(MODULE_KEYS.FINANCE_FEE_PAYMENTS),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id || 0);
      const academicYear = cleanValue(req.query?.academic_year || "");
      const termName = cleanValue(req.query?.term_name || "");
      if (!institutionId) return res.status(400).json({ error: "Institution scope is required." });
      const params = [institutionId];
      let sql = `SELECT vote_heads_json, capitation_received, academic_year_label, term_name FROM finance_session_sync WHERE institution_id = ?`;
      if (academicYear) {
        sql += " AND academic_year_label = ?";
        params.push(academicYear);
      }
      if (termName) {
        sql += " AND term_name = ?";
        params.push(termName);
      }
      sql += " ORDER BY id DESC LIMIT 1";
      const rows = await query(sql, params);
      let stored = [];
      if (rows[0]?.vote_heads_json) {
        try {
          stored = JSON.parse(String(rows[0].vote_heads_json));
        } catch (_) {
          stored = [];
        }
      }
      const voteHeads = mergeStoredVoteHeads(stored);
      res.json({
        accounts: groupVoteHeadsByAccount(voteHeads),
        voteHeads,
        template: flattenVoteHeadTemplate(),
        capitation_received: Number(rows[0]?.capitation_received || 0),
        academic_year_label: rows[0]?.academic_year_label || academicYear || null,
        term_name: rows[0]?.term_name || termName || null
      });
    })
  );

  app.post(
    "/api/finance/capitation/vote-heads",
    auth,
    enforceModuleAccess(MODULE_KEYS.FINANCE_FEE_PAYMENTS),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id || 0);
      const academicYear = cleanValue(req.body?.academic_year);
      const termName = cleanValue(req.body?.term_name);
      const voteHeads = Array.isArray(req.body?.vote_heads) ? req.body.vote_heads : [];
      const capitationReceived = Number(req.body?.capitation_received || 0);
      if (!institutionId || !academicYear || !termName) {
        return res.status(400).json({ error: "academic_year and term_name are required." });
      }
      const existing = await query(
        `SELECT id FROM finance_session_sync WHERE institution_id = ? AND academic_year_label = ? AND term_name = ? LIMIT 1`,
        [institutionId, academicYear, termName]
      );
      const json = JSON.stringify(voteHeads);
      if (existing.length) {
        await query(
          `UPDATE finance_session_sync SET vote_heads_json = ?, capitation_received = ?, updated_at = NOW() WHERE id = ?`,
          [json, capitationReceived, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO finance_session_sync
            (institution_id, academic_year_label, term_name, capitation_received, vote_heads_json, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [institutionId, academicYear, termName, capitationReceived, json, req.user.id]
        );
      }
      await auditLog(req.user, "SAVE_CAPITATION_VOTE_HEADS", "finance_session_sync", null, {
        academic_year: academicYear,
        term_name: termName,
        vote_head_count: voteHeads.length
      });
      res.json({ message: "Capitation vote heads saved successfully.", saved: true });
    })
  );

  app.post(
    "/api/finance/capitation/upload",
    auth,
    enforceModuleAccess(MODULE_KEYS.FINANCE_FEE_PAYMENTS),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.ICT_MANAGER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id || 0);
      const academicYear = cleanValue(req.body?.academic_year);
      const termName = cleanValue(req.body?.term_name);
      const voteHeads = Array.isArray(req.body?.vote_heads) ? req.body.vote_heads : [];
      if (!institutionId || !academicYear || !termName) {
        return res.status(400).json({ error: "academic_year, term_name and vote_heads are required." });
      }
      const capitationReceived = voteHeads.reduce((sum, row) => sum + Number(row.amount || 0), 0);
      const existing = await query(
        `SELECT id FROM finance_session_sync WHERE institution_id = ? AND academic_year_label = ? AND term_name = ? LIMIT 1`,
        [institutionId, academicYear, termName]
      );
      const json = JSON.stringify(voteHeads);
      if (existing.length) {
        await query(
          `UPDATE finance_session_sync SET vote_heads_json = ?, capitation_received = ?, updated_at = NOW() WHERE id = ?`,
          [json, capitationReceived, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO finance_session_sync
            (institution_id, academic_year_label, term_name, capitation_received, vote_heads_json, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [institutionId, academicYear, termName, capitationReceived, json, req.user.id]
        );
      }
      res.json({
        message: "Capitation records uploaded successfully.",
        capitation_received: capitationReceived,
        vote_head_count: voteHeads.length
      });
    })
  );

  app.post(
    "/api/finance/payroll/auto-generate",
    auth,
    enforceModuleAccess(MODULE_KEYS.FINANCE_PAYROLL),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const payrollMonth = cleanValue(req.body?.payroll_month) || dayjs().format("MMMM");
      const payrollYear = Number(req.body?.payroll_year || dayjs().year());
      const basicSalary = Number(req.body?.basic_salary || 0);
      const allowances = Number(req.body?.allowances || 0);
      const deductions = Number(req.body?.deductions || 0);
      const paymentStatus = cleanValue(req.body?.payment_status) || "Pending";
      const paymentDate = cleanOptionalValue(req.body?.payment_date) || null;
      const remarks = cleanOptionalValue(req.body?.remarks);
      const netSalary = basicSalary + allowances - deductions;

      const teachers = await query(
        `SELECT id, full_name, tsc_number staff_number, id_number
         FROM teacher_profiles
         WHERE institution_id = ?`,
        [req.user.institution_id]
      );
      const nonTeaching = await query(
        `SELECT id, full_name, staff_number, id_number
         FROM non_teaching_staff_profiles
         WHERE institution_id = ?`,
        [req.user.institution_id]
      );
      const records = [
        ...teachers.map((row) => ({ ...row, staff_profile_type: "Teacher" })),
        ...nonTeaching.map((row) => ({ ...row, staff_profile_type: "Non-Teaching Staff" }))
      ];
      if (!records.length) {
        return res.status(400).json({ error: "No teacher or non-teaching staff records found for payroll generation." });
      }

      for (const item of records) {
        // eslint-disable-next-line no-await-in-loop
        await query(
          `INSERT INTO finance_payroll_records
            (institution_id, staff_profile_type, staff_profile_id, staff_name, staff_number, id_number, payroll_month, payroll_year,
             basic_salary, allowances, deductions, net_salary, payment_status, payment_date, remarks, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.institution_id,
            item.staff_profile_type,
            item.id,
            item.full_name,
            item.staff_number || null,
            item.id_number || null,
            payrollMonth,
            payrollYear,
            basicSalary,
            allowances,
            deductions,
            netSalary,
            paymentStatus,
            paymentDate,
            remarks,
            req.user.id
          ]
        );
      }

      await auditLog(req.user, "AUTO_GENERATE_PAYROLL", "finance_payroll_records", null, {
        payroll_month: payrollMonth,
        payroll_year: payrollYear,
        generated_count: records.length
      });
      res.status(201).json({
        message: "Payroll records auto-generated.",
        generated_count: records.length,
        payroll_month: payrollMonth,
        payroll_year: payrollYear
      });
    })
  );

  app.post(
    "/api/finance/salary-advances/auto-process",
    auth,
    enforceModuleAccess(MODULE_KEYS.FINANCE_SALARY_ADVANCE),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.NON_TEACHING_STAFF]),
    enforcePermission(PERMISSIONS.UPDATE),
    asyncHandler(async (req, res) => {
      const requestId = Number(req.body?.request_id);
      if (!requestId) {
        return res.status(400).json({ error: "request_id is required." });
      }
      const decision = cleanValue(req.body?.decision).toLowerCase();
      if (!["approve", "reject"].includes(decision)) {
        return res.status(400).json({ error: "decision must be approve or reject." });
      }
      const amountApproved = Number(req.body?.amount_approved || 0);
      const deductionPlan = cleanOptionalValue(req.body?.deduction_plan);
      const rows = await query(
        `SELECT id, institution_id, staff_name, amount_requested, approval_status
         FROM finance_salary_advances
         WHERE id = ? AND institution_id = ?
         LIMIT 1`,
        [requestId, req.user.institution_id]
      );
      if (!rows.length) {
        return res.status(404).json({ error: "Salary advance request not found." });
      }
      const target = rows[0];
      if (target.approval_status === "Approved" || target.approval_status === "Rejected") {
        return res.status(409).json({ error: "Salary advance request already processed." });
      }

      const approvalStatus = decision === "approve" ? "Approved" : "Rejected";
      const approvedAmount = decision === "approve" ? (amountApproved > 0 ? amountApproved : Number(target.amount_requested || 0)) : 0;
      await query(
        `UPDATE finance_salary_advances
         SET approval_status = ?,
             approved_by_user_id = ?,
             approved_at = NOW(),
             amount_approved = ?,
             processing_status = ?,
             processed_date = ?,
             repayment_status = ?,
             deduction_plan = ?,
             updated_at = NOW()
         WHERE id = ? AND institution_id = ?`,
        [
          approvalStatus,
          req.user.id,
          approvedAmount,
          decision === "approve" ? "Processed" : "Declined",
          decision === "approve" ? dayjs().format("YYYY-MM-DD HH:mm:ss") : null,
          decision === "approve" ? "In Progress" : "Not Applicable",
          deductionPlan,
          requestId,
          req.user.institution_id
        ]
      );
      await auditLog(req.user, "PROCESS_SALARY_ADVANCE", "finance_salary_advances", requestId, {
        decision,
        approved_amount: approvedAmount
      });
      res.json({
        message: `Salary advance ${decision === "approve" ? "approved" : "rejected"} successfully.`,
        request_id: requestId,
        staff_name: target.staff_name,
        approval_status: approvalStatus,
        amount_approved: approvedAmount
      });
    })
  );

  // === rev44: Fee Status per learner (roll-up of fee structure vs payments) ===
  app.get(
    "/api/finance/fee-status",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      const year = Number(req.query?.year || new Date().getFullYear());
      const role = normalizeRole(req.user.role);
      let learnerFilter = "";
      const params = [institutionId];
      if (role === ROLES.PARENT || role === ROLES.LEARNER) {
        learnerFilter = " AND l.id = ?";
        params.push(Number(req.user.learner_id || 0));
      } else {
        if (grade) { learnerFilter += " AND l.grade = ?"; params.push(grade); }
        if (stream) { learnerFilter += " AND l.stream = ?"; params.push(stream); }
      }
      const rows = await query(
        `SELECT
           l.id AS learner_id,
           l.full_name,
           l.admission_number,
           l.grade,
           l.stream,
           COALESCE((SELECT SUM(amount_required) FROM finance_fee_structures
                     WHERE institution_id = l.institution_id
                       AND grade = l.grade
                       AND (stream = l.stream OR stream IS NULL OR stream = '')
                       AND year = ?), 0) AS required,
           COALESCE((SELECT SUM(amount_paid) FROM finance_fee_payments
                     WHERE institution_id = l.institution_id
                       AND learner_id = l.id), 0) AS paid
         FROM learners l
         WHERE l.institution_id = ? ${learnerFilter}
         ORDER BY l.full_name ASC`,
        [year, ...params]
      );
      const balance = rows.map((r) => ({
        ...r,
        required: Number(r.required || 0),
        paid: Number(r.paid || 0),
        balance: Number(r.required || 0) - Number(r.paid || 0)
      }));
      res.json({ year, grade, stream, balance });
    })
  );

  // === rev44: Procurement document QR code (returns data URL PNG) ===
  app.get(
    "/api/finance/procurement/:id/qr.png",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const rows = await query(
        `SELECT * FROM finance_procurement_records WHERE id = ? AND institution_id = ? LIMIT 1`,
        [id, institutionId]
      );
      if (!rows.length) return res.status(404).json({ error: "Procurement record not found." });
      const row = rows[0];
      const payload = [
        `IMIS Procurement QR`,
        `Institution ID: ${institutionId}`,
        `Document: ${row.document_type || "-"}`,
        `Reference: ${row.document_number || row.reference_number || row.id}`,
        `Supplier: ${row.supplier_name || "-"}`,
        `Amount: ${row.amount || 0}`,
        `Due: ${row.due_date || "-"}`,
        `Issued: ${row.issue_date || row.created_at}`
      ].join("\n");
      try {
        const QRCode = require("qrcode");
        const buf = await QRCode.toBuffer(payload, { type: "png", margin: 1, width: 260 });
        res.set("Content-Type", "image/png");
        res.set("Cache-Control", "no-store");
        return res.send(buf);
      } catch (err) {
        return res.status(500).json({ error: "QR generation failed: " + (err?.message || "unknown") });
      }
    })
  );
}

module.exports = { registerFinanceLegacyRoutes };
