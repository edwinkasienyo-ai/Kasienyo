"use strict";

const {
  MODULE_KEYS,
  PERMISSIONS,
  ROLES,
  asyncHandler,
  auditLog,
  auth,
  cleanValue,
  dayjs,
  enforceModuleAccess,
  enforcePermission,
  enforceRole,
  query,
  sendSimpleExcel,
  sendSimplePdf
} = require("../shared");

function registerAttendanceLegacyRoutes(app) {

  app.post(
    "/api/attendance/auto-class-register",
    auth,
    enforceModuleAccess(MODULE_KEYS.ATTENDANCE),
    enforceRole([ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER]),
    enforcePermission(PERMISSIONS.CREATE),
    asyncHandler(async (req, res) => {
      const { grade, stream, attendance_date } = req.body;
      const dateValue = attendance_date || dayjs().format("YYYY-MM-DD");
      const learners = await query(
        `SELECT id, full_name, grade, stream
         FROM learners
         WHERE institution_id = ? AND grade = ? AND (? IS NULL OR stream = ?)`,
        [req.user.institution_id, grade, stream || null, stream || null]
      );

      for (const learner of learners) {
        await query(
          `INSERT INTO attendance_records
            (institution_id, attendance_type, person_id, person_name, grade, stream, attendance_date, status, created_by_user_id)
           VALUES (?, 'Learner', ?, ?, ?, ?, ?, 'Present', ?)`,
          [
            req.user.institution_id,
            learner.id,
            learner.full_name,
            learner.grade,
            learner.stream,
            dateValue,
            req.user.id
          ]
        );
      }

      await auditLog(req.user, "AUTO_GENERATE_CLASS_REGISTER", "attendance_records", null, {
        grade,
        stream,
        date: dateValue,
        count: learners.length
      });
      res.json({ message: "Class register auto-generated.", count: learners.length });
    })
  );

  app.get(
    "/api/attendance/participants",
    auth,
    enforceModuleAccess(MODULE_KEYS.ATTENDANCE),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SYSTEM_ADMINISTRATOR, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const type = cleanValue(req.query?.type || "Teacher").toLowerCase();
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      if (type === "teacher") {
        const rows = await query(
          `SELECT id, full_name AS person_name, tsc_number, id_number
           FROM teacher_profiles
           WHERE institution_id = ?
           ORDER BY full_name ASC`,
          [institutionId]
        );
        return res.json({ rows });
      }
      if (type === "support staff" || type === "support_staff") {
        const rows = await query(
          `SELECT id, full_name AS person_name, staff_number, id_number
           FROM non_teaching_staff_profiles
           WHERE institution_id = ?
           ORDER BY full_name ASC`,
          [institutionId]
        );
        return res.json({ rows });
      }
      const rows = await query(
        `SELECT id, full_name AS person_name, admission_number, grade, stream
         FROM learners
         WHERE institution_id = ?
           AND (? = '' OR grade = ? OR form_name = ?)
           AND (? = '' OR stream = ?)
         ORDER BY full_name ASC`,
        [institutionId, grade, grade, grade, stream, stream]
      );
      return res.json({ rows });
    })
  );

  app.get(
    "/api/attendance/register",
    auth,
    enforceModuleAccess(MODULE_KEYS.ATTENDANCE),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SYSTEM_ADMINISTRATOR, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const type = cleanValue(req.query?.type || "").toLowerCase();
      const fromDate = cleanValue(req.query?.from_date || "");
      const toDate = cleanValue(req.query?.to_date || "");
      const grade = cleanValue(req.query?.grade || "");
      const stream = cleanValue(req.query?.stream || "");
      const whereParts = ["institution_id = ?"];
      const params = [institutionId];
      if (type) {
        whereParts.push("LOWER(attendance_type) = ?");
        params.push(type);
      }
      if (fromDate) {
        whereParts.push("DATE(attendance_date) >= DATE(?)");
        params.push(fromDate);
      }
      if (toDate) {
        whereParts.push("DATE(attendance_date) <= DATE(?)");
        params.push(toDate);
      }
      if (grade) {
        whereParts.push("(grade = ?)");
        params.push(grade);
      }
      if (stream) {
        whereParts.push("(stream = ?)");
        params.push(stream);
      }
      const rows = await query(
        `SELECT id, attendance_type, person_id, person_name, grade, stream, attendance_date, time_in, time_out, status, reason, comments
         FROM attendance_records
         WHERE ${whereParts.join(" AND ")}
         ORDER BY attendance_date DESC, person_name ASC`,
        params
      );
      res.json({ rows });
    })
  );

  app.get(
    "/api/attendance/register/export/:format",
    auth,
    enforceModuleAccess(MODULE_KEYS.ATTENDANCE),
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.SYSTEM_ADMINISTRATOR, ROLES.TEACHER]),
    asyncHandler(async (req, res) => {
      const format = cleanValue(req.params.format || "").toLowerCase();
      const registerResponse = await query(
        `SELECT attendance_type, person_id, person_name, grade, stream, attendance_date, time_in, time_out, status, reason, comments
         FROM attendance_records
         WHERE institution_id = ?
           AND (? = '' OR LOWER(attendance_type) = ?)
           AND (? = '' OR DATE(attendance_date) >= DATE(?))
           AND (? = '' OR DATE(attendance_date) <= DATE(?))
         ORDER BY attendance_date DESC, person_name ASC`,
        [
          Number(req.user.institution_id),
          cleanValue(req.query?.type || "").toLowerCase(),
          cleanValue(req.query?.type || "").toLowerCase(),
          cleanValue(req.query?.from_date || ""),
          cleanValue(req.query?.from_date || ""),
          cleanValue(req.query?.to_date || ""),
          cleanValue(req.query?.to_date || "")
        ]
      );
      if (format === "pdf") {
        return sendSimplePdf(
          res,
          `attendance-register-${dayjs().format("YYYYMMDDHHmmss")}`,
          registerResponse.map((row, index) => `${index + 1}. ${JSON.stringify(row)}`)
        );
      }
      if (format === "excel") {
        const headers = registerResponse.length ? Object.keys(registerResponse[0]) : ["No Data"];
        const rows = registerResponse.length ? registerResponse.map((row) => headers.map((header) => row[header])) : [];
        return sendSimpleExcel(res, `attendance-register-${dayjs().format("YYYYMMDDHHmmss")}`, headers, rows);
      }
      if (format === "word") {
        res.setHeader("Content-Type", "application/msword; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="attendance-register-${dayjs().format("YYYYMMDDHHmmss")}.doc"`);
        const content = registerResponse
          .map((row, index) => `${index + 1}. ${row.person_name || "-"} | ${row.attendance_type || "-"} | ${row.status || "-"} | ${row.attendance_date || "-"}`)
          .join("\n");
        return res.send(content || "No attendance records found.");
      }
      return res.status(400).json({ error: "Unsupported format. Use pdf, excel, or word." });
    })
  );
}

module.exports = { registerAttendanceLegacyRoutes };
