/**
 * IMIS Learner Attendance & Daily Register Management (rev339).
 */
const REV = "rev339";

const CLOCK_METHODS = ["fingerprint", "face", "RFID", "QR", "mobile", "manual"];
const SUBMODULE_KEYS = [
  "lam-dashboard",
  "daily-register",
  "attendance-database",
  "lesson-attendance",
  "exam-attendance",
  "cocurricular",
  "biometric-centre",
  "command-centre",
  "parent-notifications",
  "corrections",
  "analytics",
  "audit"
];
const GRADES = ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"];
const STREAMS = ["A", "B", "C", "D"];
const GENDERS = ["Male", "Female"];
const FIRST_NAMES = [
  "Amina", "Brian", "Carol", "David", "Esther", "Faith", "George", "Hannah", "Ian", "Joy",
  "Kevin", "Lucy", "Mark", "Naomi", "Oscar", "Patricia", "Quincy", "Ruth", "Samuel", "Teresa",
  "Umar", "Violet", "Walter", "Xena", "Yusuf", "Zara", "Abel", "Beatrice", "Caleb", "Diana"
];
const LAST_NAMES = [
  "Kamau", "Ochieng", "Wanjiku", "Mutua", "Akinyi", "Otieno", "Njeri", "Mwangi", "Chebet", "Odhiambo",
  "Wambui", "Kipchoge", "Achieng", "Kimani", "Njoroge", "Wanjala", "Barasa", "Kibet", "Adhiambo", "Muriuki"
];
const COCUR_TYPES = ["club", "sports", "assembly", "CBC activity", "trip"];
const CAMPUS_GEOFENCE = { lat: -1.286389, lng: 36.817223, radius_m: 500 };

function toNum(v) {
  return Number(v || 0);
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

function normalizeRoleKey(role = "") {
  return String(role || "").trim().toUpperCase().replace(/\s+/g, "_");
}

function resolveDailyRegisterActorScope(user = {}, query = {}) {
  const role = normalizeRoleKey(user.role);
  const adminRoles = new Set([
    "SYSTEM_DEVELOPER",
    "ADMIN",
    "HEAD_OF_INSTITUTION",
    "DEPUTY_HEAD_OF_INSTITUTION",
    "ICT_MANAGER",
    "SYSTEM_ADMINISTRATOR",
    "MOD",
    "MINISTRY_OVERSIGHT"
  ]);
  if (adminRoles.has(role)) {
    return {
      canMark: true,
      grade: cleanValue(query.grade),
      stream: cleanValue(query.stream),
      restricted: false
    };
  }
  if (role === "CLASS_TEACHER") {
    const grade = cleanValue(user.assigned_grade);
    const stream = cleanValue(user.assigned_stream);
    const queryGrade = cleanValue(query.grade);
    const queryStream = cleanValue(query.stream);
    if (queryGrade && grade && queryGrade !== grade) {
      return { error: "You can only access the register for your assigned grade.", status: 403 };
    }
    if (queryStream && stream && queryStream !== stream) {
      return { error: "You can only access the register for your assigned stream.", status: 403 };
    }
    return {
      canMark: true,
      grade: grade || queryGrade,
      stream: stream || queryStream,
      restricted: true
    };
  }
  return {
    canMark: false,
    grade: cleanValue(query.grade),
    stream: cleanValue(query.stream),
    restricted: false
  };
}

function assertDailyRegisterMarkScope(scope, body = {}) {
  if (scope?.canMark === false) {
    return { error: "Only administrators and class teachers can mark the daily register.", status: 403 };
  }
  if (scope?.restricted && scope.canMark) {
    const grade = cleanValue(body.grade);
    const stream = cleanValue(body.stream);
    if (scope.grade && grade && grade !== scope.grade) {
      return { error: "You can only mark attendance for your assigned grade.", status: 403 };
    }
    if (scope.stream && stream && stream !== scope.stream) {
      return { error: "You can only mark attendance for your assigned stream.", status: 403 };
    }
  }
  return null;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function parseTimeToMinutes(t) {
  const s = cleanValue(t);
  if (!s || !s.includes(":")) return null;
  const [h, m] = s.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function validateGeofence(lat, lng) {
  if (lat == null || lng == null || lat === "" || lng === "") return { valid: true, distance_m: null, note: "No GPS provided" };
  const distance = haversineM(toNum(lat), toNum(lng), CAMPUS_GEOFENCE.lat, CAMPUS_GEOFENCE.lng);
  return { valid: distance <= CAMPUS_GEOFENCE.radius_m, distance_m: Math.round(distance), radius_m: CAMPUS_GEOFENCE.radius_m };
}

function buildDemoLearners() {
  const learners = [];
  for (let i = 1; i <= 100; i++) {
    const grade = GRADES[(i - 1) % GRADES.length];
    const stream = STREAMS[(i - 1) % STREAMS.length];
    const gender = GENDERS[i % 2];
    const fn = FIRST_NAMES[(i - 1) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i - 1) % LAST_NAMES.length];
    const lsin = `LSN-${String(i).padStart(4, "0")}`;
    const admission = `ADM-${String(2024000 + i)}`;
    let status = "Present";
    let timeIn = "07:45";
    let timeOut = "15:30";
    let method = CLOCK_METHODS[i % CLOCK_METHODS.length];
    const mod = i % 10;
    if (mod === 0) {
      status = "Absent";
      timeIn = "";
      timeOut = "";
      method = "—";
    } else if (mod === 1 || mod === 2) {
      status = "Late";
      timeIn = "08:25";
      method = mod === 1 ? "mobile" : "manual";
    } else if (mod === 3) {
      status = "Excused";
      timeIn = "";
      timeOut = "";
      method = "—";
    } else if (mod === 4) {
      timeOut = "";
    }
    learners.push({
      lsin,
      admission_no: admission,
      learner_name: `${fn} ${ln}`,
      gender,
      grade,
      stream,
      status,
      time_in: timeIn,
      time_out: timeOut,
      method: method === "—" ? null : method,
      photo_url: null,
      remarks: mod === 3 ? "Medical appointment" : mod === 0 ? "Unexcused" : ""
    });
  }
  return learners;
}

const DEMO_LEARNERS = buildDemoLearners();

async function ensureLamTables(query) {
  const ddl = [
    `CREATE TABLE IF NOT EXISTS imis_lam_daily_register (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      lsin VARCHAR(64) NULL,
      admission_no VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      gender VARCHAR(16) NULL,
      photo_url VARCHAR(512) NULL,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      register_date DATE NOT NULL,
      time_in VARCHAR(16) NULL,
      time_out VARCHAR(16) NULL,
      status VARCHAR(32) DEFAULT 'Present',
      method VARCHAR(32) DEFAULT 'manual',
      remarks TEXT NULL,
      gps_lat DECIMAL(10,7) NULL,
      gps_lng DECIMAL(10,7) NULL,
      geofence_valid TINYINT(1) DEFAULT 1,
      late_minutes INT DEFAULT 0,
      version INT DEFAULT 1,
      created_by_user_id VARCHAR(100) NULL,
      updated_by_user_id VARCHAR(100) NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lam_daily_inst_date (institution_id, register_date),
      INDEX idx_lam_daily_lsin (institution_id, lsin, register_date)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_lesson_attendance (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      lsin VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      subject VARCHAR(128) NULL,
      lesson_period VARCHAR(32) NULL,
      teacher_name VARCHAR(255) NULL,
      register_date DATE NOT NULL,
      time_in VARCHAR(16) NULL,
      status VARCHAR(32) DEFAULT 'Present',
      method VARCHAR(32) DEFAULT 'manual',
      remarks TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lam_lesson_inst (institution_id, register_date)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_exam_attendance (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      lsin VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      exam_name VARCHAR(128) NULL,
      paper_code VARCHAR(64) NULL,
      room VARCHAR(64) NULL,
      register_date DATE NOT NULL,
      time_in VARCHAR(16) NULL,
      status VARCHAR(32) DEFAULT 'Present',
      method VARCHAR(32) DEFAULT 'manual',
      remarks TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lam_exam_inst (institution_id, register_date)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_cocurricular (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      activity_type VARCHAR(64) NOT NULL,
      activity_name VARCHAR(255) NULL,
      lsin VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      register_date DATE NOT NULL,
      time_in VARCHAR(16) NULL,
      status VARCHAR(32) DEFAULT 'Present',
      method VARCHAR(32) DEFAULT 'manual',
      remarks TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lam_coco_inst (institution_id, register_date, activity_type)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_biometric (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      lsin VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      grade VARCHAR(64) NULL,
      stream VARCHAR(64) NULL,
      fingerprint_enrolled TINYINT(1) DEFAULT 0,
      face_enrolled TINYINT(1) DEFAULT 0,
      rfid_card VARCHAR(64) NULL,
      qr_code VARCHAR(128) NULL,
      enrollment_date DATE NULL,
      device_id VARCHAR(64) NULL,
      status VARCHAR(32) DEFAULT 'Active',
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lam_bio_inst (institution_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_corrections (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      correction_ref VARCHAR(64) NULL,
      lsin VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      register_date DATE NOT NULL,
      field_changed VARCHAR(64) NULL,
      original_value VARCHAR(255) NULL,
      corrected_value VARCHAR(255) NULL,
      reason TEXT NULL,
      requested_by VARCHAR(255) NULL,
      status VARCHAR(32) DEFAULT 'Pending',
      reviewed_by VARCHAR(255) NULL,
      reviewed_at DATETIME NULL,
      daily_record_id INT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_lam_corr_inst (institution_id, status)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_parent_notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      notification_ref VARCHAR(64) NULL,
      lsin VARCHAR(64) NULL,
      learner_name VARCHAR(255) NOT NULL,
      parent_phone VARCHAR(32) NULL,
      parent_email VARCHAR(255) NULL,
      channel VARCHAR(32) DEFAULT 'SMS',
      trigger_type VARCHAR(64) NULL,
      message_body TEXT NULL,
      status VARCHAR(32) DEFAULT 'Pending',
      sent_at DATETIME NULL,
      register_date DATE NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lam_parent_inst (institution_id, status)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_lam_audit_trail (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      action_code VARCHAR(64) NOT NULL,
      entity_type VARCHAR(64) NULL,
      entity_id INT NULL,
      entity_ref VARCHAR(64) NULL,
      summary VARCHAR(512) NULL,
      payload_json JSON NULL,
      user_id VARCHAR(100) NULL,
      user_name VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_lam_audit_inst (institution_id, created_at)
    )`
  ];
  for (const sql of ddl) await query(sql);
}

async function countRows(query, table, institutionId, where = "") {
  const rows = await query(
    `SELECT COUNT(*) total FROM ${table} WHERE institution_id = ? AND (deleted_at IS NULL OR deleted_at = '0000-00-00 00:00:00') ${where}`,
    [institutionId]
  ).catch(() => [{ total: 0 }]);
  return toNum(rows[0]?.total);
}

async function lamAudit(query, institutionId, user, action, entityType, entityId, entityRef, summary, payload) {
  await query(
    `INSERT INTO imis_lam_audit_trail (institution_id, action_code, entity_type, entity_id, entity_ref, summary, payload_json, user_id, user_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      action,
      entityType,
      entityId || null,
      entityRef || null,
      summary || "",
      payload ? JSON.stringify(payload) : null,
      user?.id || null,
      user?.name || user?.username || null
    ]
  ).catch(() => null);
}

async function syncClassRegisterFromLam(query, institutionId, row, userId) {
  try {
    const existing = await query(
      `SELECT id FROM imis_attendance_class_register WHERE institution_id = ? AND lsin = ? AND register_date = ? AND deleted_at IS NULL LIMIT 1`,
      [institutionId, row.lsin, row.register_date]
    );
    const insertVals = [
      row.lsin,
      row.admission_no,
      row.learner_name,
      row.photo_url,
      row.grade,
      row.stream,
      row.register_date,
      row.time_in,
      row.time_out,
      row.status,
      row.method,
      row.remarks,
      userId
    ];
    const updateVals = [
      row.lsin,
      row.admission_no,
      row.learner_name,
      row.photo_url,
      row.grade,
      row.stream,
      row.time_in,
      row.time_out,
      row.status,
      row.method,
      row.remarks,
      userId
    ];
    if (existing.length) {
      await query(
        `UPDATE imis_attendance_class_register SET lsin=?, admission_no=?, person_name=?, photo_url=?, grade=?, stream=?, time_in=?, time_out=?, status=?, method=?, remarks=?, updated_by_user_id=?, updated_at=NOW(), version=version+1 WHERE id=?`,
        [...updateVals, existing[0].id]
      );
    } else {
      await query(
        `INSERT INTO imis_attendance_class_register (institution_id, lsin, admission_no, person_name, photo_url, grade, stream, register_date, time_in, time_out, status, method, remarks, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [institutionId, ...insertVals]
      );
    }
  } catch (_) {
    /* attendance ecosystem optional */
  }
}

async function syncBiometricFromEcosystem(query, institutionId) {
  try {
    const eco = await query(
      `SELECT person_name, lsin, enrolled FROM imis_attendance_biometric WHERE institution_id = ? AND person_type = 'Learner' AND deleted_at IS NULL`,
      [institutionId]
    );
    for (const b of eco) {
      const existing = await query(
        `SELECT id FROM imis_lam_biometric WHERE institution_id = ? AND lsin = ? AND deleted_at IS NULL LIMIT 1`,
        [institutionId, b.lsin]
      );
      if (!existing.length && b.lsin) {
        await query(
          `INSERT INTO imis_lam_biometric (institution_id, lsin, learner_name, fingerprint_enrolled, face_enrolled, enrollment_date, status)
           VALUES (?, ?, ?, ?, ?, ?, 'Active')`,
          [institutionId, b.lsin, b.person_name, b.enrolled ? 1 : 0, 0, todayStr()]
        );
      }
    }
  } catch (_) {
    /* optional */
  }
}

async function seedLamDemo(query, institutionId, userId) {
  const existing = await countRows(query, "imis_lam_daily_register", institutionId);
  if (existing > 0) return;

  const date = todayStr();
  for (let i = 0; i < DEMO_LEARNERS.length; i++) {
    const l = DEMO_LEARNERS[i];
    const lateMin = l.status === "Late" ? parseTimeToMinutes(l.time_in) - 480 : 0;
    const daily = await query(
      `INSERT INTO imis_lam_daily_register (
        institution_id, lsin, admission_no, learner_name, gender, grade, stream, register_date,
        time_in, time_out, status, method, remarks, late_minutes, geofence_valid, created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        institutionId,
        l.lsin,
        l.admission_no,
        l.learner_name,
        l.gender,
        l.grade,
        l.stream,
        date,
        l.time_in || null,
        l.time_out || null,
        l.status,
        l.method,
        l.remarks || null,
        Math.max(0, lateMin || 0),
        userId
      ]
    );
    await syncClassRegisterFromLam(
      query,
      institutionId,
      { ...l, register_date: date },
      userId
    );

    await query(
      `INSERT INTO imis_lam_biometric (institution_id, lsin, learner_name, grade, stream, fingerprint_enrolled, face_enrolled, rfid_card, qr_code, enrollment_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
      [
        institutionId,
        l.lsin,
        l.learner_name,
        l.grade,
        l.stream,
        l.method === "fingerprint" ? 1 : i % 3 === 0 ? 1 : 0,
        l.method === "face" ? 1 : i % 4 === 0 ? 1 : 0,
        l.method === "RFID" ? l.lsin : null,
        l.method === "QR" ? `QR-${l.lsin}` : null,
        date
      ]
    );

    if (l.status === "Absent" && i % 5 === 0) {
      await query(
        `INSERT INTO imis_lam_parent_notifications (institution_id, notification_ref, lsin, learner_name, parent_phone, channel, trigger_type, message_body, status, register_date)
         VALUES (?, ?, ?, ?, ?, 'SMS', 'absence_alert', ?, 'Sent', ?)`,
        [
          institutionId,
          `PN-${l.lsin}`,
          l.lsin,
          l.learner_name,
          `2547${String(10000000 + i).slice(-8)}`,
          `${l.learner_name} was marked absent today. Please contact the school if excused.`,
          date
        ]
      );
    }

    if (l.status === "Late" && i % 7 === 1) {
      await query(
        `INSERT INTO imis_lam_corrections (institution_id, correction_ref, lsin, learner_name, register_date, field_changed, original_value, corrected_value, reason, requested_by, status, daily_record_id)
         VALUES (?, ?, ?, ?, ?, 'time_in', ?, '08:00', 'Bus delay — parent confirmed', ?, 'Pending', ?)`,
        [institutionId, `LCOR-${l.lsin}`, l.lsin, l.learner_name, date, l.time_in, l.learner_name, daily.insertId]
      );
    }
  }

  const subjects = ["Mathematics", "English", "Science", "Kiswahili", "Social Studies"];
  for (let p = 1; p <= 3; p++) {
    const sample = DEMO_LEARNERS.slice((p - 1) * 10, p * 10);
    for (const l of sample) {
      await query(
        `INSERT INTO imis_lam_lesson_attendance (institution_id, lsin, learner_name, grade, stream, subject, lesson_period, teacher_name, register_date, time_in, status, method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [institutionId, l.lsin, l.learner_name, l.grade, l.stream, subjects[p - 1], `P${p}`, "Mr. Kamau", date, l.time_in || "08:00", l.status === "Absent" ? "Absent" : "Present", l.method || "manual"]
      );
    }
  }

  for (const l of DEMO_LEARNERS.slice(0, 30)) {
    await query(
      `INSERT INTO imis_lam_exam_attendance (institution_id, lsin, learner_name, grade, stream, exam_name, paper_code, room, register_date, time_in, status, method)
       VALUES (?, ?, ?, ?, ?, 'Mid-Term Assessment', 'MT-2026', ?, ?, ?, ?, ?)`,
      [institutionId, l.lsin, l.learner_name, l.grade, l.stream, `Hall ${l.stream}`, date, l.time_in || "08:30", l.status === "Absent" ? "Absent" : "Present", l.method || "manual"]
    );
  }

  for (const actType of COCUR_TYPES) {
    for (const l of DEMO_LEARNERS.slice(0, 15)) {
      await query(
        `INSERT INTO imis_lam_cocurricular (institution_id, activity_type, activity_name, lsin, learner_name, grade, stream, register_date, time_in, status, method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Present', ?)`,
        [institutionId, actType, `${actType} session`, l.lsin, l.learner_name, l.grade, l.stream, date, "15:45", l.method || "manual"]
      );
    }
  }

  await syncBiometricFromEcosystem(query, institutionId);
  await lamAudit(query, institutionId, { id: userId }, "LAM_SEED", "attendance", null, null, "Learner attendance demo data seeded (100 learners)", { learner_count: 100 });
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function demoDashboardStats() {
  const present = DEMO_LEARNERS.filter((l) => l.status === "Present" || l.status === "Late").length;
  const absent = DEMO_LEARNERS.filter((l) => l.status === "Absent").length;
  const excused = DEMO_LEARNERS.filter((l) => l.status === "Excused").length;
  const late = DEMO_LEARNERS.filter((l) => l.status === "Late").length;
  return {
    learners_present: present,
    learners_expected: DEMO_LEARNERS.length,
    total_absent: absent,
    excused,
    late_today: late,
    corrections_pending: 3,
    parent_notifications_sent: 8,
    parent_notifications_pending: 2,
    biometric_enrollment_rate: 78,
    geofence_violations: 1,
    attendance_rate: Math.round((present / DEMO_LEARNERS.length) * 1000) / 10,
    demo: true
  };
}

function calcLateMinutes(timeIn) {
  const inMin = parseTimeToMinutes(timeIn);
  if (inMin == null) return 0;
  const shiftStart = 480;
  const grace = 10;
  return inMin > shiftStart + grace ? inMin - shiftStart : 0;
}

function mountLearnerAttendanceManagement(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog, enforceModuleAccess, enforcePermission, PERMISSIONS, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;

  const moduleKey = MODULE_KEYS?.ATTENDANCE || "attendance";
  const viewGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.VIEW)].filter(Boolean);
  const editGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.EDIT || PERMISSIONS?.VIEW)].filter(Boolean);

  app.get(
    "/api/learner-attendance/health",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, status: "ok", methods: CLOCK_METHODS, submodules: SUBMODULE_KEYS });
    })
  );

  app.get(
    "/api/learner-attendance/meta",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ methods: CLOCK_METHODS, grades: GRADES, streams: STREAMS, geofence: CAMPUS_GEOFENCE, submodules: SUBMODULE_KEYS, cocurricular_types: COCUR_TYPES });
    })
  );

  app.get(
    "/api/learner-attendance/dashboard",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);
      if (!institutionId) return res.json({ rev: REV, ...demoDashboardStats() });

      const today = todayStr();
      const rows = await query(
        `SELECT status, COUNT(*) total FROM imis_lam_daily_register WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL GROUP BY status`,
        [institutionId, today]
      );
      let present = 0;
      let absent = 0;
      let excused = 0;
      let late = 0;
      for (const r of rows) {
        const n = toNum(r.total);
        if (r.status === "Absent") absent += n;
        else if (r.status === "Excused") excused += n;
        else if (r.status === "Late") {
          late += n;
          present += n;
        } else present += n;
      }
      const expected = await countRows(query, "imis_lam_daily_register", institutionId, `AND register_date = '${today}'`);
      const correctionsPending = await countRows(query, "imis_lam_corrections", institutionId, "AND status = 'Pending'");
      const parentSent = await countRows(query, "imis_lam_parent_notifications", institutionId, "AND status = 'Sent'");
      const parentPending = await countRows(query, "imis_lam_parent_notifications", institutionId, "AND status = 'Pending'");
      const bioRows = await query(`SELECT fingerprint_enrolled, face_enrolled, rfid_card FROM imis_lam_biometric WHERE institution_id = ? AND deleted_at IS NULL`, [institutionId]);
      const bioRate = bioRows.length ? Math.round((bioRows.filter((b) => b.fingerprint_enrolled || b.face_enrolled || b.rfid_card).length / bioRows.length) * 100) : 0;
      const denom = expected || 1;

      res.json({
        rev: REV,
        learners_present: present,
        learners_expected: expected || DEMO_LEARNERS.length,
        total_absent: absent,
        excused,
        late_today: late,
        corrections_pending: correctionsPending,
        parent_notifications_sent: parentSent,
        parent_notifications_pending: parentPending,
        biometric_enrollment_rate: bioRate,
        geofence_violations: 0,
        attendance_rate: Math.round((present / denom) * 1000) / 10
      });
    })
  );

  app.get(
    "/api/learner-attendance/trends",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const days = Math.min(30, Math.max(1, toNum(req.query.days) || 7));
      const trends = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().slice(0, 10);
        let present = 0;
        if (institutionId) {
          present = await countRows(query, "imis_lam_daily_register", institutionId, `AND register_date = '${ds}' AND status IN ('Present','Late')`);
        } else {
          present = 85 + Math.floor(Math.random() * 10);
        }
        trends.push({ date: ds, present });
      }
      res.json({ rev: REV, trends });
    })
  );

  app.get(
    "/api/learner-attendance/daily-register",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const date = cleanValue(req.query.date) || todayStr();
      const actorScope = resolveDailyRegisterActorScope(req.user || {}, req.query || {});
      if (actorScope.error) return res.status(actorScope.status || 403).json({ error: actorScope.error });
      const grade = actorScope.grade || cleanValue(req.query.grade);
      const stream = actorScope.stream || cleanValue(req.query.stream);

      if (!institutionId) {
        let rows = DEMO_LEARNERS.map((l, i) => ({ ...l, register_date: date, row_no: i + 1, late_minutes: l.status === "Late" ? 25 : 0 }));
        if (grade) rows = rows.filter((r) => r.grade === grade);
        if (stream) rows = rows.filter((r) => r.stream === stream);
        return res.json({ rev: REV, date, rows, demo: true });
      }

      await seedLamDemo(query, institutionId, req.user?.id);
      let sql = `SELECT *, id row_id FROM imis_lam_daily_register WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL`;
      const params = [institutionId, date];
      if (grade) {
        sql += ` AND grade = ?`;
        params.push(grade);
      }
      if (stream) {
        sql += ` AND stream = ?`;
        params.push(stream);
      }
      sql += ` ORDER BY grade, stream, learner_name ASC LIMIT 500`;
      const rows = await query(sql, params);
      res.json({
        rev: REV,
        date,
        rows: rows.map((r, i) => ({ ...r, row_no: i + 1 })),
        scope: actorScope.restricted ? { grade, stream, canMark: actorScope.canMark } : null
      });
    })
  );

  app.post(
    "/api/learner-attendance/clock",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required for clock events." });

      const actorScope = resolveDailyRegisterActorScope(req.user || {}, req.body || {});
      const markDenied = assertDailyRegisterMarkScope(actorScope, req.body || {});
      if (markDenied) return res.status(markDenied.status || 403).json({ error: markDenied.error });

      const body = req.body || {};
      const eventType = cleanValue(body.event_type || body.action).toLowerCase();
      if (!["clock_in", "clock_out", "in", "out"].includes(eventType)) {
        return res.status(400).json({ error: "event_type must be clock_in or clock_out." });
      }
      const normalizedType = eventType.includes("out") ? "clock_out" : "clock_in";
      const lsin = cleanValue(body.lsin) || `LSN-${Date.now()}`;
      const learnerName = cleanValue(body.learner_name);
      const method = cleanValue(body.method) || "manual";
      if (!learnerName) return res.status(400).json({ error: "learner_name is required." });
      if (!CLOCK_METHODS.includes(method)) return res.status(400).json({ error: "Invalid clock method." });

      const date = cleanValue(body.date) || todayStr();
      const time = cleanValue(body.time) || nowTimeStr();
      const geo = validateGeofence(body.gps_lat, body.gps_lng);
      const lateMinutes = normalizedType === "clock_in" ? calcLateMinutes(time) : 0;
      let status = lateMinutes > 0 ? "Late" : "Present";

      const existing = await query(
        `SELECT id, status FROM imis_lam_daily_register WHERE institution_id = ? AND lsin = ? AND register_date = ? AND deleted_at IS NULL LIMIT 1`,
        [institutionId, lsin, date]
      );

      const rowPayload = {
        lsin,
        admission_no: cleanValue(body.admission_no),
        learner_name: learnerName,
        gender: cleanValue(body.gender),
        grade: cleanValue(body.grade),
        stream: cleanValue(body.stream),
        register_date: date,
        photo_url: cleanValue(body.photo_url) || null,
        remarks: cleanValue(body.remarks) || null
      };

      let recordId;
      if (existing.length) {
        recordId = existing[0].id;
        if (normalizedType === "clock_in") {
          await query(
            `UPDATE imis_lam_daily_register SET time_in=?, status=?, method=?, late_minutes=?, gps_lat=?, gps_lng=?, geofence_valid=?, remarks=COALESCE(?, remarks), updated_by_user_id=?, updated_at=NOW() WHERE id=?`,
            [time, status, method, lateMinutes, body.gps_lat != null ? toNum(body.gps_lat) : null, body.gps_lng != null ? toNum(body.gps_lng) : null, geo.valid ? 1 : 0, rowPayload.remarks, req.user?.id, recordId]
          );
        } else {
          await query(`UPDATE imis_lam_daily_register SET time_out=?, updated_by_user_id=?, updated_at=NOW() WHERE id=?`, [time, req.user?.id, recordId]);
        }
      } else if (normalizedType === "clock_in") {
        const ins = await query(
          `INSERT INTO imis_lam_daily_register (institution_id, lsin, admission_no, learner_name, gender, grade, stream, register_date, time_in, status, method, late_minutes, gps_lat, gps_lng, geofence_valid, remarks, created_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            institutionId,
            lsin,
            rowPayload.admission_no,
            learnerName,
            rowPayload.gender,
            rowPayload.grade,
            rowPayload.stream,
            date,
            time,
            status,
            method,
            lateMinutes,
            body.gps_lat != null ? toNum(body.gps_lat) : null,
            body.gps_lng != null ? toNum(body.gps_lng) : null,
            geo.valid ? 1 : 0,
            rowPayload.remarks,
            req.user?.id
          ]
        );
        recordId = ins.insertId;
      } else {
        return res.status(404).json({ error: "No daily register record for clock-out. Clock in first." });
      }

      const fullRow = await query(`SELECT * FROM imis_lam_daily_register WHERE id = ?`, [recordId]);
      if (fullRow[0]) await syncClassRegisterFromLam(query, institutionId, fullRow[0], req.user?.id);

      if (status === "Absent" || status === "Late") {
        await query(
          `INSERT INTO imis_lam_parent_notifications (institution_id, notification_ref, lsin, learner_name, parent_phone, channel, trigger_type, message_body, status, register_date)
           VALUES (?, ?, ?, ?, ?, 'SMS', ?, ?, 'Pending', ?)`,
          [
            institutionId,
            `PN-${Date.now()}`,
            lsin,
            learnerName,
            cleanValue(body.parent_phone) || null,
            status === "Late" ? "late_alert" : "absence_alert",
            `${learnerName} ${status === "Late" ? "arrived late" : "was marked absent"} at ${time}.`,
            date
          ]
        ).catch(() => null);
      }

      await lamAudit(query, institutionId, req.user, "LAM_CLOCK", "clock", recordId, lsin, `${normalizedType} — ${learnerName}`, { method, geofence: geo, time });
      if (auditLog) await auditLog(req.user, "LAM_CLOCK", "imis_lam_daily_register", recordId, { event_type: normalizedType, learner_name: learnerName });

      res.status(201).json({ message: `${normalizedType === "clock_in" ? "Clock-in" : "Clock-out"} recorded.`, id: recordId, geofence: geo, time, status });
    })
  );

  app.get(
    "/api/learner-attendance/attendance-database",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const date = cleanValue(req.query.date) || todayStr();
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({ rev: REV, date, rows: DEMO_LEARNERS.map((l, i) => ({ ...l, register_date: date, row_no: i + 1 })), demo: true });
      }

      const rows = await query(
        `SELECT * FROM imis_lam_daily_register WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL ORDER BY grade, stream, learner_name LIMIT 500`,
        [institutionId, date]
      );
      res.json({ rev: REV, date, rows: rows.map((r, i) => ({ ...r, row_no: i + 1 })) });
    })
  );

  app.get(
    "/api/learner-attendance/lesson-attendance",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const date = cleanValue(req.query.date) || todayStr();
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          date,
          rows: DEMO_LEARNERS.slice(0, 20).map((l, i) => ({
            lsin: l.lsin,
            learner_name: l.learner_name,
            grade: l.grade,
            stream: l.stream,
            subject: "Mathematics",
            lesson_period: "P1",
            teacher_name: "Mr. Kamau",
            register_date: date,
            time_in: l.time_in || "08:00",
            status: l.status === "Absent" ? "Absent" : "Present",
            method: l.method || "manual"
          })),
          demo: true
        });
      }

      const rows = await query(
        `SELECT * FROM imis_lam_lesson_attendance WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL ORDER BY lesson_period, learner_name LIMIT 500`,
        [institutionId, date]
      );
      res.json({ rev: REV, date, rows });
    })
  );

  app.get(
    "/api/learner-attendance/exam-attendance",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const date = cleanValue(req.query.date) || todayStr();
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          date,
          rows: DEMO_LEARNERS.slice(0, 25).map((l) => ({
            lsin: l.lsin,
            learner_name: l.learner_name,
            grade: l.grade,
            stream: l.stream,
            exam_name: "Mid-Term Assessment",
            paper_code: "MT-2026",
            room: `Hall ${l.stream}`,
            register_date: date,
            time_in: l.time_in || "08:30",
            status: l.status === "Absent" ? "Absent" : "Present",
            method: l.method || "manual"
          })),
          demo: true
        });
      }

      const rows = await query(
        `SELECT * FROM imis_lam_exam_attendance WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL ORDER BY room, learner_name LIMIT 500`,
        [institutionId, date]
      );
      res.json({ rev: REV, date, rows });
    })
  );

  app.get(
    "/api/learner-attendance/cocurricular",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const date = cleanValue(req.query.date) || todayStr();
      const activityType = cleanValue(req.query.activity_type);
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        let rows = DEMO_LEARNERS.slice(0, 20).map((l) => ({
          activity_type: "sports",
          activity_name: "Football practice",
          lsin: l.lsin,
          learner_name: l.learner_name,
          grade: l.grade,
          stream: l.stream,
          register_date: date,
          time_in: "15:45",
          status: "Present",
          method: l.method || "manual"
        }));
        if (activityType) rows = rows.map((r) => ({ ...r, activity_type: activityType, activity_name: `${activityType} session` }));
        return res.json({ rev: REV, date, rows, demo: true });
      }

      let sql = `SELECT * FROM imis_lam_cocurricular WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL`;
      const params = [institutionId, date];
      if (activityType) {
        sql += ` AND activity_type = ?`;
        params.push(activityType);
      }
      sql += ` ORDER BY activity_type, learner_name LIMIT 500`;
      const rows = await query(sql, params);
      res.json({ rev: REV, date, rows });
    })
  );

  app.get(
    "/api/learner-attendance/biometric",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) {
        await seedLamDemo(query, institutionId, req.user?.id);
        await syncBiometricFromEcosystem(query, institutionId);
      }

      if (!institutionId) {
        const enrolled = DEMO_LEARNERS.filter((l) => l.method === "fingerprint" || l.method === "face" || l.method === "RFID").length;
        return res.json({
          rev: REV,
          enrolled,
          total: DEMO_LEARNERS.length,
          enrollment_rate: Math.round((enrolled / DEMO_LEARNERS.length) * 100),
          rows: DEMO_LEARNERS.slice(0, 50).map((l) => ({
            lsin: l.lsin,
            learner_name: l.learner_name,
            grade: l.grade,
            stream: l.stream,
            fingerprint_enrolled: l.method === "fingerprint" ? 1 : 0,
            face_enrolled: l.method === "face" ? 1 : 0,
            rfid_card: l.method === "RFID" ? l.lsin : null,
            status: "Active"
          })),
          demo: true
        });
      }

      const rows = await query(`SELECT * FROM imis_lam_biometric WHERE institution_id = ? AND deleted_at IS NULL ORDER BY learner_name LIMIT 200`, [institutionId]);
      const enrolled = rows.filter((r) => r.fingerprint_enrolled || r.face_enrolled || r.rfid_card).length;
      res.json({ rev: REV, enrolled, total: rows.length, enrollment_rate: rows.length ? Math.round((enrolled / rows.length) * 100) : 0, rows });
    })
  );

  app.get(
    "/api/learner-attendance/command-centre",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const today = todayStr();
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      let feed = [];
      if (institutionId) {
        const auditRows = await query(
          `SELECT summary, entity_ref, created_at, user_name FROM imis_lam_audit_trail
           WHERE institution_id = ? AND action_code = 'LAM_CLOCK' ORDER BY created_at DESC LIMIT 50`,
          [institutionId]
        );
        feed = auditRows.map((r) => ({
          learner_name: r.summary?.split(" — ")[1] || r.entity_ref,
          lsin: r.entity_ref,
          event_type: r.summary?.includes("clock_out") ? "clock_out" : "clock_in",
          event_time: r.created_at ? String(r.created_at).slice(11, 16) : "—",
          method: "—",
          geofence_valid: 1,
          user_name: r.user_name
        }));
        if (!feed.length) {
          const daily = await query(
            `SELECT learner_name, lsin, time_in, time_out, method, geofence_valid, updated_at FROM imis_lam_daily_register
             WHERE institution_id = ? AND register_date = ? AND time_in IS NOT NULL AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 30`,
            [institutionId, today]
          );
          feed = daily.map((r) => ({
            learner_name: r.learner_name,
            lsin: r.lsin,
            event_type: r.time_out ? "clock_out" : "clock_in",
            event_time: r.time_out || r.time_in,
            method: r.method,
            geofence_valid: r.geofence_valid
          }));
        }
      } else {
        feed = DEMO_LEARNERS.slice(0, 8).map((l) => ({
          learner_name: l.learner_name,
          lsin: l.lsin,
          event_type: "clock_in",
          event_time: l.time_in || "07:50",
          method: l.method || "fingerprint",
          geofence_valid: 1
        }));
      }
      res.json({ rev: REV, feed, demo: !institutionId });
    })
  );

  app.get(
    "/api/learner-attendance/parent-notifications",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          rows: DEMO_LEARNERS.filter((l) => l.status === "Absent")
            .slice(0, 5)
            .map((l, i) => ({
              notification_ref: `PN-DEMO-${i + 1}`,
              lsin: l.lsin,
              learner_name: l.learner_name,
              channel: "SMS",
              trigger_type: "absence_alert",
              message_body: `${l.learner_name} was marked absent today.`,
              status: i % 2 === 0 ? "Sent" : "Pending",
              register_date: todayStr()
            })),
          demo: true
        });
      }

      const rows = await query(
        `SELECT * FROM imis_lam_parent_notifications WHERE institution_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`,
        [institutionId]
      );
      res.json({ rev: REV, rows });
    })
  );

  app.post(
    "/api/learner-attendance/parent-notifications/send",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const id = toNum(req.body?.id);
      if (!id) return res.status(400).json({ error: "Notification id required." });
      await query(`UPDATE imis_lam_parent_notifications SET status = 'Sent', sent_at = NOW() WHERE id = ? AND institution_id = ?`, [id, institutionId]);
      await lamAudit(query, institutionId, req.user, "LAM_PARENT_NOTIFY", "notification", id, null, "Parent notification sent", req.body);
      res.json({ message: "Notification marked as sent.", id });
    })
  );

  app.get(
    "/api/learner-attendance/corrections",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          rows: [
            { id: 1, correction_ref: "LCOR-DEMO-01", learner_name: "Brian Ochieng", lsin: "LSN-0002", register_date: todayStr(), field_changed: "time_in", original_value: "08:25", corrected_value: "08:00", status: "Pending", reason: "Bus delay" }
          ],
          demo: true
        });
      }

      const rows = await query(
        `SELECT * FROM imis_lam_corrections WHERE institution_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`,
        [institutionId]
      );
      res.json({ rev: REV, rows });
    })
  );

  app.post(
    "/api/learner-attendance/corrections",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const body = req.body || {};
      const ref = cleanValue(body.correction_ref) || `LCOR-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_lam_corrections (institution_id, correction_ref, lsin, learner_name, register_date, field_changed, original_value, corrected_value, reason, requested_by, status, daily_record_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
        [
          institutionId,
          ref,
          cleanValue(body.lsin),
          cleanValue(body.learner_name),
          cleanValue(body.register_date) || todayStr(),
          cleanValue(body.field_changed),
          cleanValue(body.original_value),
          cleanValue(body.corrected_value),
          cleanValue(body.reason),
          req.user?.name || req.user?.username || cleanValue(body.requested_by),
          body.daily_record_id || null
        ]
      );
      await lamAudit(query, institutionId, req.user, "LAM_CORRECTION_REQUEST", "correction", result.insertId, ref, "Correction requested", body);
      res.status(201).json({ message: "Correction submitted for approval.", id: result.insertId, ref });
    })
  );

  app.patch(
    "/api/learner-attendance/corrections/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const id = toNum(req.params.id);
      const status = cleanValue(req.body?.status);
      if (!["Approved", "Rejected"].includes(status)) return res.status(400).json({ error: "status must be Approved or Rejected." });

      const rows = await query(`SELECT * FROM imis_lam_corrections WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, [id, institutionId]);
      const row = rows[0];
      if (!row) return res.status(404).json({ error: "Correction not found." });

      await query(`UPDATE imis_lam_corrections SET status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?`, [status, req.user?.name || req.user?.username, id]);

      if (status === "Approved" && row.daily_record_id && row.field_changed && row.corrected_value) {
        const field = row.field_changed === "time_out" ? "time_out" : row.field_changed === "status" ? "status" : "time_in";
        await query(`UPDATE imis_lam_daily_register SET ${field} = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`, [row.corrected_value, row.daily_record_id, institutionId]);
        const daily = await query(`SELECT * FROM imis_lam_daily_register WHERE id = ?`, [row.daily_record_id]);
        if (daily[0]) await syncClassRegisterFromLam(query, institutionId, daily[0], req.user?.id);
      }

      await lamAudit(query, institutionId, req.user, "LAM_CORRECTION_DECIDE", "correction", id, row.correction_ref, `Correction ${status}`, req.body);
      res.json({ message: `Correction ${status.toLowerCase()}.`, id, status });
    })
  );

  app.get(
    "/api/learner-attendance/analytics",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      const today = todayStr();
      if (!institutionId) {
        return res.json({
          rev: REV,
          by_grade: GRADES.map((g) => ({ label: g, value: 12 + Math.floor(Math.random() * 3) })),
          by_status: [
            { label: "Present", value: 75 },
            { label: "Late", value: 8 },
            { label: "Absent", value: 10 },
            { label: "Excused", value: 7 }
          ],
          chronic_absentees: DEMO_LEARNERS.filter((l) => l.status === "Absent")
            .slice(0, 5)
            .map((l) => ({ learner_name: l.learner_name, lsin: l.lsin, absence_days: 3 + Math.floor(Math.random() * 4) })),
          demo: true
        });
      }

      const gradeRows = await query(
        `SELECT grade, COUNT(*) total FROM imis_lam_daily_register WHERE institution_id = ? AND register_date = ? AND status IN ('Present','Late') AND deleted_at IS NULL GROUP BY grade`,
        [institutionId, today]
      );
      const statusRows = await query(
        `SELECT status, COUNT(*) total FROM imis_lam_daily_register WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL GROUP BY status`,
        [institutionId, today]
      );
      const chronic = await query(
        `SELECT learner_name, lsin, SUM(status = 'Absent') absence_days FROM imis_lam_daily_register
         WHERE institution_id = ? AND deleted_at IS NULL GROUP BY learner_name, lsin HAVING absence_days > 0 ORDER BY absence_days DESC LIMIT 8`,
        [institutionId]
      );
      res.json({
        rev: REV,
        by_grade: gradeRows.map((r) => ({ label: r.grade, value: toNum(r.total) })),
        by_status: statusRows.map((r) => ({ label: r.status, value: toNum(r.total) })),
        chronic_absentees: chronic
      });
    })
  );

  app.get(
    "/api/learner-attendance/ai-risk",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedLamDemo(query, institutionId, req.user?.id);

      if (institutionId) {
        const riskRows = await query(
          `SELECT lsin, learner_name, grade, stream, SUM(status = 'Absent') absences, SUM(late_minutes) late_mins
           FROM imis_lam_daily_register WHERE institution_id = ? AND deleted_at IS NULL GROUP BY lsin, learner_name, grade, stream ORDER BY absences DESC, late_mins DESC LIMIT 20`,
          [institutionId]
        );
        if (riskRows.length) {
          return res.json({
            rev: REV,
            riskScores: riskRows.map((r) => {
              const score = Math.min(99, toNum(r.absences) * 20 + toNum(r.late_mins) * 0.3 + 5);
              return {
                lsin: r.lsin,
                learner_name: r.learner_name,
                grade: r.grade,
                stream: r.stream,
                risk_score: Math.round(score),
                trend: score > 60 ? "rising" : score > 35 ? "moderate" : "stable",
                factors: toNum(r.absences) > 2 ? ["Chronic absence pattern"] : toNum(r.late_mins) > 30 ? ["Repeated lateness"] : ["Within normal range"]
              };
            })
          });
        }
      }

      const scores = DEMO_LEARNERS.filter((l) => l.status === "Absent" || l.status === "Late")
        .slice(0, 10)
        .map((l, i) => ({
          lsin: l.lsin,
          learner_name: l.learner_name,
          grade: l.grade,
          stream: l.stream,
          risk_score: l.status === "Absent" ? 68 + i * 2 : 42 + i,
          trend: l.status === "Absent" ? "high" : "rising",
          factors: l.status === "Absent" ? ["Unexcused absence"] : ["Late arrival pattern"]
        }));
      res.json({ rev: REV, riskScores: scores, demo: !institutionId });
    })
  );

  app.get(
    "/api/learner-attendance/audit",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.json({
          rev: REV,
          rows: [{ action_code: "LAM_SEED", summary: "Learner attendance demo data seeded (100 learners)", user_name: "System", created_at: new Date().toISOString() }],
          demo: true
        });
      }
      const rows = await query(`SELECT * FROM imis_lam_audit_trail WHERE institution_id = ? ORDER BY created_at DESC LIMIT 200`, [institutionId]);
      res.json({ rev: REV, rows });
    })
  );

  app.get(
    "/api/learner-attendance/reports/:format",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureLamTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const format = cleanValue(req.params.format).toLowerCase();
      const date = cleanValue(req.query.date) || todayStr();
      const actorScope = resolveDailyRegisterActorScope(req.user || {}, req.query || {});
      if (actorScope.error) return res.status(actorScope.status || 403).json({ error: actorScope.error });
      const grade = actorScope.grade || cleanValue(req.query.grade);
      const stream = actorScope.stream || cleanValue(req.query.stream);
      const reportType = cleanValue(req.query.type) || "daily-register";

      let rows = [];
      if (institutionId) {
        await seedLamDemo(query, institutionId, req.user?.id);
        if (reportType === "lesson-attendance") {
          rows = await query(`SELECT * FROM imis_lam_lesson_attendance WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL ORDER BY learner_name LIMIT 500`, [institutionId, date]);
        } else {
          let sql = `SELECT lsin, admission_no, learner_name, gender, grade, stream, time_in, time_out, status, method, remarks FROM imis_lam_daily_register WHERE institution_id = ? AND register_date = ? AND deleted_at IS NULL`;
          const params = [institutionId, date];
          if (grade) {
            sql += ` AND grade = ?`;
            params.push(grade);
          }
          if (stream) {
            sql += ` AND stream = ?`;
            params.push(stream);
          }
          sql += ` ORDER BY grade, stream, learner_name`;
          rows = await query(sql, params);
        }
      } else {
        rows = DEMO_LEARNERS.map((l, i) => ({ ...l, register_date: date, row_no: i + 1 }));
        if (grade) rows = rows.filter((r) => r.grade === grade);
        if (stream) rows = rows.filter((r) => r.stream === stream);
      }

      const title = `Learner Attendance Report — ${date}`;
      if (format === "csv") {
        const header = "No,LSIN,Admission,Name,Gender,Grade,Stream,Time In,Time Out,Status,Method,Remarks\n";
        const body = rows
          .map(
            (r, i) =>
              `${i + 1},"${r.lsin || ""}","${r.admission_no || ""}","${r.learner_name}","${r.gender || ""}","${r.grade || ""}","${r.stream || ""}","${r.time_in || ""}","${r.time_out || ""}","${r.status || ""}","${r.method || ""}","${(r.remarks || "").replace(/"/g, "'")}"`
          )
          .join("\n");
        res.setHeader("Content-Type", "text/csv");
        res.setHeader("Content-Disposition", `attachment; filename="learner-attendance-${date}.csv"`);
        return res.send(header + body);
      }

      if (format === "pdf") {
        const lines = rows.slice(0, 40).map((r) => `${r.learner_name} | ${r.grade} ${r.stream} | ${r.status} | In: ${r.time_in || "—"}`);
        const pdfContent = `%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Contents 4 0 R>>endobj\n4 0 obj<</Length ${title.length + lines.join("").length + 50}>>stream\nBT /F1 12 Tf 50 750 Td (${title.replace(/[()\\]/g, "")}) Tj ${lines.map((l) => `0 -14 Td (${l.replace(/[()\\]/g, "").slice(0, 80)}) Tj`).join(" ")} ET\nendstream\nendobj\nxref\n0 5\ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n0\n%%EOF`;
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="learner-attendance-${date}.pdf"`);
        return res.send(pdfContent);
      }

      res.json({ rev: REV, title, date, format: format || "json", rows, print_ready: true });
    })
  );
}

module.exports = {
  mountLearnerAttendanceManagement,
  ensureLamTables,
  seedLamDemo,
  REV,
  CLOCK_METHODS,
  DEMO_LEARNERS,
  SUBMODULE_KEYS
};
