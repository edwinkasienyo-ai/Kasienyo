/**
 * IMIS Lesson Clock In/Out + Live Lesson Attendance Engine (rev267).
 */
const REV = "rev267";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LATE_GRACE_MINUTES = 15;

function toNum(v) {
  return Number(v || 0);
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function todayDayName() {
  return DAY_NAMES[new Date().getDay()];
}

function parseTimeToMinutes(t) {
  if (!t) return null;
  const parts = String(t).slice(0, 8).split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function nowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function resolveLessonStatus(row = {}, events = []) {
  const startMin = parseTimeToMinutes(row.start_time);
  const endMin = parseTimeToMinutes(row.end_time);
  const now = nowMinutes();
  const clockIn = events.find((e) => e.event_type === "clock_in");
  const clockOut = events.find((e) => e.event_type === "clock_out");

  if (clockIn) {
    const inMin = parseTimeToMinutes(clockIn.event_at?.slice(11, 19));
    if (startMin != null && inMin != null && inMin > startMin + LATE_GRACE_MINUTES) {
      return clockOut ? "completed_late" : "ongoing_late";
    }
    return clockOut ? "completed" : "ongoing";
  }

  if (startMin != null && now > startMin + LATE_GRACE_MINUTES) {
    if (endMin != null && now > endMin) return "missed";
    return "not_attended";
  }
  if (startMin != null && now >= startMin - LATE_GRACE_MINUTES) return "pending";
  return "scheduled";
}

function statusMeta(code) {
  const map = {
    completed: { label: "On Time", tone: "green", icon: "🟢" },
    ongoing: { label: "On Time", tone: "green", icon: "🟢" },
    completed_late: { label: "Late", tone: "amber", icon: "🟡" },
    ongoing_late: { label: "Late", tone: "amber", icon: "🟡" },
    not_attended: { label: "Not Attended", tone: "red", icon: "🔴" },
    missed: { label: "Not Attended", tone: "red", icon: "🔴" },
    pending: { label: "Pending", tone: "cyan", icon: "⏳" },
    scheduled: { label: "Scheduled", tone: "slate", icon: "📅" }
  };
  return map[code] || { label: code, tone: "slate", icon: "—" };
}

async function tableExists(query, table) {
  try {
    const [rows] = await query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1`,
      [table]
    );
    return Boolean(rows?.length);
  } catch (_) {
    return false;
  }
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || req.query?.institution_id || 0) || null;
}

async function fetchTodayLessons(query, institutionId, lessonDate, dayName) {
  const hasTt = await tableExists(query, "teacher_timetable");
  if (!hasTt) return [];

  const params = [institutionId, dayName];
  let sql = `
    SELECT tt.id AS timetable_id, tt.teacher_profile_id, tt.teacher_name, tt.grade, tt.stream,
           tt.learning_area, tt.day_of_week, tt.start_time, tt.end_time, tt.timetable_category,
           tp.tsc_number, tp.id_number
    FROM teacher_timetable tt
    LEFT JOIN teacher_profiles tp ON tp.id = tt.teacher_profile_id
    WHERE tt.institution_id = ? AND tt.day_of_week = ?
      AND (tt.timetable_category IS NULL OR tt.timetable_category NOT LIKE '%Exam%')
    ORDER BY tt.start_time ASC, tt.grade ASC`;

  const [rows] = await query(sql, params).catch(() => [[]]);
  return rows || [];
}

async function fetchEventsForLessons(query, institutionId, lessonDate, timetableIds) {
  const has = await tableExists(query, "lesson_clock_events");
  if (!has || !timetableIds.length) return new Map();

  const placeholders = timetableIds.map(() => "?").join(",");
  const [rows] = await query(
    `SELECT * FROM lesson_clock_events
     WHERE institution_id = ? AND lesson_date = ? AND teacher_timetable_id IN (${placeholders})
     ORDER BY event_at ASC`,
    [institutionId, lessonDate, ...timetableIds]
  ).catch(() => [[]]);

  const map = new Map();
  (rows || []).forEach((ev) => {
    const key = String(ev.teacher_timetable_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(ev);
  });
  return map;
}

function buildLessonBoard(lessons, eventMap, lessonDate) {
  const items = lessons.map((row) => {
    const evs = eventMap.get(String(row.timetable_id)) || [];
    const statusCode = resolveLessonStatus(row, evs);
    const meta = statusMeta(statusCode);
    const clockIn = evs.find((e) => e.event_type === "clock_in");
    const clockOut = evs.find((e) => e.event_type === "clock_out");
    let compliance = 0;
    if (statusCode === "completed" || statusCode === "completed_late") compliance = statusCode === "completed" ? 100 : 70;
    else if (statusCode === "ongoing" || statusCode === "ongoing_late") compliance = 50;

    return {
      timetable_id: row.timetable_id,
      status: statusCode,
      status_label: meta.label,
      status_tone: meta.tone,
      status_icon: meta.icon,
      time: `${String(row.start_time || "").slice(0, 5)} – ${String(row.end_time || "").slice(0, 5)}`,
      grade: row.grade || "—",
      stream: row.stream || "—",
      learning_area: row.learning_area || "—",
      teacher: row.teacher_name || "—",
      staff_number: row.tsc_number || row.id_number || "—",
      clock_in: clockIn?.event_at ? String(clockIn.event_at).slice(11, 19) : "—",
      clock_out: clockOut?.event_at ? String(clockOut.event_at).slice(11, 19) : "—",
      compliance_pct: compliance,
      lesson_date: lessonDate
    };
  });

  const summary = {
    scheduled: items.length,
    completed: items.filter((i) => i.status === "completed" || i.status === "completed_late").length,
    ongoing: items.filter((i) => i.status === "ongoing" || i.status === "ongoing_late").length,
    missed: items.filter((i) => i.status === "missed" || i.status === "not_attended").length,
    late: items.filter((i) => i.status.includes("late")).length,
    compliance_pct: items.length
      ? Math.round(items.reduce((s, i) => s + Number(i.compliance_pct || 0), 0) / items.length)
      : 0
  };

  return { rev: REV, lesson_date: lessonDate, day: todayDayName(), summary, lessons: items };
}

function mountLessonClockEvents(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth || !query) return;

  const guard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  const writeGuard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.EDIT)
  ].filter(Boolean);

  app.get(
    "/api/lesson-clock/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({
        rev: REV,
        status: "ok",
        lesson_clock_events: await tableExists(query, "lesson_clock_events"),
        teacher_timetable: await tableExists(query, "teacher_timetable")
      });
    })
  );

  app.get(
    "/api/lesson-clock/today",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      const lessonDate = String(req.query.lesson_date || todayIso()).slice(0, 10);
      const dayName = todayDayName();
      const lessons = await fetchTodayLessons(query, institutionId, lessonDate, dayName);
      const ids = lessons.map((l) => l.timetable_id).filter(Boolean);
      const eventMap = await fetchEventsForLessons(query, institutionId, lessonDate, ids);
      res.json(buildLessonBoard(lessons, eventMap, lessonDate));
    })
  );

  app.get(
    "/api/lesson-clock/my-lessons",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      const lessonDate = todayIso();
      const dayName = todayDayName();
      const all = await fetchTodayLessons(query, institutionId, lessonDate, dayName);
      const userId = Number(req.user?.id || 0);
      const teacherId = Number(req.user?.teacher_profile_id || req.query.teacher_profile_id || 0);

      const mine = all.filter((row) => {
        if (teacherId && Number(row.teacher_profile_id) === teacherId) return true;
        const name = String(row.teacher_name || "").toLowerCase();
        const uname = String(req.user?.full_name || req.user?.username || "").toLowerCase();
        return uname && name && name.includes(uname);
      });

      const ids = mine.map((l) => l.timetable_id);
      const eventMap = await fetchEventsForLessons(query, institutionId, lessonDate, ids);
      res.json({ ...buildLessonBoard(mine, eventMap, lessonDate), teacher_user_id: userId });
    })
  );

  app.post(
    "/api/lesson-clock/clock-in",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      const timetableId = Number(req.body?.teacher_timetable_id || 0);
      if (!timetableId) return res.status(400).json({ error: "teacher_timetable_id is required." });

      const lessonDate = String(req.body.lesson_date || todayIso()).slice(0, 10);
      const ttRows = await query(
        `SELECT * FROM teacher_timetable WHERE id = ? AND institution_id = ? LIMIT 1`,
        [timetableId, institutionId]
      ).catch(() => []);
      const tt = ttRows[0];
      if (!tt) return res.status(404).json({ error: "Timetable row not found." });

      const eventAt = new Date();
      const ua = String(req.headers["user-agent"] || "").slice(0, 255);
      const result = await query(
        `INSERT INTO lesson_clock_events
         (institution_id, teacher_profile_id, teacher_timetable_id, grade, stream, learning_area,
          day_of_week, lesson_date, scheduled_start, scheduled_end, event_type, event_at,
          latitude, longitude, device_info, recorded_by_user_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId,
          tt.teacher_profile_id,
          timetableId,
          tt.grade,
          tt.stream,
          tt.learning_area,
          tt.day_of_week,
          lessonDate,
          tt.start_time,
          tt.end_time,
          "clock_in",
          eventAt,
          req.body.latitude ?? null,
          req.body.longitude ?? null,
          ua,
          req.user?.id || null
        ]
      );

      res.json({ ok: true, id: result?.insertId, event_type: "clock_in", event_at: eventAt.toISOString() });
    })
  );

  app.post(
    "/api/lesson-clock/clock-out",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      const timetableId = Number(req.body?.teacher_timetable_id || 0);
      if (!timetableId) return res.status(400).json({ error: "teacher_timetable_id is required." });

      const lessonDate = String(req.body.lesson_date || todayIso()).slice(0, 10);
      const ttRows = await query(
        `SELECT * FROM teacher_timetable WHERE id = ? AND institution_id = ? LIMIT 1`,
        [timetableId, institutionId]
      ).catch(() => []);
      const tt = ttRows[0];
      if (!tt) return res.status(404).json({ error: "Timetable row not found." });

      const eventAt = new Date();
      const ua = String(req.headers["user-agent"] || "").slice(0, 255);
      const result = await query(
        `INSERT INTO lesson_clock_events
         (institution_id, teacher_profile_id, teacher_timetable_id, grade, stream, learning_area,
          day_of_week, lesson_date, scheduled_start, scheduled_end, event_type, event_at,
          latitude, longitude, device_info, recorded_by_user_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId,
          tt.teacher_profile_id,
          timetableId,
          tt.grade,
          tt.stream,
          tt.learning_area,
          tt.day_of_week,
          lessonDate,
          tt.start_time,
          tt.end_time,
          "clock_out",
          eventAt,
          req.body.latitude ?? null,
          req.body.longitude ?? null,
          ua,
          req.user?.id || null
        ]
      );

      res.json({ ok: true, id: result?.insertId, event_type: "clock_out", event_at: eventAt.toISOString() });
    })
  );

  app.get(
    "/api/lesson-clock/stream",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const send = async () => {
        const lessonDate = todayIso();
        const dayName = todayDayName();
        const lessons = await fetchTodayLessons(query, institutionId, lessonDate, dayName);
        const ids = lessons.map((l) => l.timetable_id).filter(Boolean);
        const eventMap = await fetchEventsForLessons(query, institutionId, lessonDate, ids);
        const payload = buildLessonBoard(lessons, eventMap, lessonDate);
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      await send();
      const timer = setInterval(() => {
        send().catch(() => {});
      }, 30000);

      req.on("close", () => clearInterval(timer));
    })
  );
}

module.exports = { mountLessonClockEvents, REV, buildLessonBoard, resolveLessonStatus };
