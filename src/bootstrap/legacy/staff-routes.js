"use strict";

const {
  ROLES,
  archiveRecycleBinItem,
  asyncHandler,
  auditLog,
  auth,
  buildRecycleContextFromRequest,
  cleanValue,
  dayjs,
  enforceRole,
  normalizeRole,
  query
} = require("../shared");

function registerStaffLegacyRoutes(app) {

  // === rev41: Teacher timetable (feed + list) ===
  app.get(
    "/api/staff/teacher-timetable",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const teacherProfileId = Number(req.query?.teacher_profile_id || 0);
      const role = normalizeRole(req.user.role);
      // A teacher can ONLY see their own timetable; HoI/SysDev can see all in scope
      let where = `institution_id = ?`;
      const params = [institutionId];
      if (teacherProfileId) {
        where += ` AND teacher_profile_id = ?`;
        params.push(teacherProfileId);
      } else if (role === ROLES.TEACHER) {
        // Look up teacher_profile.id by user_id if email match
        const teacherLookup = await query(
          `SELECT id FROM teacher_profiles WHERE institution_id = ? AND (email_address = ? OR phone_number = ?) LIMIT 1`,
          [institutionId, req.user.email || "", req.user.phone || ""]
        );
        const selfId = teacherLookup[0]?.id;
        if (!selfId) return res.json({ rows: [] });
        where += ` AND teacher_profile_id = ?`;
        params.push(selfId);
      }
      const rows = await query(
        `SELECT * FROM teacher_timetable WHERE ${where} ORDER BY day_of_week, start_time, lesson_order`,
        params
      );
      res.json({ rows });
    })
  );

  app.post(
    "/api/staff/teacher-timetable/generate",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      if (!entries.length) return res.status(400).json({ error: "entries[] is required." });

      const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
      const DEFAULT_SLOTS = [
        "08:00", "08:40", "09:20", "10:00", "10:40", "11:20", "12:00",
        "14:00", "14:40", "15:20", "16:00"
      ];

      const generated = [];
      for (const entry of entries) {
        const teacherProfileId = Number(entry?.teacher_profile_id || 0);
        const teacherName = cleanValue(entry?.teacher_name || "");
        const category = cleanValue(entry?.timetable_category || "Normal Lesson");
        const term = cleanValue(entry?.term || "");
        const grade = cleanValue(entry?.grade || "");
        const stream = cleanValue(entry?.stream || "");
        const learningArea = cleanValue(entry?.learning_area || "");
        const lessonsPerWeek = Math.max(1, Math.min(Number(entry?.lessons_per_week || 1), 40));
        const startTime = cleanValue(entry?.start_time || "08:00");
        const endTime = cleanValue(entry?.end_time || "08:40");
        const manualLessons = Array.isArray(entry?.manual_lessons) ? entry.manual_lessons : [];

        let generatedCount = 0;
        // First place any manual lessons (fixed times/days)
        for (const manual of manualLessons) {
          const day = cleanValue(manual?.day) || DAYS[generatedCount % DAYS.length];
          const s = cleanValue(manual?.start_time) || startTime;
          const e = cleanValue(manual?.end_time) || endTime;
          const clash = await query(
            `SELECT id FROM teacher_timetable
             WHERE institution_id = ? AND teacher_profile_id = ?
               AND day_of_week = ? AND start_time = ?`,
            [institutionId, teacherProfileId, day, s]
          );
          if (clash.length) continue;
          const insert = await query(
            `INSERT INTO teacher_timetable
              (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream, learning_area,
               day_of_week, lesson_order, start_time, end_time, lessons_per_week, is_manual_time, generated_by_user_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
            [institutionId, teacherProfileId, teacherName, category, term, grade, stream, learningArea,
             day, generatedCount + 1, s, e, lessonsPerWeek, String(req.user.id || "")]
          );
          generated.push({ id: insert.insertId, day, start_time: s, end_time: e, manual: true });
          generatedCount += 1;
        }

        // Fill remaining lessons across days/slots avoiding clashes
        let slotIdx = 0;
        let dayIdx = 0;
        const guard = lessonsPerWeek * DAYS.length * DEFAULT_SLOTS.length;
        let safety = 0;
        while (generatedCount < lessonsPerWeek && safety < guard) {
          safety += 1;
          const day = DAYS[dayIdx % 5]; // Mon-Fri prioritized
          const s = DEFAULT_SLOTS[slotIdx % DEFAULT_SLOTS.length];
          slotIdx += 1;
          if (slotIdx % DEFAULT_SLOTS.length === 0) dayIdx += 1;
          const clash = await query(
            `SELECT id FROM teacher_timetable
             WHERE institution_id = ? AND teacher_profile_id = ?
               AND day_of_week = ? AND start_time = ?`,
            [institutionId, teacherProfileId, day, s]
          );
          if (clash.length) continue;
          const [h, m] = s.split(":").map((n) => Number(n));
          const endM = (h * 60 + m + 40);
          const e = `${String(Math.floor(endM / 60)).padStart(2, "0")}:${String(endM % 60).padStart(2, "0")}`;
          const insert = await query(
            `INSERT INTO teacher_timetable
              (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream, learning_area,
               day_of_week, lesson_order, start_time, end_time, lessons_per_week, is_manual_time, generated_by_user_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [institutionId, teacherProfileId, teacherName, category, term, grade, stream, learningArea,
             day, generatedCount + 1, s, e, lessonsPerWeek, String(req.user.id || "")]
          );
          generated.push({ id: insert.insertId, day, start_time: s, end_time: e, manual: false });
          generatedCount += 1;
        }
      }

      await auditLog(req.user, "GENERATE_TIMETABLE", "teacher_timetable", null, { total_entries: generated.length });
      res.status(201).json({ message: "Timetable generated.", lessons: generated });
    })
  );

  app.delete(
    "/api/staff/teacher-timetable/:id",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const result = await query(
        `DELETE FROM teacher_timetable WHERE id = ? AND institution_id = ?`,
        [id, institutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Lesson not found." });
      res.json({ message: "Lesson removed." });
    })
  );

  const DEFAULT_TIMETABLE_SLOT_PRESETS_SERVER = [
    { label: "Period 1", start: "08:00", end: "08:40", type: "lesson" },
    { label: "Period 2", start: "08:40", end: "09:20", type: "lesson" },
    { label: "Period 3", start: "09:20", end: "10:00", type: "lesson" },
    { label: "Break", start: "10:00", end: "10:30", type: "break" },
    { label: "Period 4", start: "10:30", end: "11:10", type: "lesson" },
    { label: "Period 5", start: "11:10", end: "11:50", type: "lesson" },
    { label: "Period 6", start: "11:50", end: "12:30", type: "lesson" },
    { label: "Lunch", start: "12:30", end: "14:00", type: "break" },
    { label: "Period 7", start: "14:00", end: "14:40", type: "lesson" },
    { label: "Period 8", start: "14:40", end: "15:20", type: "lesson" }
  ];

  app.get(
    "/api/staff/timetable-settings",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.query?.lesson_type || "Normal") || "Normal";
      const rows = await query(
        `SELECT * FROM staff_timetable_settings WHERE institution_id = ? AND lesson_type = ? LIMIT 1`,
        [institutionId, lessonType]
      ).catch(() => []);
      if (!rows.length) {
        return res.json({
          lesson_type: lessonType,
          day_start: "08:00",
          day_end: "16:00",
          slots: DEFAULT_TIMETABLE_SLOT_PRESETS_SERVER
        });
      }
      const row = rows[0];
      let slots = DEFAULT_TIMETABLE_SLOT_PRESETS_SERVER;
      try {
        const parsed = typeof row.slots_json === "string" ? JSON.parse(row.slots_json) : row.slots_json;
        if (Array.isArray(parsed) && parsed.length) slots = parsed;
      } catch (_) { /* keep defaults */ }
      res.json({
        lesson_type: row.lesson_type,
        day_start: row.day_start || "08:00",
        day_end: row.day_end || "16:00",
        slots
      });
    })
  );

  app.put(
    "/api/staff/timetable-settings",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.body?.lesson_type || "Normal") || "Normal";
      const dayStart = cleanValue(req.body?.day_start || "08:00");
      const dayEnd = cleanValue(req.body?.day_end || "16:00");
      const slots = Array.isArray(req.body?.slots) ? req.body.slots : DEFAULT_TIMETABLE_SLOT_PRESETS_SERVER;
      const slotsJson = JSON.stringify(slots);
      const existing = await query(
        `SELECT id FROM staff_timetable_settings WHERE institution_id = ? AND lesson_type = ? LIMIT 1`,
        [institutionId, lessonType]
      ).catch(() => []);
      if (existing.length) {
        await query(
          `UPDATE staff_timetable_settings SET day_start=?, day_end=?, slots_json=?, updated_by_user_id=?, updated_at=NOW()
           WHERE institution_id = ? AND lesson_type = ?`,
          [dayStart, dayEnd, slotsJson, String(req.user.id || ""), institutionId, lessonType]
        );
      } else {
        await query(
          `INSERT INTO staff_timetable_settings (institution_id, lesson_type, day_start, day_end, slots_json, updated_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [institutionId, lessonType, dayStart, dayEnd, slotsJson, String(req.user.id || "")]
        );
      }
      res.json({ message: "Timetable settings saved.", lesson_type: lessonType, day_start: dayStart, day_end: dayEnd, slots });
    })
  );

  const LESSON_ALLOCATION_MANAGE_ROLES = [
    ROLES.SYSTEM_DEVELOPER,
    ROLES.ADMIN,
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES.DIRECTOR_OF_STUDIES,
    ROLES.ICT_MANAGER
  ];

  app.get(
    "/api/staff/lesson-allocation",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.query?.lesson_type || "");
      const params = [institutionId];
      let sql = `SELECT * FROM staff_lesson_allocations WHERE institution_id = ?`;
      if (lessonType) {
        sql += ` AND lesson_type = ?`;
        params.push(lessonType);
      }
      sql += ` ORDER BY teacher_name, day_of_week, start_time LIMIT 50000`;
      const rows = await query(sql, params).catch(() => []);
      res.json({ rows });
    })
  );

  app.get(
    "/api/staff/lesson-allocation/mine",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.query?.lesson_type || "Normal") || "Normal";
      const userId = Number(req.user.id || 0);
      const userName = cleanValue(req.user.full_name || req.user.name || req.user.username);
      const keys = new Set();
      if (userId) {
        keys.add(String(userId));
        keys.add(`uid:${userId}`);
      }
      const teachers = await query(
        `SELECT id, full_name, tsc_number, email_address FROM teacher_profiles
         WHERE institution_id = ? AND (
           LOWER(TRIM(full_name)) = LOWER(?) OR LOWER(TRIM(email_address)) = LOWER(?)
         ) LIMIT 5`,
        [institutionId, userName, cleanValue(req.user.email || "")]
      ).catch(() => []);
      for (const t of teachers) {
        const pid = Number(t.id || 0);
        if (pid) {
          keys.add(String(pid));
          keys.add(`tp:${pid}`);
        }
        const tsc = cleanValue(t.tsc_number);
        if (tsc) keys.add(`tsc:${tsc}`);
      }
      const allRows = await query(
        `SELECT * FROM staff_lesson_allocations WHERE institution_id = ? AND lesson_type = ? ORDER BY day_of_week, start_time`,
        [institutionId, lessonType]
      ).catch(() => []);
      const nameLower = userName.toLowerCase();
      const rows = allRows.filter((r) => {
        const tk = String(r.teacher_key || "");
        if (keys.has(tk)) return true;
        if (Number(r.teacher_profile_id || 0) && keys.has(String(r.teacher_profile_id))) return true;
        if (Number(r.teacher_profile_id || 0) && keys.has(`tp:${r.teacher_profile_id}`)) return true;
        return nameLower && String(r.teacher_name || "").trim().toLowerCase() === nameLower;
      });
      res.json({ rows, teacher_profile_ids: teachers.map((t) => t.id).filter(Boolean) });
    })
  );

  function parseTeacherProfileIdFromKey(teacherKey = "") {
    const raw = cleanValue(teacherKey);
    if (!raw) return 0;
    const tp = raw.match(/^tp:(\d+)$/i);
    if (tp) return Number(tp[1] || 0);
    if (/^\d+$/.test(raw)) return Number(raw);
    return 0;
  }

  async function deleteLessonAllocationScope(queryFn, institutionId, lessonType, scope = {}, archiveOpts = null) {
    const teacherKey = cleanValue(scope.teacher_key || scope.teacherKey || "");
    const teacherName = cleanValue(scope.teacher_name || scope.teacherName || "");
    const dayOfWeek = cleanValue(scope.day_of_week || scope.dayOfWeek || "");
    const profileId = parseTeacherProfileIdFromKey(teacherKey) || Number(scope.teacher_profile_id || 0);

    const buildSelectSql = () => {
      const params = [institutionId, lessonType];
      let sql = `SELECT * FROM staff_lesson_allocations WHERE institution_id = ? AND lesson_type = ?`;
      if (dayOfWeek) {
        sql += ` AND day_of_week = ?`;
        params.push(dayOfWeek);
      }
      if (teacherKey || profileId || teacherName) {
        const orParts = [];
        if (teacherKey) {
          orParts.push(`teacher_key = ?`);
          params.push(teacherKey);
        }
        if (profileId) {
          orParts.push(`teacher_profile_id = ?`, `teacher_key = ?`, `teacher_key = ?`);
          params.push(profileId, String(profileId), `tp:${profileId}`);
        }
        if (teacherName) {
          orParts.push(`LOWER(TRIM(teacher_name)) = LOWER(?)`, `teacher_key = ?`);
          params.push(teacherName, teacherName);
        }
        if (orParts.length) {
          sql += ` AND (${orParts.join(" OR ")})`;
        }
      }
      return { sql, params };
    };

    const archiveMatchingRows = async () => {
      if (!archiveOpts?.archiveFn) return;
      const { sql, params } = buildSelectSql();
      const rows = await queryFn(sql, params).catch(() => []);
      for (const row of rows) {
        // eslint-disable-next-line no-await-in-loop
        await archiveOpts.archiveFn({
          institutionId,
          entityName: "staff_lesson_allocations",
          entityId: Number(row.id || 0) || null,
          payload: row,
          deletedByUserId: archiveOpts.deletedByUserId || null,
          deletedByRole: archiveOpts.deletedByRole || null,
          recycleContext: {
            ...(archiveOpts.recycleContext || {}),
            description: `Lesson allocation #${row.id || ""} deleted (${cleanValue(row.teacher_name || row.teacher_key || "teacher")}, ${cleanValue(row.day_of_week || "")})`
          }
        });
      }
    };

    if (scope.replace_all) {
      if (archiveOpts?.archiveFn) {
        const allRows = await queryFn(
          `SELECT * FROM staff_lesson_allocations WHERE institution_id = ? AND lesson_type = ?`,
          [institutionId, lessonType]
        ).catch(() => []);
        for (const row of allRows) {
          // eslint-disable-next-line no-await-in-loop
          await archiveOpts.archiveFn({
            institutionId,
            entityName: "staff_lesson_allocations",
            entityId: Number(row.id || 0) || null,
            payload: row,
            deletedByUserId: archiveOpts.deletedByUserId || null,
            deletedByRole: archiveOpts.deletedByRole || null,
            recycleContext: archiveOpts.recycleContext || null
          });
        }
      }
      const result = await queryFn(`DELETE FROM staff_lesson_allocations WHERE institution_id = ? AND lesson_type = ?`, [
        institutionId,
        lessonType
      ]);
      return Number(result?.affectedRows || 0);
    }

    await archiveMatchingRows();

    const params = [institutionId, lessonType];
    let sql = `DELETE FROM staff_lesson_allocations WHERE institution_id = ? AND lesson_type = ?`;

    if (dayOfWeek) {
      sql += ` AND day_of_week = ?`;
      params.push(dayOfWeek);
    }

    if (teacherKey || profileId || teacherName) {
      const orParts = [];
      if (teacherKey) {
        orParts.push(`teacher_key = ?`);
        params.push(teacherKey);
      }
      if (profileId) {
        orParts.push(`teacher_profile_id = ?`, `teacher_key = ?`, `teacher_key = ?`);
        params.push(profileId, String(profileId), `tp:${profileId}`);
      }
      if (teacherName) {
        orParts.push(`LOWER(TRIM(teacher_name)) = LOWER(?)`, `teacher_key = ?`);
        params.push(teacherName, teacherName);
      }
      if (orParts.length) {
        sql += ` AND (${orParts.join(" OR ")})`;
      }
    }

    const result = await queryFn(sql, params);
    return Number(result?.affectedRows || 0);
  }

  app.post(
    "/api/staff/lesson-allocation",
    auth,
    enforceRole(LESSON_ALLOCATION_MANAGE_ROLES),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.body?.lesson_type || "Normal") || "Normal";
      const assignments = Array.isArray(req.body?.assignments) ? req.body.assignments : [];
      const scopeTeacher = cleanValue(req.body?.teacher_key || "");
      const scopeDay = cleanValue(req.body?.day_of_week || "");
      const replaceAll = Boolean(req.body?.replace_all);

      const archiveOpts = {
        archiveFn: archiveRecycleBinItem,
        deletedByUserId: req.user.id,
        deletedByRole: req.user.role,
        recycleContext: buildRecycleContextFromRequest(req, { description: "Lesson allocation replaced or removed" })
      };

      if (scopeTeacher || scopeDay || replaceAll) {
        await deleteLessonAllocationScope(query, institutionId, lessonType, {
          teacher_key: scopeTeacher,
          day_of_week: scopeDay,
          replace_all: replaceAll
        }, archiveOpts);
      } else if (assignments.length) {
        const slices = new Map();
        for (const row of assignments) {
          const tk = cleanValue(row.teacher_key || row.teacher_user_id || "");
          const dow = cleanValue(row.day_of_week || "Monday") || "Monday";
          if (!tk) continue;
          slices.set(`${tk}|||${dow}`, { teacher_key: tk, day_of_week: dow, teacher_profile_id: row.teacher_profile_id });
        }
        for (const slice of slices.values()) {
          await deleteLessonAllocationScope(query, institutionId, lessonType, slice, archiveOpts);
        }
      }

      let saved = 0;
      for (const row of assignments) {
        let teacherKey = cleanValue(row.teacher_key || row.teacher_user_id || "");
        const profileId = Number(row.teacher_profile_id || parseTeacherProfileIdFromKey(teacherKey) || 0);
        if (profileId && !teacherKey.startsWith("tp:")) teacherKey = `tp:${profileId}`;
        if (!teacherKey) continue;
        await query(
          `INSERT INTO staff_lesson_allocations
            (institution_id, lesson_type, teacher_key, teacher_name, teacher_profile_id, grade, stream,
             learning_area, day_of_week, slot_label, start_time, end_time, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            institutionId,
            lessonType,
            teacherKey,
            cleanValue(row.teacher_name || ""),
            profileId || null,
            cleanValue(row.grade || ""),
            cleanValue(row.stream || ""),
            cleanValue(row.learning_area || ""),
            cleanValue(row.day_of_week || "Monday"),
            cleanValue(row.slot_label || ""),
            cleanValue(row.start_time || ""),
            cleanValue(row.end_time || ""),
            String(req.user.id || "")
          ]
        );
        saved += 1;
      }
      res.status(201).json({ message: `Saved ${saved} lesson allocation(s).`, count: saved });
    })
  );

  app.delete(
    "/api/staff/lesson-allocation",
    auth,
    enforceRole(LESSON_ALLOCATION_MANAGE_ROLES),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.query?.lesson_type || req.body?.lesson_type || "Normal") || "Normal";
      const teacherKey = cleanValue(req.query?.teacher_key || req.body?.teacher_key || "");
      const dayOfWeek = cleanValue(req.query?.day_of_week || req.body?.day_of_week || "");
      const replaceAll = Boolean(req.query?.replace_all || req.body?.replace_all);
      if (!teacherKey && !dayOfWeek && !replaceAll) {
        return res.status(400).json({ error: "teacher_key, day_of_week, or replace_all is required." });
      }
      const deleted = await deleteLessonAllocationScope(query, institutionId, lessonType, {
        teacher_key: teacherKey,
        day_of_week: dayOfWeek,
        teacher_profile_id: req.query?.teacher_profile_id || req.body?.teacher_profile_id,
        teacher_name: req.query?.teacher_name || req.body?.teacher_name,
        replace_all: replaceAll
      }, {
        archiveFn: archiveRecycleBinItem,
        deletedByUserId: req.user.id,
        deletedByRole: req.user.role,
        recycleContext: buildRecycleContextFromRequest(req, {
          description: "Lesson allocation deleted",
          teacher_key: teacherKey,
          day_of_week: dayOfWeek
        })
      });
      if (!deleted) {
        return res.status(404).json({
          error: "No matching lesson allocations found to delete.",
          ok: false,
          deleted: 0
        });
      }
      await auditLog(req.user, "DELETE_LESSON_ALLOCATION", "staff_lesson_allocations", null, {
        deleted,
        lesson_type: lessonType,
        teacher_key: teacherKey,
        day_of_week: dayOfWeek,
        replace_all: replaceAll
      });
      res.json({ message: `Deleted ${deleted} lesson allocation(s).`, ok: true, deleted });
    })
  );

  app.post(
    "/api/staff/teacher-timetable/ai-auto-generate",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const lessonType = cleanValue(req.body?.lesson_type || "Normal") || "Normal";
      const gradeFilter = cleanValue(req.body?.grade || "");
      const streamFilter = cleanValue(req.body?.stream || "");
      const term = cleanValue(req.body?.term || "");
      const allocRows = await query(
        `SELECT * FROM staff_lesson_allocations WHERE institution_id = ? AND lesson_type = ?`,
        [institutionId, lessonType]
      ).catch(() => []);
      let rows = allocRows;
      if (gradeFilter) rows = rows.filter((r) => cleanValue(r.grade) === gradeFilter);
      if (streamFilter) rows = rows.filter((r) => cleanValue(r.stream) === streamFilter);
      if (!rows.length) {
        return res.status(400).json({
          error: "No lesson allocations found. Save lesson allocation matrix first, then generate."
        });
      }
      const teacherMap = new Map();
      for (const r of rows) {
        let profileId = Number(r.teacher_profile_id || 0);
        if (!profileId) {
          const lookup = await query(
            `SELECT id FROM teacher_profiles WHERE institution_id = ? AND full_name = ? LIMIT 1`,
            [institutionId, cleanValue(r.teacher_name || r.teacher_key)]
          );
          profileId = Number(lookup[0]?.id || 0);
        }
        if (!profileId) continue;
        const key = String(profileId);
        if (!teacherMap.has(key)) {
          teacherMap.set(key, {
            teacher_profile_id: profileId,
            teacher_name: cleanValue(r.teacher_name || r.teacher_key),
            lessons: []
          });
        }
        teacherMap.get(key).lessons.push({
          grade: cleanValue(r.grade),
          stream: cleanValue(r.stream),
          learning_area: cleanValue(r.learning_area),
          day_of_week: cleanValue(r.day_of_week || "Monday"),
          start_time: cleanValue(r.start_time || "08:00"),
          end_time: cleanValue(r.end_time || "08:40")
        });
      }
      const entries = [...teacherMap.values()].map((t) => ({
        teacher_profile_id: t.teacher_profile_id,
        teacher_name: t.teacher_name,
        timetable_category: lessonType,
        term,
        grade: gradeFilter,
        stream: streamFilter,
        lessons_per_week: t.lessons.length,
        manual_lessons: t.lessons.map((l) => ({
          day: l.day_of_week,
          start_time: l.start_time,
          end_time: l.end_time,
          grade: l.grade,
          stream: l.stream,
          learning_area: l.learning_area
        }))
      }));
      const generated = [];
      for (const entry of entries) {
        const teacherProfileId = Number(entry.teacher_profile_id || 0);
        const teacherName = cleanValue(entry.teacher_name || "");
        for (const manual of entry.manual_lessons || []) {
          const day = cleanValue(manual.day) || "Monday";
          const s = cleanValue(manual.start_time) || "08:00";
          const e = cleanValue(manual.end_time) || "08:40";
          const clash = await query(
            `SELECT id FROM teacher_timetable
             WHERE institution_id = ? AND teacher_profile_id = ? AND day_of_week = ? AND start_time = ?`,
            [institutionId, teacherProfileId, day, s]
          );
          if (clash.length) continue;
          const insert = await query(
            `INSERT INTO teacher_timetable
              (institution_id, teacher_profile_id, teacher_name, timetable_category, term, grade, stream, learning_area,
               day_of_week, lesson_order, start_time, end_time, lessons_per_week, is_manual_time, generated_by_user_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 1, ?)`,
            [
              institutionId,
              teacherProfileId,
              teacherName,
              lessonType,
              term,
              cleanValue(manual.grade || entry.grade),
              cleanValue(manual.stream || entry.stream),
              cleanValue(manual.learning_area),
              day,
              s,
              e,
              entry.lessons_per_week,
              String(req.user.id || "")
            ]
          );
          generated.push({ id: insert.insertId, teacher_name: teacherName, day, start_time: s });
        }
      }
      await auditLog(req.user, "AI_AUTO_GENERATE_TIMETABLE", "teacher_timetable", null, {
        lesson_type: lessonType,
        generated_count: generated.length
      });
      res.status(201).json({
        message: `AI Auto Timetable generated ${generated.length} lesson slot(s) from allocation data.`,
        lessons: generated,
        rows: generated.length
      });
    })
  );

  // === rev41: Learner discipline records ===
  const LEARNER_DISCIPLINE_CATEGORIES = [
    "Physical fights",
    "Bullying of other learners",
    "Stealing",
    "Playing truancy",
    "Cheating in examinations",
    "Abusing teachers or other persons in authority",
    "Defiance of lawful instructions",
    "Drug trafficking or substance abuse",
    "Unlawful demonstration",
    "Boycott of classes or meals",
    "Destruction of school property",
    "Invasion of other institutions, shopping centres or homesteads",
    "Other conduct categorized as indiscipline by the Board of Management",
    "Breach of school rules"
  ];

  app.get(
    "/api/staff/learner-discipline",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const rows = await query(
        `SELECT d.*, l.full_name AS resolved_learner_name
         FROM learner_discipline_records d
         LEFT JOIN learners l ON l.id = d.learner_id
         WHERE d.institution_id = ?
         ORDER BY d.occurred_at DESC, d.id DESC`,
        [institutionId]
      );
      res.json({ categories: LEARNER_DISCIPLINE_CATEGORIES, rows });
    })
  );

  app.post(
    "/api/staff/learner-discipline",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION, ROLES.TEACHER, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const body = req.body || {};
      const category = cleanValue(body.category || "");
      if (!category) return res.status(400).json({ error: "category is required." });
      const learnerId = Number(body.learner_id || 0) || null;
      const result = await query(
        `INSERT INTO learner_discipline_records
          (institution_id, learner_id, learner_name, grade, stream, category, custom_breach,
           occurred_at, other_persons_involved, action_taken, recorded_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          learnerId,
          cleanValue(body.learner_name || ""),
          cleanValue(body.grade || ""),
          cleanValue(body.stream || ""),
          category,
          cleanValue(body.custom_breach || ""),
          cleanValue(body.occurred_at || "") || null,
          cleanValue(body.other_persons_involved || ""),
          cleanValue(body.action_taken || ""),
          String(req.user.id || "")
        ]
      );
      await auditLog(req.user, "CREATE_DISCIPLINE", "learner_discipline_records", result.insertId, { category, learner_id: learnerId });
      res.status(201).json({ id: result.insertId, message: "Discipline record added." });
    })
  );

  app.delete(
    "/api/staff/learner-discipline/:id",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const result = await query(
        `DELETE FROM learner_discipline_records WHERE id = ? AND institution_id = ?`,
        [id, institutionId]
      );
      if (!result.affectedRows) return res.status(404).json({ error: "Record not found." });
      res.json({ message: "Discipline record removed." });
    })
  );

  // === rev44: Institutional Letters (view + generate) ===
  app.get(
    "/api/hr/institutional-letters",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const role = normalizeRole(req.user.role);
      const scopeSelf = ![
        ROLES.SUPER_SYSTEM_DEVELOPER,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.SYSTEM_ADMINISTRATOR,
        ROLES.ADMIN,
        ROLES.HEAD_OF_INSTITUTION
      ].includes(role);
      const rows = scopeSelf
        ? await query(
            `SELECT id, record_type, title, target_staff_name, terms_of_service, position_name, status, issued_at, created_at
             FROM hr_institutional_letters
             WHERE institution_id = ? AND target_user_id = ?
             ORDER BY COALESCE(issued_at, created_at) DESC`,
            [institutionId, req.user.id]
          )
        : await query(
            `SELECT id, record_type, title, target_staff_name, target_staff_category, position_name,
                    terms_of_service, status, issued_at, created_at, target_user_id
             FROM hr_institutional_letters
             WHERE institution_id = ?
             ORDER BY COALESCE(issued_at, created_at) DESC`,
            [institutionId]
          );
      res.json({ rows });
    })
  );

  app.post(
    "/api/hr/institutional-letters",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const b = req.body || {};
      const record_type = cleanValue(b.record_type || "");
      if (!record_type) return res.status(400).json({ error: "record_type is required." });
      const result = await query(
        `INSERT INTO hr_institutional_letters
          (institution_id, record_type, title, target_user_id, target_staff_name, target_staff_category,
           target_id_number, target_mobile, target_email, terms_of_service, position_name, description, body_text,
           file_path, status, created_by_user_id, issued_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          record_type,
          cleanValue(b.title || ""),
          Number(b.target_user_id || 0) || null,
          cleanValue(b.target_staff_name || ""),
          cleanValue(b.target_staff_category || ""),
          cleanValue(b.target_id_number || ""),
          cleanValue(b.target_mobile || ""),
          cleanValue(b.target_email || ""),
          cleanValue(b.terms_of_service || ""),
          cleanValue(b.position_name || ""),
          cleanValue(b.description || ""),
          cleanValue(b.body_text || ""),
          cleanValue(b.file_path || ""),
          cleanValue(b.status || "Issued"),
          String(req.user.id || ""),
          b.issued_at ? cleanValue(b.issued_at) : dayjs().format("YYYY-MM-DD HH:mm:ss")
        ]
      );
      await auditLog(req.user, "GENERATE_LETTER", "hr_institutional_letters", result.insertId, { record_type });
      res.status(201).json({ id: result.insertId, message: "Letter saved." });
    })
  );

  // === rev44: HR Leave "approved by different officer" guard ===
  app.put(
    "/api/hr/leave-requests/:id/decide",
    auth,
    enforceRole([ROLES.SYSTEM_DEVELOPER, ROLES.ADMIN, ROLES.HEAD_OF_INSTITUTION]),
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.user.institution_id);
      const id = Number(req.params.id || 0);
      const body = req.body || {};
      const decision = cleanValue(body.decision || "").toLowerCase();
      if (!["approved", "amended", "rejected"].includes(decision)) {
        return res.status(400).json({ error: "decision must be approved, amended, or rejected." });
      }
      const rows = await query(
        `SELECT id, created_by FROM hr_leave_requests WHERE id = ? AND institution_id = ? LIMIT 1`,
        [id, institutionId]
      );
      if (!rows.length) return res.status(404).json({ error: "Leave application not found." });
      if (Number(rows[0].created_by) === Number(req.user.id)) {
        return res.status(403).json({ error: "A leave request cannot be approved by the same officer who applied." });
      }
      const nextStatus = decision === "approved" ? "Approved" : decision === "rejected" ? "Rejected" : "Approved";
      const amendedDays = decision === "amended" ? Number(body.amended_days || 0) || null : null;
      const comment = cleanValue(body.comment || "");
      await query(
        `UPDATE hr_leave_requests
         SET status = ?, approval_stage = 'Final', amended_days = ?, approval_comment = ?, approved_by_user_id = ?
         WHERE id = ? AND institution_id = ?`,
        [nextStatus, amendedDays, comment, String(req.user.id), id, institutionId]
      );
      await auditLog(req.user, "HR_LEAVE_DECIDE", "hr_leave_requests", id, { decision, amended_days: amendedDays });
      res.json({ message: `Leave ${decision}.`, id });
    })
  );
}

module.exports = { registerStaffLegacyRoutes };
