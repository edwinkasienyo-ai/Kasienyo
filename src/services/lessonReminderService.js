"use strict";

const dayjs = require("dayjs");
const { sendTransactionalEmail, sendTransactionalSms } = require("./otpService");

const REV = "rev485";
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const DEFAULT_CHANNELS = { sms: true, email: true };
const DEFAULT_SEND_TIME = "17:00:00";

let tablesReady = false;
let schedulerStarted = false;

function clean(value) {
  return String(value ?? "").trim();
}

function parseJson(value, fallback = null) {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}

function formatTimeValue(value) {
  if (!value) return "";
  return String(value).slice(0, 5);
}

function formatTimeRange(start, end) {
  const startLabel = formatTimeValue(start);
  const endLabel = formatTimeValue(end);
  if (!startLabel && !endLabel) return "TBC";
  if (!endLabel) return startLabel;
  return `${startLabel}-${endLabel}`;
}

function resolveTomorrow(targetDate) {
  const base = targetDate ? dayjs(targetDate) : dayjs().add(1, "day");
  return {
    iso: base.format("YYYY-MM-DD"),
    dayName: DAY_NAMES[base.day()]
  };
}

function buildSmsPreview({ institutionName, teacherName, lesson, whenLabel = "Tomorrow" }) {
  const streamPart = lesson.stream ? ` ${lesson.stream}` : "";
  return `${whenLabel} at ${institutionName}, ${teacherName} shall have a ${lesson.learningArea} lesson in ${lesson.grade}${streamPart} at ${lesson.timeRange}.`;
}

async function fetchTeacherProfile(query, institutionId, teacherProfileId) {
  const rows = await query(
    `SELECT tp.id, tp.full_name, tp.category, tp.phone_number, tp.email_address, tp.learning_area,
            u.id AS user_id, u.email AS user_email, u.phone AS user_phone, u.role AS user_role
     FROM teacher_profiles tp
     LEFT JOIN users u ON u.institution_id = tp.institution_id
       AND u.is_active = 1
       AND LOWER(TRIM(u.full_name)) = LOWER(TRIM(tp.full_name))
     WHERE tp.institution_id = ? AND tp.id = ?
     LIMIT 1`,
    [institutionId, teacherProfileId]
  ).catch(() => []);
  const row = rows[0];
  if (!row) return null;
  return {
    teacher_profile_id: row.id,
    teacher_user_id: row.user_id || null,
    teacher_name: clean(row.full_name) || "Teacher",
    teacher_role: clean(row.category || row.user_role) || "Teacher",
    email: clean(row.user_email || row.email_address) || "",
    phone: clean(row.user_phone || row.phone_number) || "",
    default_learning_area: clean(row.learning_area) || ""
  };
}

async function fetchFormOptions(query, institutionId) {
  const teachers = await query(
    `SELECT id, full_name, category, phone_number, email_address, learning_area
     FROM teacher_profiles
     WHERE institution_id = ?
       AND (employment_status IS NULL OR employment_status NOT IN ('Inactive', 'Terminated', 'Left'))
     ORDER BY full_name ASC
     LIMIT 500`,
    [institutionId]
  ).catch(() => []);

  const timetableMeta = await query(
    `SELECT DISTINCT grade, stream, learning_area, start_time, end_time
     FROM teacher_timetable
     WHERE institution_id = ?
       AND (timetable_category IS NULL OR timetable_category NOT LIKE '%Exam%')
     ORDER BY grade ASC, stream ASC, learning_area ASC, start_time ASC`,
    [institutionId]
  ).catch(() => []);

  const grades = [...new Set(timetableMeta.map((row) => clean(row.grade)).filter(Boolean))];
  const streams = [...new Set(timetableMeta.map((row) => clean(row.stream)).filter(Boolean))];
  const learningAreas = [
    ...new Set(
      [
        ...timetableMeta.map((row) => clean(row.learning_area)),
        ...teachers.map((row) => clean(row.learning_area))
      ].filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b));

  const timeSlots = [];
  const timeSeen = new Set();
  timetableMeta.forEach((row) => {
    const range = formatTimeRange(row.start_time, row.end_time);
    if (!range || range === "TBC" || timeSeen.has(range)) return;
    timeSeen.add(range);
    timeSlots.push({
      label: range,
      start_time: formatTimeValue(row.start_time),
      end_time: formatTimeValue(row.end_time)
    });
  });

  return {
    teachers: teachers.map((row) => ({
      id: row.id,
      full_name: clean(row.full_name),
      category: clean(row.category) || "Teacher",
      learning_area: clean(row.learning_area) || "",
      phone_number: clean(row.phone_number) || "",
      email_address: clean(row.email_address) || ""
    })),
    grades,
    streams,
    learning_areas: learningAreas,
    time_slots: timeSlots
  };
}

async function fetchTeacherSlots(query, institutionId, teacherProfileId) {
  const rows = await query(
    `SELECT id, grade, stream, learning_area, start_time, end_time, day_of_week
     FROM teacher_timetable
     WHERE institution_id = ? AND teacher_profile_id = ?
       AND (timetable_category IS NULL OR timetable_category NOT LIKE '%Exam%')
     ORDER BY day_of_week ASC, start_time ASC, grade ASC`,
    [institutionId, teacherProfileId]
  ).catch(() => []);
  return rows.map((row) => ({
    timetable_id: row.id,
    grade: clean(row.grade) || "",
    stream: clean(row.stream) || "",
    learning_area: clean(row.learning_area) || "",
    start_time: formatTimeValue(row.start_time),
    end_time: formatTimeValue(row.end_time),
    time_range: formatTimeRange(row.start_time, row.end_time),
    day_of_week: clean(row.day_of_week)
  }));
}

function normalizeManualLesson(payload = {}) {
  const startTime = formatTimeValue(payload.start_time);
  const endTime = formatTimeValue(payload.end_time);
  return {
    grade: clean(payload.grade) || "Class",
    stream: clean(payload.stream) || "",
    learningArea: clean(payload.learning_area) || "Lesson",
    timeRange: formatTimeRange(startTime, endTime || startTime)
  };
}

function resolveManualScheduleIntro(institutionName, lessonDate) {
  const dateLabel = lessonDate ? dayjs(lessonDate).format("dddd, D MMMM YYYY") : "the scheduled date";
  return `This is a friendly reminder that you are scheduled to teach the following lesson on ${dateLabel} at ${institutionName}:`;
}

function resolveManualWhenLabel(lessonDate) {
  if (!lessonDate) return "On the scheduled date";
  const tomorrow = dayjs().add(1, "day").format("YYYY-MM-DD");
  if (String(lessonDate).slice(0, 10) === tomorrow) return "Tomorrow";
  return `On ${dayjs(lessonDate).format("D MMM YYYY")}`;
}

async function buildManualPreview(query, institutionId, payload = {}) {
  const teacherProfileId = Number(payload.teacher_profile_id || 0);
  if (!teacherProfileId) {
    return { error: "Select a teacher." };
  }
  const teacher = await fetchTeacherProfile(query, institutionId, teacherProfileId);
  if (!teacher) return { error: "Teacher not found." };

  const institutionName = await getInstitutionName(query, institutionId);
  const lesson = normalizeManualLesson(payload);
  const lessonDate = clean(payload.lesson_date) || resolveTomorrow().iso;
  const whenLabel = resolveManualWhenLabel(lessonDate);
  const messageBody = buildReminderMessage({
    institutionName,
    teacherName: teacher.teacher_name,
    teacherRole: teacher.teacher_role,
    lessons: [lesson],
    scheduleIntro: resolveManualScheduleIntro(institutionName, lessonDate)
  });
  const smsPreview = buildSmsPreview({
    institutionName,
    teacherName: teacher.teacher_name,
    lesson,
    whenLabel
  });

  return {
    rev: REV,
    institution_id: institutionId,
    institution_name: institutionName,
    lesson_date: lessonDate,
    teacher_profile_id: teacher.teacher_profile_id,
    teacher_user_id: teacher.teacher_user_id,
    teacher_name: teacher.teacher_name,
    teacher_role: teacher.teacher_role,
    email: teacher.email,
    phone: teacher.phone,
    lessons: [lesson],
    message_body: messageBody,
    sms_preview: smsPreview
  };
}

async function sendManualReminder(query, institutionId, payload = {}, options = {}) {
  const preview = await buildManualPreview(query, institutionId, payload);
  if (preview.error) {
    const err = new Error(preview.error);
    err.status = 400;
    throw err;
  }
  const settings = await getSettings(query, institutionId);
  const channels = options.channels || payload.channels || settings.channels || DEFAULT_CHANNELS;
  const triggeredBy = clean(options.triggeredBy) || "manual-single";
  const result = await dispatchTeacherReminder(
    query,
    institutionId,
    { ...preview, lesson_date: preview.lesson_date },
    channels,
    triggeredBy
  );
  return {
    rev: REV,
    institution_id: institutionId,
    lesson_date: preview.lesson_date,
    teacher_name: preview.teacher_name,
    sent: result.sentAny ? 1 : 0,
    failed: result.sentAny ? 0 : 1,
    status: result.status,
    errors: result.errors,
    message_body: preview.message_body,
    sms_preview: preview.sms_preview
  };
}

function buildReminderMessage({
  institutionName,
  teacherName,
  teacherRole,
  lessons = [],
  scheduleIntro = null
}) {
  const roleSuffix = teacherRole ? ` (${teacherRole})` : "";
  const lessonBlocks = lessons
    .map((lesson) => {
      const streamLine = lesson.stream ? `\n👥 Stream: ${lesson.stream}` : "";
      return `⏰ Lesson Time: ${lesson.timeRange}
🏫 Grade/Class: ${lesson.grade}${streamLine}
📖 Learning Area/Subject: ${lesson.learningArea}`;
    })
    .join("\n\n");
  const intro =
    scheduleIntro ||
    `This is a friendly reminder that you are scheduled to teach the following lesson${lessons.length > 1 ? "s" : ""} tomorrow at ${institutionName}:`;

  return `📚 LESSON REMINDER

Dear ${teacherName}${roleSuffix},

${intro}

${lessonBlocks}

Teaching is a noble profession that shapes minds, nurtures talents, and builds the future of our society. Your dedication, professionalism, and commitment to learners are highly appreciated.

Kindly ensure that you are present and adequately prepared for the lesson to facilitate effective learning and curriculum implementation.

If you have received this reminder in error, or if the lesson details, timing, class allocation, or subject assignment require correction, please liaise with the Officer in Charge of Timetabling immediately for verification and amendment.

Thank you for your continued service and commitment to educational excellence.

Regards,
Automated Lesson Reminder System`;
}

async function ensureLessonReminderTables(query) {
  if (tablesReady) return;
  await query(
    `CREATE TABLE IF NOT EXISTS institution_lesson_reminder_settings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      institution_id BIGINT UNSIGNED NOT NULL,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      send_time TIME NOT NULL DEFAULT '17:00:00',
      channels_json JSON NOT NULL,
      last_run_date DATE DEFAULT NULL,
      updated_by BIGINT UNSIGNED DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_lesson_reminder_institution (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS institution_lesson_reminder_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      institution_id BIGINT UNSIGNED NOT NULL,
      lesson_date DATE NOT NULL,
      teacher_profile_id BIGINT UNSIGNED DEFAULT NULL,
      teacher_user_id BIGINT UNSIGNED DEFAULT NULL,
      teacher_name VARCHAR(255) NOT NULL,
      teacher_role VARCHAR(120) DEFAULT NULL,
      channels_json JSON DEFAULT NULL,
      message_body MEDIUMTEXT NOT NULL,
      sms_preview VARCHAR(500) DEFAULT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'Queued',
      error_message TEXT DEFAULT NULL,
      triggered_by VARCHAR(40) NOT NULL DEFAULT 'scheduler',
      sent_at DATETIME DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_lesson_reminder_logs_inst (institution_id, lesson_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  tablesReady = true;
}

async function getInstitutionName(query, institutionId) {
  const rows = await query(`SELECT institution_name FROM institutions WHERE id = ? LIMIT 1`, [institutionId]);
  return clean(rows[0]?.institution_name) || "your institution";
}

async function getSettings(query, institutionId) {
  await ensureLessonReminderTables(query);
  const rows = await query(
    `SELECT id, institution_id, enabled, send_time, channels_json, last_run_date, updated_at
     FROM institution_lesson_reminder_settings
     WHERE institution_id = ?
     LIMIT 1`,
    [institutionId]
  );
  if (!rows.length) {
    return {
      institution_id: institutionId,
      enabled: false,
      send_time: DEFAULT_SEND_TIME,
      channels: { ...DEFAULT_CHANNELS },
      last_run_date: null
    };
  }
  const row = rows[0];
  const channels = parseJson(row.channels_json, DEFAULT_CHANNELS) || DEFAULT_CHANNELS;
  return {
    id: row.id,
    institution_id: Number(row.institution_id),
    enabled: Boolean(Number(row.enabled)),
    send_time: String(row.send_time || DEFAULT_SEND_TIME).slice(0, 8),
    channels: {
      sms: channels.sms !== false,
      email: channels.email !== false
    },
    last_run_date: row.last_run_date ? String(row.last_run_date).slice(0, 10) : null,
    updated_at: row.updated_at
  };
}

async function saveSettings(query, institutionId, payload = {}, actorUserId = null) {
  await ensureLessonReminderTables(query);
  const enabled = payload.enabled === true || payload.enabled === 1 || payload.enabled === "1";
  const sendTime = clean(payload.send_time) || DEFAULT_SEND_TIME;
  const channels = {
    sms: payload?.channels?.sms !== false,
    email: payload?.channels?.email !== false
  };
  await query(
    `INSERT INTO institution_lesson_reminder_settings
      (institution_id, enabled, send_time, channels_json, updated_by)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       enabled = VALUES(enabled),
       send_time = VALUES(send_time),
       channels_json = VALUES(channels_json),
       updated_by = VALUES(updated_by),
       updated_at = CURRENT_TIMESTAMP`,
    [institutionId, enabled ? 1 : 0, sendTime, JSON.stringify(channels), actorUserId]
  );
  return getSettings(query, institutionId);
}

async function fetchTomorrowLessons(query, institutionId, targetDate) {
  const { iso, dayName } = resolveTomorrow(targetDate);
  const rows = await query(
    `SELECT tt.id, tt.teacher_profile_id, tt.teacher_name, tt.grade, tt.stream,
            tt.learning_area, tt.start_time, tt.end_time, tt.day_of_week,
            tp.phone_number AS profile_phone, tp.email_address AS profile_email, tp.category AS teacher_category,
            u.id AS user_id, u.email AS user_email, u.phone AS user_phone, u.role AS user_role
     FROM teacher_timetable tt
     LEFT JOIN teacher_profiles tp ON tp.id = tt.teacher_profile_id
     LEFT JOIN users u ON u.institution_id = tt.institution_id
       AND u.is_active = 1
       AND (
         LOWER(TRIM(u.full_name)) = LOWER(TRIM(tt.teacher_name))
         OR (tp.id IS NOT NULL AND LOWER(TRIM(u.full_name)) = LOWER(TRIM(tp.full_name)))
       )
     WHERE tt.institution_id = ?
       AND tt.day_of_week = ?
       AND (tt.timetable_category IS NULL OR tt.timetable_category NOT LIKE '%Exam%')
     ORDER BY tt.teacher_name ASC, tt.start_time ASC, tt.grade ASC`,
    [institutionId, dayName]
  ).catch(() => []);
  return { iso, dayName, rows: rows || [] };
}

function groupLessonsByTeacher(rows = []) {
  const map = new Map();
  rows.forEach((row) => {
    const key = `${Number(row.teacher_profile_id || 0)}::${clean(row.teacher_name).toLowerCase()}`;
    if (!map.has(key)) {
      map.set(key, {
        teacher_profile_id: row.teacher_profile_id || null,
        teacher_user_id: row.user_id || null,
        teacher_name: clean(row.teacher_name) || "Teacher",
        teacher_role: clean(row.teacher_category || row.user_role) || "Teacher",
        email: clean(row.user_email || row.profile_email) || "",
        phone: clean(row.user_phone || row.profile_phone) || "",
        lessons: []
      });
    }
    const bucket = map.get(key);
    if (!bucket.email && clean(row.user_email || row.profile_email)) {
      bucket.email = clean(row.user_email || row.profile_email);
    }
    if (!bucket.phone && clean(row.user_phone || row.profile_phone)) {
      bucket.phone = clean(row.user_phone || row.profile_phone);
    }
    if (!bucket.teacher_user_id && row.user_id) bucket.teacher_user_id = row.user_id;
    bucket.lessons.push({
      timetable_id: row.id,
      timeRange: formatTimeRange(row.start_time, row.end_time),
      grade: clean(row.grade) || "Class",
      stream: clean(row.stream) || "",
      learningArea: clean(row.learning_area) || "Lesson"
    });
  });
  return [...map.values()];
}

async function buildPreview(query, institutionId, targetDate) {
  const institutionName = await getInstitutionName(query, institutionId);
  const { iso, dayName, rows } = await fetchTomorrowLessons(query, institutionId, targetDate);
  const teachers = groupLessonsByTeacher(rows);
  const messages = teachers.map((teacher) => {
    const messageBody = buildReminderMessage({
      institutionName,
      teacherName: teacher.teacher_name,
      teacherRole: teacher.teacher_role,
      lessons: teacher.lessons
    });
    const smsPreview =
      teacher.lessons.length === 1
        ? buildSmsPreview({ institutionName, teacherName: teacher.teacher_name, lesson: teacher.lessons[0] })
        : teacher.lessons
            .map((lesson) => buildSmsPreview({ institutionName, teacherName: teacher.teacher_name, lesson }))
            .join(" ");
    return {
      teacher_profile_id: teacher.teacher_profile_id,
      teacher_user_id: teacher.teacher_user_id,
      teacher_name: teacher.teacher_name,
      teacher_role: teacher.teacher_role,
      email: teacher.email,
      phone: teacher.phone,
      lesson_count: teacher.lessons.length,
      lessons: teacher.lessons,
      message_body: messageBody,
      sms_preview: smsPreview
    };
  });
  return {
    rev: REV,
    institution_id: institutionId,
    institution_name: institutionName,
    lesson_date: iso,
    day_of_week: dayName,
    teacher_count: messages.length,
    messages
  };
}

async function dispatchTeacherReminder(query, institutionId, previewRow, channels, triggeredBy) {
  const errors = [];
  let sentAny = false;
  const statusParts = [];

  if (channels.email && previewRow.email) {
    try {
      await sendTransactionalEmail({
        to: previewRow.email,
        subject: `Lesson Reminder — ${previewRow.lessons?.[0]?.learningArea || "Tomorrow's lessons"}`,
        text: previewRow.message_body
      });
      sentAny = true;
      statusParts.push("EMAIL");
    } catch (error) {
      errors.push(`Email: ${error.message}`);
    }
  } else if (channels.email && !previewRow.email) {
    errors.push("Email: no recipient address");
  }

  if (channels.sms && previewRow.phone) {
    try {
      const smsText = previewRow.sms_preview || previewRow.message_body.slice(0, 480);
      await sendTransactionalSms({ to: previewRow.phone, text: smsText });
      sentAny = true;
      statusParts.push("SMS");
    } catch (error) {
      errors.push(`SMS: ${error.message}`);
    }
  } else if (channels.sms && !previewRow.phone) {
    errors.push("SMS: no recipient phone");
  }

  const status = sentAny ? (errors.length ? "Partial" : "Sent") : "Failed";
  await query(
    `INSERT INTO institution_lesson_reminder_logs
      (institution_id, lesson_date, teacher_profile_id, teacher_user_id, teacher_name, teacher_role,
       channels_json, message_body, sms_preview, status, error_message, triggered_by, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      previewRow.lesson_date,
      previewRow.teacher_profile_id,
      previewRow.teacher_user_id,
      previewRow.teacher_name,
      previewRow.teacher_role,
      JSON.stringify(channels),
      previewRow.message_body,
      previewRow.sms_preview,
      status,
      errors.length ? errors.join("; ") : null,
      triggeredBy,
      sentAny ? dayjs().format("YYYY-MM-DD HH:mm:ss") : null
    ]
  );

  return { status, errors, sentAny };
}

async function sendRemindersForInstitution(query, institutionId, options = {}) {
  const triggeredBy = clean(options.triggeredBy) || "manual";
  const targetDate = options.targetDate || null;
  const settings = options.settings || (await getSettings(query, institutionId));
  const channels = options.channels || settings.channels || DEFAULT_CHANNELS;
  const preview = await buildPreview(query, institutionId, targetDate);
  const results = [];

  for (const message of preview.messages) {
    const row = { ...message, lesson_date: preview.lesson_date };
    const result = await dispatchTeacherReminder(query, institutionId, row, channels, triggeredBy);
    results.push({
      teacher_name: message.teacher_name,
      lesson_count: message.lesson_count,
      ...result
    });
  }

  if (triggeredBy === "scheduler") {
    await query(
      `UPDATE institution_lesson_reminder_settings
       SET last_run_date = ?
       WHERE institution_id = ?`,
      [dayjs().format("YYYY-MM-DD"), institutionId]
    );
  }

  return {
    rev: REV,
    institution_id: institutionId,
    lesson_date: preview.lesson_date,
    teacher_count: preview.teacher_count,
    sent: results.filter((row) => row.sentAny).length,
    failed: results.filter((row) => !row.sentAny).length,
    results
  };
}

async function listLogs(query, institutionId, limit = 100) {
  await ensureLessonReminderTables(query);
  const rows = await query(
    `SELECT id, institution_id, lesson_date, teacher_name, teacher_role, channels_json,
            sms_preview, status, error_message, triggered_by, sent_at, created_at
     FROM institution_lesson_reminder_logs
     WHERE institution_id = ?
     ORDER BY id DESC
     LIMIT ?`,
    [institutionId, Math.min(Math.max(Number(limit) || 100, 1), 500)]
  );
  return rows.map((row) => ({
    ...row,
    channels: parseJson(row.channels_json, DEFAULT_CHANNELS)
  }));
}

async function runDueLessonReminders(query) {
  await ensureLessonReminderTables(query);
  const now = dayjs();
  const currentTime = now.format("HH:mm:00");
  const today = now.format("YYYY-MM-DD");
  const settingsRows = await query(
    `SELECT institution_id, send_time, channels_json, last_run_date
     FROM institution_lesson_reminder_settings
     WHERE enabled = 1`
  );
  for (const row of settingsRows) {
    const sendTime = String(row.send_time || DEFAULT_SEND_TIME).slice(0, 8);
    if (sendTime.slice(0, 5) !== currentTime.slice(0, 5)) continue;
    const lastRun = row.last_run_date ? String(row.last_run_date).slice(0, 10) : "";
    if (lastRun === today) continue;
    const channels = parseJson(row.channels_json, DEFAULT_CHANNELS) || DEFAULT_CHANNELS;
    try {
      await sendRemindersForInstitution(query, Number(row.institution_id), {
        triggeredBy: "scheduler",
        channels,
        settings: {
          enabled: true,
          channels,
          send_time: sendTime
        }
      });
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn(`[lesson-reminder] institution ${row.institution_id}:`, error.message);
    }
  }
}

function startLessonReminderScheduler(query) {
  if (schedulerStarted || String(process.env.LESSON_REMINDER_SCHEDULER || "1") === "0") return;
  schedulerStarted = true;
  const intervalMs = Math.max(Number(process.env.LESSON_REMINDER_SCAN_MS || 60000), 15000);
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runDueLessonReminders(query);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("[lesson-reminder] scheduler scan failed:", error.message);
    } finally {
      running = false;
    }
  }, intervalMs).unref?.();
  // eslint-disable-next-line no-console
  console.log(`[lesson-reminder] scheduler active (every ${intervalMs}ms)`);
}

module.exports = {
  REV,
  ensureLessonReminderTables,
  getSettings,
  saveSettings,
  buildPreview,
  buildManualPreview,
  sendManualReminder,
  fetchFormOptions,
  fetchTeacherSlots,
  sendRemindersForInstitution,
  listLogs,
  runDueLessonReminders,
  startLessonReminderScheduler
};
