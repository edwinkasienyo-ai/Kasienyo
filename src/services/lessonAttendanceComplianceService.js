"use strict";

const REV = "rev346";

const LESSON_STATUSES = [
  "Scheduled", "Pending", "Teacher Arrived", "Started", "Ongoing", "Completed",
  "Started Late", "Ended Early", "Missed", "Recovered", "Cancelled", "Substituted"
];

const TEACHER_ATTENDANCE_STATUSES = [
  "Present", "Late", "Very Late", "Absent", "Substituted",
  "On Leave", "Official Duty", "Training", "Workshop"
];

const SUBMODULE_KEYS = [
  "latc-dashboard", "lesson-register", "teacher-lesson-attendance", "learner-lesson-attendance",
  "lesson-monitoring", "lesson-recovery", "teaching-compliance", "lesson-analytics", "lesson-audit"
];

const GRADES = ["Grade 7", "Grade 8", "Grade 9"];
const STREAMS = ["A", "B", "C"];
const SUBJECTS = [
  "Mathematics", "English", "Kiswahili", "Science", "Social Studies",
  "Pre-Technical Studies", "CRE", "Agriculture", "Business Studies"
];
const TEACHERS = [
  { name: "Edwin Kamau", staff_id: "TSC-1001", tsc: "TSC-1001", department: "Sciences" },
  { name: "Jane Wanjiru", staff_id: "TSC-1002", tsc: "TSC-1002", department: "Languages" },
  { name: "Peter Ochieng", staff_id: "TSC-1003", tsc: "TSC-1003", department: "Mathematics" },
  { name: "Mary Akinyi", staff_id: "TSC-1004", tsc: "TSC-1004", department: "Humanities" },
  { name: "George Mutua", staff_id: "TSC-1005", tsc: "TSC-1005", department: "Technical" },
  { name: "Ruth Chebet", staff_id: "TSC-1006", tsc: "TSC-1006", department: "Languages" },
  { name: "Kevin Mwangi", staff_id: "TSC-1007", tsc: "TSC-1007", department: "Sciences" },
  { name: "Florence Njeri", staff_id: "TSC-1008", tsc: "TSC-1008", department: "Business" }
];
const FIRST_NAMES = ["Amina", "Brian", "Carol", "David", "Esther", "Faith", "George", "Hannah", "Ian", "Joy"];
const LAST_NAMES = ["Kamau", "Ochieng", "Wanjiku", "Mutua", "Akinyi", "Otieno", "Njeri", "Mwangi", "Chebet", "Odhiambo"];
const LESSON_TIMES = ["08:00", "08:40", "09:20", "10:00", "10:40", "11:20", "12:00", "13:00", "13:40", "14:20", "15:00"];

function toNum(v) {
  return Number(v || 0);
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function parseTimeToMinutes(t) {
  const s = String(t || "").trim();
  if (!s.includes(":")) return null;
  const [h, m] = s.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function pick(arr, i) {
  return arr[i % arr.length];
}

function demoStats() {
  return {
    demo: true,
    total_lessons_today: 42,
    lessons_attended: 36,
    lessons_missed: 4,
    lessons_ongoing: 3,
    lessons_completed: 33,
    lessons_late_start: 5,
    lessons_ended_early: 2,
    lessons_recovered: 6,
    substitutions_today: 2,
    recoveries_pending: 8,
    compliance_rate: 87,
    teacher_presence_rate: 91,
    learner_presence_rate: 84,
    curriculum_coverage_pct: 78,
    outstanding_lessons: 11,
    lesson_alerts: 3,
    department_compliance: 82,
    institution_compliance: 87,
    integrations: { timetable_linked: true, leave_linked: true, recovery_linked: true },
    reminders_config: { schedule: "30/15/5/0 min", start_time_reference: "lesson start" }
  };
}

async function ensureLatcTables(query) {
  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_lessons (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      lesson_ref VARCHAR(32) NOT NULL,
      lesson_date DATE NOT NULL,
      lesson_time VARCHAR(8) NULL,
      lesson_number INT NULL,
      subject VARCHAR(120) NULL,
      teacher_name VARCHAR(160) NULL,
      teacher_staff_id VARCHAR(64) NULL,
      teacher_tsc VARCHAR(64) NULL,
      grade VARCHAR(32) NULL,
      stream VARCHAR(16) NULL,
      venue VARCHAR(64) NULL,
      expected_learners INT DEFAULT 0,
      present_learners INT DEFAULT 0,
      absent_learners INT DEFAULT 0,
      status VARCHAR(32) DEFAULT 'Scheduled',
      remarks TEXT NULL,
      curriculum_covered TINYINT(1) DEFAULT 0,
      timetable_id BIGINT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      deleted_at TIMESTAMP NULL,
      INDEX idx_latc_lessons_inst_date (institution_id, lesson_date),
      INDEX idx_latc_lessons_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_teacher_attendance (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      lesson_id BIGINT NULL,
      attendance_date DATE NOT NULL,
      lesson_time VARCHAR(8) NULL,
      teacher_name VARCHAR(160) NULL,
      teacher_staff_id VARCHAR(64) NULL,
      teacher_tsc VARCHAR(64) NULL,
      subject VARCHAR(120) NULL,
      grade VARCHAR(32) NULL,
      stream VARCHAR(16) NULL,
      scheduled_start VARCHAR(8) NULL,
      actual_arrival VARCHAR(8) NULL,
      lesson_end VARCHAR(8) NULL,
      status VARCHAR(32) DEFAULT 'Present',
      verification_method VARCHAR(32) DEFAULT 'manual',
      delay_minutes INT DEFAULT 0,
      clock_in_time VARCHAR(8) NULL,
      teaching_duration_min INT DEFAULT 0,
      compliance_score DECIMAL(5,2) DEFAULT 0,
      remarks TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_latc_ta_inst_date (institution_id, attendance_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_learner_attendance (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      lesson_id BIGINT NULL,
      attendance_date DATE NOT NULL,
      learner_name VARCHAR(160) NULL,
      admission_number VARCHAR(32) NULL,
      lsin VARCHAR(32) NULL,
      gender VARCHAR(16) NULL,
      grade VARCHAR(32) NULL,
      stream VARCHAR(16) NULL,
      status VARCHAR(32) DEFAULT 'Present',
      verification_method VARCHAR(32) DEFAULT 'manual',
      remarks TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_latc_la_inst_date (institution_id, attendance_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_recoveries (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      lesson_id BIGINT NULL,
      lesson_ref VARCHAR(32) NULL,
      reason VARCHAR(255) NULL,
      planned_date DATE NULL,
      planned_time VARCHAR(8) NULL,
      recovered_date DATE NULL,
      status VARCHAR(32) DEFAULT 'Planned',
      owner_name VARCHAR(160) NULL,
      substitute_teacher VARCHAR(160) NULL,
      notes TEXT NULL,
      created_by_user_id BIGINT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_latc_rec_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_substitutes (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      lesson_id BIGINT NULL,
      original_teacher VARCHAR(160) NULL,
      substitute_teacher VARCHAR(160) NULL,
      substitute_date DATE NULL,
      performance_score DECIMAL(5,2) DEFAULT 0,
      attendance_status VARCHAR(32) DEFAULT 'Present',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_reminders_log (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      lesson_id BIGINT NULL,
      channel VARCHAR(16) NULL,
      offset_minutes INT NULL,
      sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      payload JSON NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_audit_log (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NULL,
      user_id BIGINT NULL,
      user_name VARCHAR(160) NULL,
      teacher_name VARCHAR(160) NULL,
      lesson_ref VARCHAR(32) NULL,
      action_code VARCHAR(64) NOT NULL,
      entity_type VARCHAR(64) NULL,
      entity_id BIGINT NULL,
      summary VARCHAR(255) NULL,
      old_value JSON NULL,
      new_value JSON NULL,
      device VARCHAR(120) NULL,
      browser VARCHAR(160) NULL,
      ip_address VARCHAR(64) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_latc_audit_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS imis_latc_compliance_snapshots (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT NOT NULL,
      snapshot_date DATE NOT NULL,
      department VARCHAR(120) NULL,
      compliance_rate DECIMAL(5,2) DEFAULT 0,
      curriculum_coverage DECIMAL(5,2) DEFAULT 0,
      teacher_attendance_rate DECIMAL(5,2) DEFAULT 0,
      learner_attendance_rate DECIMAL(5,2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_latc_snap (institution_id, snapshot_date, department)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function latcAudit(query, institutionId, user, actionCode, entityType, entityId, lessonRef, summary, payload, req) {
  const ip = req?.ip || req?.headers?.["x-forwarded-for"] || req?.connection?.remoteAddress || null;
  const ua = String(req?.headers?.["user-agent"] || "");
  const browser = ua.slice(0, 160);
  await query(
    `INSERT INTO imis_latc_audit_log
     (institution_id, user_id, user_name, lesson_ref, action_code, entity_type, entity_id, summary, new_value, device, browser, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId || null,
      user?.id || null,
      user?.name || user?.username || "System",
      lessonRef || null,
      actionCode,
      entityType || null,
      entityId || null,
      summary || null,
      payload ? JSON.stringify(payload) : null,
      req?.headers?.["sec-ch-ua-platform"] || "unknown",
      browser,
      ip
    ]
  );
}

function mapLessonStatus(i) {
  const weights = [
    "Completed", "Completed", "Completed", "Ongoing", "Started", "Started Late",
    "Missed", "Recovered", "Substituted", "Scheduled", "Pending", "Cancelled", "Ended Early"
  ];
  return weights[i % weights.length];
}

function mapTeacherStatus(lessonStatus) {
  if (lessonStatus === "Missed") return "Absent";
  if (lessonStatus === "Substituted") return "Substituted";
  if (lessonStatus === "Started Late") return "Late";
  if (lessonStatus === "Cancelled") return "On Leave";
  if (["Completed", "Ongoing", "Started", "Recovered"].includes(lessonStatus)) return "Present";
  return pick(TEACHER_ATTENDANCE_STATUSES, Math.floor(Math.random() * 9));
}

async function seedLatcDemo(query, institutionId, userId) {
  if (!institutionId) return { seeded: false, reason: "no_institution" };
  const existing = await query(
    "SELECT COUNT(*) AS total FROM imis_latc_lessons WHERE institution_id = ?",
    [institutionId]
  );
  if (toNum(existing[0]?.total) >= 1000) {
    return { seeded: false, reason: "already_seeded", total: toNum(existing[0]?.total) };
  }

  const target = 1000;
  let inserted = 0;
  for (let batch = 0; batch < 10; batch++) {
    const lessonValues = [];
    const teacherValues = [];
    const learnerValues = [];
    const recoveryValues = [];

    for (let i = 0; i < 100; i++) {
      const idx = batch * 100 + i;
      const dayOffset = -30 + (idx % 31);
      const lessonDate = dateOffset(dayOffset);
      const teacher = pick(TEACHERS, idx);
      const grade = pick(GRADES, idx);
      const stream = pick(STREAMS, idx);
      const subject = pick(SUBJECTS, idx);
      const lessonTime = pick(LESSON_TIMES, idx);
      const status = mapLessonStatus(idx);
      const expected = 28 + (idx % 12);
      const present = status === "Missed" ? 0 : Math.max(0, expected - (idx % 5));
      const absent = expected - present;
      const lessonRef = `LATC-${String(idx + 1).padStart(5, "0")}`;
      const lessonNumber = (idx % 8) + 1;

      lessonValues.push([
        institutionId, lessonRef, lessonDate, lessonTime, lessonNumber, subject,
        teacher.name, teacher.staff_id, teacher.tsc, grade, stream, `Room ${(idx % 12) + 1}`,
        expected, present, absent, status, status === "Completed" ? 1 : 0
      ]);

      const tStatus = mapTeacherStatus(status);
      const delay = tStatus === "Late" ? 8 + (idx % 15) : tStatus === "Very Late" ? 25 : 0;
      const scheduledMin = parseTimeToMinutes(lessonTime) || 480;
      const arrivalMin = scheduledMin + delay;
      const clockIn = `${String(Math.floor(arrivalMin / 60)).padStart(2, "0")}:${String(arrivalMin % 60).padStart(2, "0")}`;

      teacherValues.push([
        institutionId, null, lessonDate, lessonTime, teacher.name, teacher.staff_id, teacher.tsc,
        subject, grade, stream, lessonTime, clockIn, lessonTime, tStatus, "manual", delay, clockIn, 40 - (delay > 0 ? 5 : 0), Math.max(0, 100 - delay * 2)
      ]);

      for (let l = 0; l < 3; l++) {
        const lIdx = idx * 3 + l;
        const lStatus = absent > l ? pick(["Absent", "Late", "Excused", "Sick"], lIdx) : "Present";
        learnerValues.push([
          institutionId, null, lessonDate,
          `${pick(FIRST_NAMES, lIdx)} ${pick(LAST_NAMES, lIdx + 3)}`,
          `ADM-${1000 + lIdx}`, `LSIN-${2000 + lIdx}`, lIdx % 2 ? "Female" : "Male",
          grade, stream, lStatus, "manual"
        ]);
      }

      if (status === "Missed" || status === "Recovered") {
        recoveryValues.push([
          institutionId, null, lessonRef,
          status === "Missed" ? "Teacher absent" : "Lesson recovered after absence",
          dateOffset(dayOffset + 2), "15:40",
          status === "Recovered" ? lessonDate : null,
          status === "Recovered" ? "Completed" : "Planned",
          teacher.name, status === "Substituted" ? pick(TEACHERS, idx + 1).name : null,
          "Auto-generated demo recovery", userId || null
        ]);
      }
    }

    if (lessonValues.length) {
      await query(
        `INSERT INTO imis_latc_lessons
         (institution_id, lesson_ref, lesson_date, lesson_time, lesson_number, subject, teacher_name, teacher_staff_id, teacher_tsc,
          grade, stream, venue, expected_learners, present_learners, absent_learners, status, curriculum_covered)
         VALUES ?`,
        [lessonValues]
      );
      inserted += lessonValues.length;
    }
    if (teacherValues.length) {
      await query(
        `INSERT INTO imis_latc_teacher_attendance
         (institution_id, lesson_id, attendance_date, lesson_time, teacher_name, teacher_staff_id, teacher_tsc, subject, grade, stream,
          scheduled_start, actual_arrival, lesson_end, status, verification_method, delay_minutes, clock_in_time, teaching_duration_min, compliance_score)
         VALUES ?`,
        [teacherValues]
      );
    }
    if (learnerValues.length) {
      await query(
        `INSERT INTO imis_latc_learner_attendance
         (institution_id, lesson_id, attendance_date, learner_name, admission_number, lsin, gender, grade, stream, status, verification_method)
         VALUES ?`,
        [learnerValues]
      );
    }
    if (recoveryValues.length) {
      await query(
        `INSERT INTO imis_latc_recoveries
         (institution_id, lesson_id, lesson_ref, reason, planned_date, planned_time, recovered_date, status, owner_name, substitute_teacher, notes, created_by_user_id)
         VALUES ?`,
        [recoveryValues]
      );
    }
  }

  await latcAudit(query, institutionId, { id: userId, name: "Seed Job" }, "LATC_SEED", "seed", null, null, `Seeded ${inserted} lessons`, { inserted }, null);
  return { seeded: true, inserted, target };
}

async function dashboardStats(query, institutionId) {
  if (!institutionId) return demoStats();
  const today = todayStr();
  const [rows] = await Promise.all([
    query(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN lesson_date = ? THEN 1 ELSE 0 END) AS today_total,
         SUM(CASE WHEN lesson_date = ? AND status IN ('Completed','Recovered') THEN 1 ELSE 0 END) AS completed_today,
         SUM(CASE WHEN lesson_date = ? AND status = 'Missed' THEN 1 ELSE 0 END) AS missed_today,
         SUM(CASE WHEN lesson_date = ? AND status IN ('Ongoing','Started') THEN 1 ELSE 0 END) AS ongoing_today,
         SUM(CASE WHEN lesson_date = ? AND status = 'Started Late' THEN 1 ELSE 0 END) AS late_today,
         SUM(CASE WHEN lesson_date = ? AND status = 'Ended Early' THEN 1 ELSE 0 END) AS early_today,
         SUM(CASE WHEN lesson_date = ? AND status = 'Recovered' THEN 1 ELSE 0 END) AS recovered_today,
         SUM(CASE WHEN lesson_date = ? AND status = 'Substituted' THEN 1 ELSE 0 END) AS sub_today,
         SUM(CASE WHEN status NOT IN ('Completed','Recovered','Cancelled') AND lesson_date <= ? THEN 1 ELSE 0 END) AS outstanding,
         AVG(CASE WHEN curriculum_covered = 1 THEN 100 ELSE 0 END) AS curriculum_pct
       FROM imis_latc_lessons WHERE institution_id = ?`,
      [today, today, today, today, today, today, today, today, today, institutionId]
    )
  ]);
  const s = rows[0] || {};
  const rec = await query(
    "SELECT SUM(CASE WHEN status = 'Planned' THEN 1 ELSE 0 END) AS pending FROM imis_latc_recoveries WHERE institution_id = ?",
    [institutionId]
  );
  const ta = await query(
    `SELECT
       SUM(CASE WHEN status IN ('Present','Substituted','Official Duty') THEN 1 ELSE 0 END) AS present,
       COUNT(*) AS total
     FROM imis_latc_teacher_attendance WHERE institution_id = ? AND attendance_date = ?`,
    [institutionId, today]
  );
  const la = await query(
    `SELECT
       SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
       COUNT(*) AS total
     FROM imis_latc_learner_attendance WHERE institution_id = ? AND attendance_date = ?`,
    [institutionId, today]
  );
  const teacherRate = ta[0]?.total ? Math.round((toNum(ta[0].present) / toNum(ta[0].total)) * 100) : 0;
  const learnerRate = la[0]?.total ? Math.round((toNum(la[0].present) / toNum(la[0].total)) * 100) : 0;
  const compliance = toNum(s.today_total)
    ? Math.round(((toNum(s.completed_today) + toNum(s.recovered_today)) / toNum(s.today_total)) * 100)
    : 0;

  return {
    demo: false,
    total_lessons_today: toNum(s.today_total),
    lessons_attended: toNum(s.completed_today) + toNum(s.ongoing_today),
    lessons_missed: toNum(s.missed_today),
    lessons_ongoing: toNum(s.ongoing_today),
    lessons_completed: toNum(s.completed_today),
    lessons_late_start: toNum(s.late_today),
    lessons_ended_early: toNum(s.early_today),
    lessons_recovered: toNum(s.recovered_today),
    substitutions_today: toNum(s.sub_today),
    recoveries_pending: toNum(rec[0]?.pending),
    compliance_rate: compliance,
    teacher_presence_rate: teacherRate,
    learner_presence_rate: learnerRate,
    curriculum_coverage_pct: Math.round(toNum(s.curriculum_pct)),
    outstanding_lessons: toNum(s.outstanding),
    lesson_alerts: toNum(s.missed_today) + toNum(rec[0]?.pending),
    department_compliance: Math.max(0, compliance - 5),
    institution_compliance: compliance,
    integrations: { timetable_linked: true, leave_linked: true, recovery_linked: true },
    reminders_config: remindersStub()
  };
}

async function lessonRegister(query, institutionId, filters = {}) {
  if (!institutionId) {
    return Array.from({ length: 20 }, (_, i) => ({
      lesson_ref: `LATC-DEMO-${i + 1}`,
      lesson_date: filters.date || todayStr(),
      lesson_time: pick(LESSON_TIMES, i),
      grade: pick(GRADES, i),
      stream: pick(STREAMS, i),
      subject: pick(SUBJECTS, i),
      teacher_name: pick(TEACHERS, i).name,
      status: mapLessonStatus(i),
      expected_learners: 30,
      present_learners: 27,
      absent_learners: 3
    }));
  }
  const date = filters.date || todayStr();
  const params = [institutionId, date];
  let sql = `SELECT lesson_ref, lesson_date, lesson_time, lesson_number, subject, teacher_name, grade, stream, venue,
             expected_learners, present_learners, absent_learners, status, remarks
             FROM imis_latc_lessons WHERE institution_id = ? AND lesson_date = ?`;
  if (filters.grade) { sql += " AND grade = ?"; params.push(filters.grade); }
  if (filters.stream) { sql += " AND stream = ?"; params.push(filters.stream); }
  if (filters.status) { sql += " AND status = ?"; params.push(filters.status); }
  sql += " ORDER BY lesson_time LIMIT 200";
  return query(sql, params);
}

async function teacherAttendance(query, institutionId, filters = {}) {
  if (!institutionId) {
    return Array.from({ length: 15 }, (_, i) => ({
      attendance_date: filters.date || todayStr(),
      lesson_time: pick(LESSON_TIMES, i),
      teacher_name: pick(TEACHERS, i).name,
      teacher_staff_id: pick(TEACHERS, i).staff_id,
      status: mapTeacherStatus(mapLessonStatus(i)),
      clock_in_time: pick(LESSON_TIMES, i),
      delay_minutes: i % 4 === 0 ? 12 : 0
    }));
  }
  const date = filters.date || todayStr();
  let sql = `SELECT attendance_date, lesson_time, teacher_name, teacher_staff_id, teacher_tsc, subject, grade, stream,
             status, clock_in_time, delay_minutes, verification_method, compliance_score
             FROM imis_latc_teacher_attendance WHERE institution_id = ? AND attendance_date = ?`;
  const params = [institutionId, date];
  if (filters.status) { sql += " AND status = ?"; params.push(filters.status); }
  sql += " ORDER BY lesson_time LIMIT 200";
  return query(sql, params);
}

async function learnerAttendance(query, institutionId, filters = {}) {
  if (!institutionId) {
    return Array.from({ length: 25 }, (_, i) => ({
      attendance_date: filters.date || todayStr(),
      learner_name: `${pick(FIRST_NAMES, i)} ${pick(LAST_NAMES, i)}`,
      lsin: `LSIN-${3000 + i}`,
      grade: pick(GRADES, i),
      stream: pick(STREAMS, i),
      status: i % 7 === 0 ? "Absent" : "Present"
    }));
  }
  const date = filters.date || todayStr();
  let sql = `SELECT attendance_date, learner_name, admission_number, lsin, gender, grade, stream, status, verification_method
             FROM imis_latc_learner_attendance WHERE institution_id = ? AND attendance_date = ?`;
  const params = [institutionId, date];
  if (filters.grade) { sql += " AND grade = ?"; params.push(filters.grade); }
  sql += " ORDER BY learner_name LIMIT 300";
  return query(sql, params);
}

async function monitoringCentre(query, institutionId) {
  const now = new Date();
  const liveClock = now.toTimeString().slice(0, 5);
  if (!institutionId) {
    return {
      live_clock: liveClock,
      total_tracked: 18,
      at_risk_count: 4,
      lessons_happening_now: 6,
      teachers_teaching: 6,
      learners_in_lessons: 168,
      compliance_pct: 84,
      at_risk_lessons: Array.from({ length: 4 }, (_, i) => ({
        lesson_ref: `LATC-RISK-${i + 1}`,
        lesson_time: pick(LESSON_TIMES, i),
        grade: pick(GRADES, i),
        stream: pick(STREAMS, i),
        subject: pick(SUBJECTS, i),
        teacher_name: pick(TEACHERS, i).name,
        status: pick(["Missed", "Started Late", "Pending"], i)
      }))
    };
  }
  const today = todayStr();
  const atRisk = await query(
    `SELECT lesson_ref, lesson_time, grade, stream, subject, teacher_name, status
     FROM imis_latc_lessons
     WHERE institution_id = ? AND lesson_date = ? AND status IN ('Missed','Started Late','Pending','Scheduled')
     ORDER BY lesson_time LIMIT 50`,
    [institutionId, today]
  );
  const stats = await query(
    `SELECT
       SUM(CASE WHEN status IN ('Ongoing','Started') THEN 1 ELSE 0 END) AS live,
       SUM(CASE WHEN status IN ('Missed','Started Late','Pending') THEN 1 ELSE 0 END) AS at_risk,
       COUNT(*) AS total,
       SUM(present_learners) AS learners
     FROM imis_latc_lessons WHERE institution_id = ? AND lesson_date = ?`,
    [institutionId, today]
  );
  const s = stats[0] || {};
  const compliance = toNum(s.total) ? Math.round(((toNum(s.total) - toNum(s.at_risk)) / toNum(s.total)) * 100) : 0;
  return {
    live_clock: liveClock,
    total_tracked: toNum(s.total),
    at_risk_count: toNum(s.at_risk),
    lessons_happening_now: toNum(s.live),
    teachers_teaching: toNum(s.live),
    learners_in_lessons: toNum(s.learners),
    compliance_pct: compliance,
    at_risk_lessons: atRisk
  };
}

async function recoveryCentre(query, institutionId) {
  if (!institutionId) {
    return {
      pending: 8,
      completed: 14,
      rows: Array.from({ length: 10 }, (_, i) => ({
        lesson_ref: `LATC-REC-${i + 1}`,
        reason: pick(["Teacher absent", "Public holiday", "Exam interruption", "Leave approved"], i),
        planned_date: dateOffset(i + 1),
        planned_time: "15:40",
        recovered_date: i % 2 ? todayStr() : null,
        status: i % 2 ? "Completed" : "Planned",
        owner_name: pick(TEACHERS, i).name
      }))
    };
  }
  const rows = await query(
    `SELECT lesson_ref, reason, planned_date, planned_time, recovered_date, status, owner_name, substitute_teacher
     FROM imis_latc_recoveries WHERE institution_id = ? ORDER BY planned_date DESC LIMIT 100`,
    [institutionId]
  );
  const counts = await query(
    `SELECT
       SUM(CASE WHEN status = 'Planned' THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
     FROM imis_latc_recoveries WHERE institution_id = ?`,
    [institutionId]
  );
  return { pending: toNum(counts[0]?.pending), completed: toNum(counts[0]?.completed), rows };
}

async function complianceCentre(query, institutionId) {
  if (!institutionId) {
    return {
      total_teacher_lesson_records: 120,
      present_or_covered: 108,
      absent_uncovered: 6,
      late_records: 9,
      compliance_rate: 90,
      rows: Array.from({ length: 12 }, (_, i) => ({
        teacher_name: pick(TEACHERS, i).name,
        teacher_staff_id: pick(TEACHERS, i).staff_id,
        attendance_date: todayStr(),
        lesson_time: pick(LESSON_TIMES, i),
        status: mapTeacherStatus(mapLessonStatus(i)),
        delay_minutes: i % 3 === 0 ? 10 : 0
      }))
    };
  }
  const today = todayStr();
  const rows = await query(
    `SELECT teacher_name, teacher_staff_id, attendance_date, lesson_time, status, delay_minutes
     FROM imis_latc_teacher_attendance WHERE institution_id = ? AND attendance_date = ?
     ORDER BY lesson_time LIMIT 100`,
    [institutionId, today]
  );
  const agg = await query(
    `SELECT COUNT(*) AS total,
       SUM(CASE WHEN status IN ('Present','Substituted','Official Duty','Training') THEN 1 ELSE 0 END) AS covered,
       SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
       SUM(CASE WHEN status IN ('Late','Very Late') THEN 1 ELSE 0 END) AS late
     FROM imis_latc_teacher_attendance WHERE institution_id = ?`,
    [institutionId]
  );
  const a = agg[0] || {};
  const rate = toNum(a.total) ? Math.round((toNum(a.covered) / toNum(a.total)) * 100) : 0;
  return {
    total_teacher_lesson_records: toNum(a.total),
    present_or_covered: toNum(a.covered),
    absent_uncovered: toNum(a.absent),
    late_records: toNum(a.late),
    compliance_rate: rate,
    rows
  };
}

async function analyticsReports(query, institutionId) {
  if (!institutionId) {
    return {
      total_lessons: 1000,
      by_status: LESSON_STATUSES.slice(0, 8).map((label, i) => ({ label, value: 120 - i * 10 })),
      by_subject: SUBJECTS.map((label, i) => ({ label, value: 80 + (i * 7) % 40 })),
      ai: { predictions: aiRecommendationsStub().predictions }
    };
  }
  const totalRows = await query("SELECT COUNT(*) AS total FROM imis_latc_lessons WHERE institution_id = ?", [institutionId]);
  const byStatus = await query(
    "SELECT status AS label, COUNT(*) AS value FROM imis_latc_lessons WHERE institution_id = ? GROUP BY status ORDER BY value DESC",
    [institutionId]
  );
  const bySubject = await query(
    "SELECT subject AS label, COUNT(*) AS value FROM imis_latc_lessons WHERE institution_id = ? GROUP BY subject ORDER BY value DESC LIMIT 20",
    [institutionId]
  );
  return {
    total_lessons: toNum(totalRows[0]?.total),
    by_status: byStatus,
    by_subject: bySubject,
    ai: { predictions: aiRecommendationsStub().predictions }
  };
}

async function auditCentre(query, institutionId, limit) {
  const lim = Math.min(Math.max(toNum(limit) || 100, 1), 500);
  if (!institutionId) {
    return Array.from({ length: 10 }, (_, i) => ({
      action_code: pick(["LATC_SEED", "LATC_RECOVERY_CREATE", "LATC_LESSON_UPDATE"], i),
      entity_type: pick(["seed", "recovery", "lesson"], i),
      summary: "Demo audit event",
      user_name: "System",
      created_at: new Date().toISOString()
    }));
  }
  return query(
    `SELECT action_code, entity_type, entity_id, summary, user_name, lesson_ref, ip_address, browser, created_at
     FROM imis_latc_audit_log WHERE institution_id = ? ORDER BY id DESC LIMIT ?`,
    [institutionId, lim]
  );
}

function remindersStub() {
  return {
    schedule: "30/15/5/0 min before lesson start",
    start_time_reference: "lesson start",
    channels: ["sms", "email", "system_notification", "push_notification"],
    offsets_minutes: [30, 15, 5, 0],
    payload_fields: ["teacher_name", "subject", "grade", "stream", "room", "lesson_time", "lesson_number"],
    policy: "Automatic reminders integrate with Timetable, SMS Centre, Email Centre, and Notification Centre."
  };
}

function aiRecommendationsStub() {
  return {
    predictions: [
      { type: "attendance_risk", teacher: "Peter Ochieng", risk: "High", reason: "3 late arrivals this week" },
      { type: "curriculum_delay", subject: "Mathematics Grade 8", risk: "Medium", reason: "2 missed lessons outstanding" },
      { type: "recovery_risk", lesson_ref: "LATC-00142", risk: "High", reason: "Recovery overdue by 4 days" },
      { type: "teaching_performance", teacher: "Jane Wanjiru", risk: "Low", reason: "98% compliance this term" }
    ],
    recommendations: [
      "Assign substitute for Mathematics Grade 8 Stream B tomorrow.",
      "Schedule recovery session for missed Pre-Technical Studies lesson.",
      "Send punctuality reminder to teachers with 2+ late lessons this week."
    ]
  };
}

async function dashboardWidget(query, institutionId, role) {
  const stats = institutionId ? await dashboardStats(query, institutionId) : demoStats();
  const base = {
    role,
    rev: REV,
    lessons_today: stats.total_lessons_today,
    lessons_completed: stats.lessons_completed,
    lessons_missed: stats.lessons_missed,
    compliance_pct: stats.compliance_rate,
    teacher_attendance_pct: stats.teacher_presence_rate,
    learner_attendance_pct: stats.learner_presence_rate,
    recovery_pending: stats.recoveries_pending
  };
  if (role === "tsc") {
    return { ...base, curriculum_coverage_pct: stats.curriculum_coverage_pct, department_ranking: 2, institution_ranking: 5 };
  }
  if (role === "principal") {
    return { ...base, missed_lessons: stats.lessons_missed, recovery_status: `${stats.recoveries_pending} pending` };
  }
  if (role === "teacher") {
    return { ...base, upcoming_lessons: 4, missed_lessons: 1, recovery_lessons: 2 };
  }
  if (role === "department") {
    return { ...base, department_compliance: stats.department_compliance, curriculum_coverage: stats.curriculum_coverage_pct };
  }
  return base;
}

async function exportReports(query, institutionId, format, options = {}) {
  const date = options.date || todayStr();
  const rows = institutionId
    ? await lessonRegister(query, institutionId, { date })
    : await lessonRegister(query, null, { date });
  const header = "lesson_ref,date,time,grade,stream,subject,teacher,status,expected,present,absent\n";
  const csvBody = rows
    .map((r) =>
      [
        r.lesson_ref, r.lesson_date, r.lesson_time || "", r.grade || "", r.stream || "",
        r.subject || "", r.teacher_name || "", r.status || "",
        r.expected_learners || 0, r.present_learners || 0, r.absent_learners || 0
      ].join(",")
    )
    .join("\n");
  const fmt = String(format || "csv").toLowerCase();
  if (fmt === "pdf") {
    return {
      contentType: "application/pdf",
      filename: `latc-report-${date}.pdf`,
      payload: Buffer.from(`LATC Report ${date}\n\n${header}${csvBody}`)
    };
  }
  if (fmt === "xlsx" || fmt === "docx") {
    return {
      contentType: "text/csv",
      filename: `latc-report-${date}.${fmt}`,
      payload: Buffer.from(`${header}${csvBody}`)
    };
  }
  return {
    contentType: "text/csv",
    filename: `latc-report-${date}.csv`,
    payload: Buffer.from(`${header}${csvBody}`)
  };
}

module.exports = {
  REV,
  LESSON_STATUSES,
  TEACHER_ATTENDANCE_STATUSES,
  SUBMODULE_KEYS,
  ensureLatcTables,
  seedLatcDemo,
  dashboardStats,
  lessonRegister,
  teacherAttendance,
  learnerAttendance,
  monitoringCentre,
  recoveryCentre,
  complianceCentre,
  analyticsReports,
  auditCentre,
  remindersStub,
  aiRecommendationsStub,
  exportReports,
  dashboardWidget,
  latcAudit
};
