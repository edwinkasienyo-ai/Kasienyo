/**
 * IMIS Assignments & Learning Resources API (rev298).
 */
const softDeleteService = require("../src/services/softDeleteService");
const REV = "rev305";

function cleanValue(v) {
  return String(v ?? "").trim();
}

function cleanOptional(v) {
  const s = cleanValue(v);
  return s || null;
}

function toNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseTruthy(v) {
  if (v === true || v === 1) return true;
  const s = String(v ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

async function ensureAssignmentTables(query) {
  await query(`
    CREATE TABLE IF NOT EXISTS assignments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      title VARCHAR(255) NOT NULL,
      assignment_code VARCHAR(64) NULL,
      learning_area VARCHAR(120) NULL,
      grade VARCHAR(40) NULL,
      stream VARCHAR(40) NULL,
      teacher_name VARCHAR(160) NULL,
      assignment_type VARCHAR(40) NOT NULL DEFAULT 'homework',
      academic_year VARCHAR(20) NULL,
      term VARCHAR(40) NULL,
      week_number INT NULL,
      start_date DATE NULL,
      due_date DATE NULL,
      total_marks DECIMAL(8,2) DEFAULT 0,
      instructions TEXT NULL,
      content_json JSON NULL,
      resource_attachments_json JSON NULL,
      status VARCHAR(40) DEFAULT 'draft',
      published_at DATETIME NULL,
      is_holiday_task TINYINT(1) DEFAULT 0,
      is_project TINYINT(1) DEFAULT 0,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_assignments_inst (institution_id),
      KEY idx_assignments_type (assignment_type),
      KEY idx_assignments_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS assignment_submissions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      assignment_id BIGINT UNSIGNED NOT NULL,
      learner_id BIGINT UNSIGNED NULL,
      learner_name VARCHAR(160) NULL,
      submission_type VARCHAR(40) DEFAULT 'upload',
      answer_text TEXT NULL,
      attachment_path VARCHAR(512) NULL,
      status VARCHAR(40) DEFAULT 'pending',
      score DECIMAL(8,2) NULL,
      feedback TEXT NULL,
      submitted_at DATETIME NULL,
      marked_at DATETIME NULL,
      marked_by BIGINT UNSIGNED NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_asgn_sub_inst (institution_id),
      KEY idx_asgn_sub_assignment (assignment_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS assignment_notes (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      grade VARCHAR(40) NULL,
      learning_area VARCHAR(120) NULL,
      topic VARCHAR(160) NULL,
      title VARCHAR(255) NOT NULL,
      note_body TEXT NULL,
      attachments_json JSON NULL,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_asgn_notes_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS assignment_templates (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      template_name VARCHAR(160) NOT NULL,
      template_type VARCHAR(40) NOT NULL DEFAULT 'homework',
      body_html TEXT NULL,
      metadata_json JSON NULL,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_asgn_tpl_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS assignment_audit (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      entity_type VARCHAR(40) NOT NULL,
      entity_id BIGINT UNSIGNED NULL,
      action VARCHAR(60) NOT NULL,
      actor_user_id BIGINT UNSIGNED NULL,
      detail_json JSON NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_asgn_audit_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function logAssignmentAudit(query, req, entityType, entityId, action, detail = {}) {
  try {
    await query(
      `INSERT INTO assignment_audit (institution_id, entity_type, entity_id, action, actor_user_id, detail_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        Number(req.user?.institution_id || 0),
        entityType,
        entityId ? Number(entityId) : null,
        action,
        Number(req.user?.id || 0) || null,
        JSON.stringify(detail || {})
      ]
    );
  } catch (_) { /* noop */ }
}

async function stubNotifyAssignment(req, query, { subject, message, channels = ["email", "sms"] }) {
  const institutionId = Number(req.user?.institution_id || 0);
  const payload = { subject, message, channels, institution_id: institutionId, stub: true };
  await logAssignmentAudit(query, req, "notification", null, "NOTIFY_STUB", payload);
  return payload;
}

function mountAssignmentsHub(app, deps = {}) {
  const {
    auth,
    asyncHandler,
    enforceModuleAccess,
    enforceRole,
    enforcePermission,
    PERMISSIONS,
    MODULE_KEYS,
    ROLES,
    query,
    auditLog
  } = deps;
  if (!app || !auth || !query) return;

  const moduleKey = MODULE_KEYS?.ACADEMIC_EXAMS || "academic-exams";
  const roles = [
    ROLES?.SUPER_SYSTEM_DEVELOPER,
    ROLES?.SYSTEM_DEVELOPER,
    ROLES?.ADMIN,
    ROLES?.HEAD_OF_INSTITUTION,
    ROLES?.ICT_MANAGER,
    ROLES?.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES?.SYSTEM_ADMINISTRATOR,
    ROLES?.TEACHER,
    ROLES?.LEARNER,
    ROLES?.PARENT,
    ROLES?.GUARDIAN
  ].filter(Boolean);

  const guard = [
    auth,
    enforceModuleAccess?.(moduleKey),
    enforceRole?.(roles)
  ].filter(Boolean);

  const writeGuard = [
    ...guard,
    enforcePermission?.(PERMISSIONS?.CREATE || PERMISSIONS?.UPDATE)
  ].filter(Boolean);

  app.get(
    "/api/assignments/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      await ensureAssignmentTables(query);
      res.json({ rev: REV, status: "ok" });
    })
  );

  app.get(
    "/api/assignments/dashboard",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const statsRows = await query(
        `SELECT
           COUNT(*) total,
           SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) active,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) completed,
           SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) pending,
           SUM(CASE WHEN status = 'published' AND due_date IS NOT NULL AND due_date < CURDATE() THEN 1 ELSE 0 END) overdue,
           SUM(CASE WHEN is_holiday_task = 1 THEN 1 ELSE 0 END) holiday_tasks,
           SUM(CASE WHEN is_project = 1 THEN 1 ELSE 0 END) projects
         FROM assignments WHERE institution_id = ?`,
        [institutionId]
      ).catch(() => []);
      const stats = statsRows[0] || {};
      const subStatsRows = await query(
        `SELECT
           COUNT(*) total_submissions,
           SUM(CASE WHEN status IN ('submitted','marked','approved') THEN 1 ELSE 0 END) submitted,
           SUM(CASE WHEN status IN ('pending','missing') THEN 1 ELSE 0 END) unsubmitted,
           AVG(CASE WHEN score IS NOT NULL THEN score ELSE NULL END) avg_score
         FROM assignment_submissions WHERE institution_id = ?`,
        [institutionId]
      ).catch(() => []);
      const subStats = subStatsRows[0] || {};
      const noteCountRows = await query(
        `SELECT COUNT(*) notes FROM assignment_notes WHERE institution_id = ?`,
        [institutionId]
      ).catch(() => []);
      const noteCount = noteCountRows[0] || { notes: 0 };
      const total = toNum(stats?.total);
      const submitted = toNum(subStats?.submitted);
      const totalSub = toNum(subStats?.total_submissions);
      res.json({
        total,
        active: toNum(stats?.active),
        completed: toNum(stats?.completed),
        pending: toNum(stats?.pending),
        overdue: toNum(stats?.overdue),
        submitted,
        unsubmitted: toNum(subStats?.unsubmitted),
        avg_submission_rate: totalSub ? Math.round((submitted / totalSub) * 100) : 0,
        avg_score: Math.round(toNum(subStats?.avg_score) * 10) / 10,
        notes: toNum(noteCount?.notes),
        holiday_tasks: toNum(stats?.holiday_tasks),
        projects: toNum(stats?.projects),
        by_type: await query(
          `SELECT assignment_type, COUNT(*) count FROM assignments WHERE institution_id = ? GROUP BY assignment_type`,
          [institutionId]
        ).catch(() => []),
        trend: await query(
          `SELECT DATE(created_at) day, COUNT(*) count FROM assignments
           WHERE institution_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
           GROUP BY DATE(created_at) ORDER BY day ASC`,
          [institutionId]
        ).catch(() => [])
      });
    })
  );

  app.get(
    "/api/assignments",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const type = cleanOptional(req.query?.type || req.query?.assignment_type);
      const status = cleanOptional(req.query?.status);
      const params = [institutionId];
      let clause = "";
      if (type) {
        clause += " AND assignment_type = ? ";
        params.push(type);
      }
      if (status) {
        clause += " AND status = ? ";
        params.push(status);
      }
      const rows = await query(
        `SELECT * FROM assignments WHERE institution_id = ? ${clause} ORDER BY updated_at DESC, id DESC LIMIT 500`,
        params
      );
      res.json({ assignments: rows });
    })
  );

  app.get(
    "/api/assignments/:id(\\d+)",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const [row] = await query(
        `SELECT * FROM assignments WHERE id = ? AND institution_id = ? LIMIT 1`,
        [req.params.id, institutionId]
      );
      if (!row) return res.status(404).json({ error: "Assignment not found." });
      res.json(row);
    })
  );

  app.post(
    "/api/assignments",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const title = cleanValue(req.body?.title);
      if (!title) return res.status(400).json({ error: "title is required." });
      const assignmentType = cleanValue(req.body?.assignment_type || "homework").toLowerCase();
      const result = await query(
        `INSERT INTO assignments
         (institution_id, title, assignment_code, learning_area, grade, stream, teacher_name,
          assignment_type, academic_year, term, week_number, start_date, due_date, total_marks,
          instructions, content_json, resource_attachments_json, status, is_holiday_task, is_project, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          title,
          cleanOptional(req.body?.assignment_code),
          cleanOptional(req.body?.learning_area),
          cleanOptional(req.body?.grade),
          cleanOptional(req.body?.stream),
          cleanOptional(req.body?.teacher_name),
          assignmentType,
          cleanOptional(req.body?.academic_year),
          cleanOptional(req.body?.term),
          req.body?.week_number ? Number(req.body.week_number) : null,
          cleanOptional(req.body?.start_date),
          cleanOptional(req.body?.due_date),
          toNum(req.body?.total_marks),
          cleanOptional(req.body?.instructions),
          req.body?.content_json ? JSON.stringify(req.body.content_json) : null,
          req.body?.resource_attachments ? JSON.stringify(req.body.resource_attachments) : null,
          cleanValue(req.body?.status || "draft"),
          parseTruthy(req.body?.is_holiday_task) ? 1 : 0,
          parseTruthy(req.body?.is_project) || assignmentType.includes("project") ? 1 : 0,
          Number(req.user.id || 0) || null
        ]
      );
      await logAssignmentAudit(query, req, "assignment", result.insertId, "CREATE", { title });
      if (auditLog) await auditLog(req.user, "ASSIGNMENT_CREATE", "assignments", result.insertId, { title }).catch(() => {});
      await stubNotifyAssignment(req, query, {
        subject: `New ${assignmentType}: ${title}`,
        message: `Assignment "${title}" created.`
      });
      res.status(201).json({ id: result.insertId, message: "Assignment saved." });
    })
  );

  app.put(
    "/api/assignments/:id(\\d+)",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const id = Number(req.params.id || 0);
      const [existing] = await query(
        `SELECT id FROM assignments WHERE id = ? AND institution_id = ? LIMIT 1`,
        [id, institutionId]
      );
      if (!existing) return res.status(404).json({ error: "Assignment not found." });
      const fields = [
        "title", "assignment_code", "learning_area", "grade", "stream", "teacher_name",
        "assignment_type", "academic_year", "term", "week_number", "start_date", "due_date",
        "total_marks", "instructions", "status"
      ];
      const sets = [];
      const params = [];
      fields.forEach((f) => {
        if (Object.prototype.hasOwnProperty.call(req.body || {}, f)) {
          sets.push(`${f} = ?`);
          params.push(req.body[f]);
        }
      });
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "instructions")) {
        /* already added */
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "content_json")) {
        sets.push("content_json = ?");
        params.push(JSON.stringify(req.body.content_json));
      }
      if (Object.prototype.hasOwnProperty.call(req.body || {}, "resource_attachments")) {
        sets.push("resource_attachments_json = ?");
        params.push(JSON.stringify(req.body.resource_attachments));
      }
      if (!sets.length) return res.status(400).json({ error: "No fields to update." });
      sets.push("updated_by = ?");
      params.push(Number(req.user.id || 0) || null);
      params.push(id, institutionId);
      await query(`UPDATE assignments SET ${sets.join(", ")} WHERE id = ? AND institution_id = ?`, params);
      await logAssignmentAudit(query, req, "assignment", id, "UPDATE", req.body);
      res.json({ message: "Assignment updated.", id });
    })
  );

  app.delete(
    "/api/assignments/:id(\\d+)",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const id = Number(req.params.id || 0);
      const [row] = await query(`SELECT * FROM assignments WHERE id = ? AND institution_id = ? LIMIT 1`, [id, institutionId]);
      if (!row) return res.status(404).json({ error: "Assignment not found." });
      await query(`DELETE FROM assignment_submissions WHERE assignment_id = ? AND institution_id = ?`, [id, institutionId]);
      const result = await softDeleteService.softDeleteRecord({
        table: "assignments",
        id,
        userId: req.user.id,
        institutionId,
        entityType: "assignments",
        snapshot: row,
        deletedByRole: req.user?.role
      });
      await logAssignmentAudit(query, req, "assignment", id, "DELETE", { soft_delete: true, recycle_bin_id: result.recycle_bin_id });
      res.json({ message: "Assignment soft-deleted.", recycle_bin_id: result.recycle_bin_id });
    })
  );

  app.post(
    "/api/assignments/:id(\\d+)/publish",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const id = Number(req.params.id || 0);
      const publish = !parseTruthy(req.body?.unpublish);
      await query(
        `UPDATE assignments SET status = ?, published_at = ${publish ? "NOW()" : "NULL"} WHERE id = ? AND institution_id = ?`,
        [publish ? "published" : "draft", id, institutionId]
      );
      await logAssignmentAudit(query, req, "assignment", id, publish ? "PUBLISH" : "UNPUBLISH", {});
      res.json({ message: publish ? "Assignment published." : "Assignment unpublished." });
    })
  );

  app.post(
    "/api/assignments/:id(\\d+)/duplicate",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const id = Number(req.params.id || 0);
      const [row] = await query(`SELECT * FROM assignments WHERE id = ? AND institution_id = ? LIMIT 1`, [id, institutionId]);
      if (!row) return res.status(404).json({ error: "Assignment not found." });
      const result = await query(
        `INSERT INTO assignments
         (institution_id, title, assignment_code, learning_area, grade, stream, teacher_name,
          assignment_type, academic_year, term, week_number, start_date, due_date, total_marks,
          instructions, content_json, resource_attachments_json, status, is_holiday_task, is_project, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
        [
          institutionId,
          `${row.title} (Copy)`,
          row.assignment_code,
          row.learning_area,
          row.grade,
          row.stream,
          row.teacher_name,
          row.assignment_type,
          row.academic_year,
          row.term,
          row.week_number,
          row.start_date,
          row.due_date,
          row.total_marks,
          row.instructions,
          row.content_json,
          row.resource_attachments_json,
          row.is_holiday_task,
          row.is_project,
          Number(req.user.id || 0) || null
        ]
      );
      res.status(201).json({ id: result.insertId, message: "Assignment duplicated." });
    })
  );

  app.get(
    "/api/assignments/submissions",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const assignmentId = cleanOptional(req.query?.assignment_id);
      const params = [institutionId];
      let clause = "";
      if (assignmentId) {
        clause = " AND assignment_id = ? ";
        params.push(Number(assignmentId));
      }
      const rows = await query(
        `SELECT s.*, a.title assignment_title, a.assignment_type
         FROM assignment_submissions s
         LEFT JOIN assignments a ON a.id = s.assignment_id
         WHERE s.institution_id = ? ${clause}
         ORDER BY s.updated_at DESC LIMIT 500`,
        params
      );
      res.json({ submissions: rows });
    })
  );

  app.post(
    "/api/assignments/submissions",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const assignmentId = Number(req.body?.assignment_id || 0);
      if (!assignmentId) return res.status(400).json({ error: "assignment_id is required." });
      const result = await query(
        `INSERT INTO assignment_submissions
         (institution_id, assignment_id, learner_id, learner_name, submission_type, answer_text, attachment_path, status, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          institutionId,
          assignmentId,
          req.body?.learner_id ? Number(req.body.learner_id) : null,
          cleanOptional(req.body?.learner_name),
          cleanValue(req.body?.submission_type || "upload"),
          cleanOptional(req.body?.answer_text),
          cleanOptional(req.body?.attachment_path),
          cleanValue(req.body?.status || "submitted")
        ]
      );
      res.status(201).json({ id: result.insertId, message: "Submission recorded." });
    })
  );

  app.put(
    "/api/assignments/submissions/:id(\\d+)/mark",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const id = Number(req.params.id || 0);
      await query(
        `UPDATE assignment_submissions
         SET score = ?, feedback = ?, status = 'marked', marked_at = NOW(), marked_by = ?
         WHERE id = ? AND institution_id = ?`,
        [
          req.body?.score !== undefined ? toNum(req.body.score) : null,
          cleanOptional(req.body?.feedback),
          Number(req.user.id || 0) || null,
          id,
          institutionId
        ]
      );
      res.json({ message: "Submission marked." });
    })
  );

  app.get(
    "/api/assignments/notes",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const params = [institutionId];
      let clause = "";
      if (cleanOptional(req.query?.grade)) {
        clause += " AND grade = ? ";
        params.push(cleanValue(req.query.grade));
      }
      if (cleanOptional(req.query?.learning_area)) {
        clause += " AND learning_area = ? ";
        params.push(cleanValue(req.query.learning_area));
      }
      const rows = await query(
        `SELECT * FROM assignment_notes WHERE institution_id = ? ${clause} ORDER BY updated_at DESC LIMIT 300`,
        params
      );
      res.json({ notes: rows });
    })
  );

  app.post(
    "/api/assignments/notes",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const title = cleanValue(req.body?.title);
      if (!title) return res.status(400).json({ error: "title is required." });
      const result = await query(
        `INSERT INTO assignment_notes
         (institution_id, grade, learning_area, topic, title, note_body, attachments_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          cleanOptional(req.body?.grade),
          cleanOptional(req.body?.learning_area),
          cleanOptional(req.body?.topic),
          title,
          cleanOptional(req.body?.note_body),
          req.body?.attachments ? JSON.stringify(req.body.attachments) : null,
          Number(req.user.id || 0) || null
        ]
      );
      res.status(201).json({ id: result.insertId, message: "Note saved." });
    })
  );

  app.put(
    "/api/assignments/notes/:id(\\d+)",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const id = Number(req.params.id || 0);
      await query(
        `UPDATE assignment_notes SET grade = ?, learning_area = ?, topic = ?, title = ?, note_body = ?, updated_by = ?
         WHERE id = ? AND institution_id = ?`,
        [
          cleanOptional(req.body?.grade),
          cleanOptional(req.body?.learning_area),
          cleanOptional(req.body?.topic),
          cleanValue(req.body?.title),
          cleanOptional(req.body?.note_body),
          Number(req.user.id || 0) || null,
          id,
          institutionId
        ]
      );
      res.json({ message: "Note updated." });
    })
  );

  app.delete(
    "/api/assignments/notes/:id(\\d+)",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const noteId = Number(req.params.id || 0);
      const [row] = await query(`SELECT * FROM assignment_notes WHERE id = ? AND institution_id = ? LIMIT 1`, [noteId, institutionId]);
      if (!row) return res.status(404).json({ error: "Note not found." });
      const result = await softDeleteService.softDeleteRecord({
        table: "assignment_notes",
        id: noteId,
        userId: req.user.id,
        institutionId,
        entityType: "assignment_notes",
        snapshot: row,
        deletedByRole: req.user?.role
      });
      res.json({ message: "Note soft-deleted.", recycle_bin_id: result.recycle_bin_id });
    })
  );

  app.get(
    "/api/assignments/templates",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const type = cleanOptional(req.query?.template_type);
      const params = [institutionId];
      let clause = "";
      if (type) {
        clause = " AND template_type = ? ";
        params.push(type);
      }
      const rows = await query(
        `SELECT * FROM assignment_templates WHERE institution_id = ? ${clause} ORDER BY updated_at DESC`,
        params
      );
      res.json({ templates: rows });
    })
  );

  app.post(
    "/api/assignments/templates",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const name = cleanValue(req.body?.template_name);
      if (!name) return res.status(400).json({ error: "template_name is required." });
      const result = await query(
        `INSERT INTO assignment_templates (institution_id, template_name, template_type, body_html, metadata_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          name,
          cleanValue(req.body?.template_type || "homework"),
          cleanOptional(req.body?.body_html),
          req.body?.metadata ? JSON.stringify(req.body.metadata) : null,
          Number(req.user.id || 0) || null
        ]
      );
      res.status(201).json({ id: result.insertId, message: "Template saved." });
    })
  );

  app.get(
    "/api/assignments/audit",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const rows = await query(
        `SELECT * FROM assignment_audit WHERE institution_id = ? ORDER BY created_at DESC LIMIT 300`,
        [institutionId]
      );
      res.json({ audit: rows });
    })
  );

  app.get(
    "/api/assignments/reports/:kind",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const kind = cleanValue(req.params.kind || "register").toLowerCase();
      let rows = [];
      if (kind === "missing") {
        rows = await query(
          `SELECT a.title, a.grade, a.stream, a.due_date, COUNT(s.id) submission_count
           FROM assignments a
           LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
           WHERE a.institution_id = ? AND a.status = 'published'
           GROUP BY a.id HAVING submission_count = 0`,
          [institutionId]
        );
      } else if (kind === "teacher") {
        rows = await query(
          `SELECT teacher_name, COUNT(*) assignments, AVG(total_marks) avg_marks
           FROM assignments WHERE institution_id = ? GROUP BY teacher_name`,
          [institutionId]
        );
      } else if (kind === "grade") {
        rows = await query(
          `SELECT grade, stream, COUNT(*) assignments FROM assignments WHERE institution_id = ? GROUP BY grade, stream`,
          [institutionId]
        );
      } else {
        rows = await query(
          `SELECT id, title, assignment_code, grade, stream, assignment_type, status, due_date, total_marks
           FROM assignments WHERE institution_id = ? ORDER BY due_date DESC, id DESC LIMIT 500`,
          [institutionId]
        );
      }
      res.json({ kind, rows });
    })
  );

  app.post(
    "/api/assignments/demo-data",
    auth,
    enforceRole?.([ROLES?.SUPER_SYSTEM_DEVELOPER].filter(Boolean)),
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const demos = [
        { title: "Demo Homework — Fractions", assignment_type: "homework", grade: "Grade 7", learning_area: "Mathematics" },
        { title: "Demo Weekend — Composition", assignment_type: "weekend", grade: "Grade 6", learning_area: "English" },
        { title: "Demo Project — Soil Study", assignment_type: "project", grade: "Grade 5", learning_area: "Science and Technology", is_project: 1 }
      ];
      let created = 0;
      for (const d of demos) {
        await query(
          `INSERT INTO assignments (institution_id, title, assignment_type, grade, learning_area, status, total_marks, is_project, created_by)
           VALUES (?, ?, ?, ?, ?, 'published', 20, ?, ?)`,
          [institutionId, d.title, d.assignment_type, d.grade, d.learning_area, d.is_project ? 1 : 0, Number(req.user.id || 0)]
        );
        created += 1;
      }
      res.status(201).json({ message: `Created ${created} demo assignment(s).`, created });
    })
  );

  app.get(
    "/api/assignments/teacher-overview",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const teacherName = cleanValue(req.user?.full_name || req.user?.username || "");
      const params = [institutionId];
      let teacherClause = "";
      if (teacherName) {
        teacherClause = " AND (teacher_name = ? OR created_by = ?) ";
        params.push(teacherName, Number(req.user.id || 0));
      }
      const statsRows = await query(
        `SELECT COUNT(*) total,
                SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) active,
                SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) pending,
                SUM(CASE WHEN status = 'published' AND due_date IS NOT NULL AND due_date < CURDATE() THEN 1 ELSE 0 END) overdue
         FROM assignments WHERE institution_id = ? ${teacherClause}`,
        params
      ).catch(() => []);
      const stats = statsRows[0] || {};
      const recent = await query(
        `SELECT id, title, grade, stream, assignment_type, status, due_date, total_marks
         FROM assignments WHERE institution_id = ? ${teacherClause}
         ORDER BY updated_at DESC, id DESC LIMIT 12`,
        params
      ).catch(() => []);
      res.json({
        total: toNum(stats?.total),
        active: toNum(stats?.active),
        pending: toNum(stats?.pending),
        overdue: toNum(stats?.overdue),
        recent
      });
    })
  );

  app.get(
    "/api/assignments/institution-overview",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const byLearningArea = await query(
        `SELECT learning_area, COUNT(*) assignments,
                SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) published
         FROM assignments WHERE institution_id = ?
         GROUP BY learning_area ORDER BY assignments DESC LIMIT 20`,
        [institutionId]
      ).catch(() => []);
      const byGrade = await query(
        `SELECT grade, stream, COUNT(*) assignments,
                SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) published
         FROM assignments WHERE institution_id = ?
         GROUP BY grade, stream ORDER BY assignments DESC LIMIT 30`,
        [institutionId]
      ).catch(() => []);
      const markedRows = await query(
        `SELECT COUNT(*) marked FROM assignment_submissions
         WHERE institution_id = ? AND status IN ('marked','approved')`,
        [institutionId]
      ).catch(() => []);
      const submissionRows = await query(
        `SELECT COUNT(*) total FROM assignment_submissions WHERE institution_id = ?`,
        [institutionId]
      ).catch(() => []);
      const teachersWithAssignments = await query(
        `SELECT DISTINCT teacher_name FROM assignments
         WHERE institution_id = ? AND COALESCE(teacher_name,'') <> ''`,
        [institutionId]
      ).catch(() => []);
      const allTeachers = await query(
        `SELECT full_name FROM users
         WHERE institution_id = ? AND role IN ('TEACHER','SENIOR_TEACHER','HEAD_OF_DEPARTMENT') AND is_active = 1`,
        [institutionId]
      ).catch(() => []);
      const assignedNames = new Set(
        teachersWithAssignments.map((r) => cleanValue(r.teacher_name).toLowerCase()).filter(Boolean)
      );
      const teachersWithoutAssignments = (allTeachers || [])
        .map((r) => cleanValue(r.full_name))
        .filter((name) => name && !assignedNames.has(name.toLowerCase()));
      res.json({
        by_learning_area: byLearningArea,
        by_grade: byGrade,
        marked_count: toNum(markedRows[0]?.marked),
        submission_total: toNum(submissionRows[0]?.total),
        teachers_without_assignments: teachersWithoutAssignments.slice(0, 25)
      });
    })
  );

  app.get(
    "/api/assignments/learner-overview",
    ...guard,
    asyncHandler(async (req, res) => {
      await ensureAssignmentTables(query);
      const institutionId = Number(req.user.institution_id || 0);
      const learnerId = Number(req.query?.learner_id || req.user?.learner_id || 0);
      let grade = cleanOptional(req.query?.grade);
      let stream = cleanOptional(req.query?.stream);
      if (learnerId) {
        const [learner] = await query(
          `SELECT grade, form_name, stream FROM learners WHERE id = ? AND institution_id = ? LIMIT 1`,
          [learnerId, institutionId]
        ).catch(() => []);
        if (learner) {
          grade = grade || cleanOptional(learner.grade || learner.form_name);
          stream = stream || cleanOptional(learner.stream);
        }
      }
      const params = [institutionId];
      let clause = " AND status = 'published' ";
      if (grade) {
        clause += " AND (grade = ? OR grade LIKE ?) ";
        params.push(grade, `%${grade}%`);
      }
      if (stream) {
        clause += " AND (stream = ? OR stream LIKE ?) ";
        params.push(stream, `%${stream}%`);
      }
      const assignments = await query(
        `SELECT id, title, learning_area, grade, stream, assignment_type, due_date, total_marks, status
         FROM assignments WHERE institution_id = ? ${clause}
         ORDER BY due_date ASC, id DESC LIMIT 30`,
        params
      ).catch(() => []);
      const assignmentIds = assignments.map((a) => Number(a.id || 0)).filter((id) => id > 0);
      let submissions = [];
      if (assignmentIds.length && learnerId) {
        const placeholders = assignmentIds.map(() => "?").join(", ");
        submissions = await query(
          `SELECT assignment_id, status, score, submitted_at
           FROM assignment_submissions
           WHERE institution_id = ? AND learner_id = ? AND assignment_id IN (${placeholders})`,
          [institutionId, learnerId, ...assignmentIds]
        ).catch(() => []);
      }
      res.json({ assignments, submissions, learner_id: learnerId || null });
    })
  );
}

module.exports = { mountAssignmentsHub, ensureAssignmentTables, REV };
