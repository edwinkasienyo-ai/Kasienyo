/**
 * IMIS Staff Attendance & Workforce Management (rev340).
 */
const REV = "rev340";
const {
  formatEventTimeWithMs,
  formatClockDisplayWithMs,
  evaluateClockWindow,
  getActiveClockSchedule,
  hasApprovedLateClockIn,
  getTodayClockState,
  resolveClockWindowStatus
} = require("../src/services/staffClockWindowService");

const CLOCK_METHODS = ["fingerprint", "face", "RFID", "QR", "mobile", "web", "manual", "device import"];
const STAFF_CATEGORIES = ["Teacher", "Support Staff", "Learner"];
const SUBMODULE_KEYS = [
  "clock-in-out-management",
  "teacher-clock",
  "support-clock",
  "attendance-database",
  "biometric-centre",
  "command-centre",
  "corrections",
  "analytics",
  "devices",
  "audit"
];

const DEMO_TEACHERS = [
  { name: "Edwin Kamau", staff_id: "TCH-001", status: "Present", method: "fingerprint", clock_in: "07:52", clock_out: "16:05", late: 0 },
  { name: "Jane Wanjiru", staff_id: "TCH-002", status: "Late", method: "mobile", clock_in: "08:22", clock_out: "16:10", late: 22 },
  { name: "Peter Omondi", staff_id: "TCH-003", status: "On Leave", method: "—", clock_in: "", clock_out: "", late: 0 },
  { name: "Mary Akinyi", staff_id: "TCH-004", status: "Present", method: "face", clock_in: "07:45", clock_out: "", late: 0 }
];

const DEMO_SUPPORT = [
  { name: "George Mutua", staff_id: "SUP-001", status: "Present", method: "RFID", clock_in: "06:58", clock_out: "15:30", late: 0 },
  { name: "Ruth Chebet", staff_id: "SUP-002", status: "Late", method: "QR", clock_in: "07:18", clock_out: "15:45", late: 18 },
  { name: "Kevin Otieno", staff_id: "SUP-003", status: "Absent", method: "—", clock_in: "", clock_out: "", late: 0 },
  { name: "Florence Njeri", staff_id: "SUP-004", status: "Present", method: "device import", clock_in: "07:02", clock_out: "16:00", late: 0 }
];

const CAMPUS_GEOFENCE = { lat: -1.286389, lng: 36.817223, radius_m: 500 };

function toNum(v) {
  return Number(v || 0);
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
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

function minutesToTime(m) {
  const mins = Math.max(0, Math.round(m));
  const h = Math.floor(mins / 60) % 24;
  const mm = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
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
  return {
    valid: distance <= CAMPUS_GEOFENCE.radius_m,
    distance_m: Math.round(distance),
    radius_m: CAMPUS_GEOFENCE.radius_m
  };
}

function defaultShift() {
  return { start: "08:00", end: "17:00", grace_minutes: 15, expected_hours: 8 };
}

function calcDailyMetrics(clockIn, clockOut, shift = defaultShift()) {
  const inMin = parseTimeToMinutes(clockIn);
  const outMin = parseTimeToMinutes(clockOut);
  const shiftStart = parseTimeToMinutes(shift.start) ?? 480;
  const shiftEnd = parseTimeToMinutes(shift.end) ?? 1020;
  const expectedMins = toNum(shift.expected_hours) * 60 || shiftEnd - shiftStart;

  let lateMinutes = 0;
  if (inMin != null && inMin > shiftStart + toNum(shift.grace_minutes)) {
    lateMinutes = inMin - shiftStart;
  }

  let hoursWorked = 0;
  let overtimeMinutes = 0;
  let undertimeMinutes = 0;

  if (inMin != null && outMin != null && outMin > inMin) {
    hoursWorked = (outMin - inMin) / 60;
    const workedMins = outMin - inMin;
    if (workedMins > expectedMins) overtimeMinutes = workedMins - expectedMins;
    else if (workedMins < expectedMins) undertimeMinutes = expectedMins - workedMins;
    if (outMin > shiftEnd) overtimeMinutes = Math.max(overtimeMinutes, outMin - shiftEnd);
  }

  return {
    hours_worked: Math.round(hoursWorked * 100) / 100,
    late_minutes: lateMinutes,
    overtime_minutes: overtimeMinutes,
    undertime_minutes: undertimeMinutes
  };
}

async function ensureSwfTables(query) {
  const ddl = [
    `CREATE TABLE IF NOT EXISTS imis_swf_shifts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      shift_code VARCHAR(32) NOT NULL,
      shift_name VARCHAR(128) NULL,
      start_time VARCHAR(16) DEFAULT '08:00',
      end_time VARCHAR(16) DEFAULT '17:00',
      grace_minutes INT DEFAULT 15,
      expected_hours DECIMAL(4,2) DEFAULT 8,
      is_default TINYINT(1) DEFAULT 0,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_swf_shift_inst (institution_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_clock_events (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      staff_id VARCHAR(64) NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_category VARCHAR(32) DEFAULT 'Teacher',
      event_type VARCHAR(16) NOT NULL,
      event_at DATETIME NOT NULL,
      event_date DATE NOT NULL,
      event_time VARCHAR(16) NULL,
      method VARCHAR(32) DEFAULT 'manual',
      device_id VARCHAR(64) NULL,
      gps_lat DECIMAL(10,7) NULL,
      gps_lng DECIMAL(10,7) NULL,
      geofence_valid TINYINT(1) DEFAULT 1,
      geofence_distance_m INT NULL,
      biometric_status VARCHAR(32) NULL,
      photo_url VARCHAR(512) NULL,
      ip_address VARCHAR(64) NULL,
      remarks TEXT NULL,
      created_by_user_id VARCHAR(100) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_swf_clock_inst_date (institution_id, event_date),
      INDEX idx_swf_clock_staff (institution_id, staff_id, event_date)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_attendance_daily (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      staff_id VARCHAR(64) NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_category VARCHAR(32) DEFAULT 'Teacher',
      attendance_date DATE NOT NULL,
      clock_in_time VARCHAR(16) NULL,
      clock_out_time VARCHAR(16) NULL,
      hours_worked DECIMAL(6,2) DEFAULT 0,
      late_minutes INT DEFAULT 0,
      overtime_minutes INT DEFAULT 0,
      undertime_minutes INT DEFAULT 0,
      status VARCHAR(32) DEFAULT 'Absent',
      method_primary VARCHAR(32) NULL,
      shift_id INT NULL,
      geofence_ok TINYINT(1) DEFAULT 1,
      correction_id INT NULL,
      leave_request_id INT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_swf_daily_inst_date (institution_id, attendance_date),
      INDEX idx_swf_daily_staff (institution_id, staff_id, attendance_date)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_biometric_enrollment (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      staff_id VARCHAR(64) NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_category VARCHAR(32) DEFAULT 'Teacher',
      fingerprint_enrolled TINYINT(1) DEFAULT 0,
      face_enrolled TINYINT(1) DEFAULT 0,
      rfid_card VARCHAR(64) NULL,
      enrollment_date DATE NULL,
      device_id VARCHAR(64) NULL,
      status VARCHAR(32) DEFAULT 'Active',
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_swf_bio_inst (institution_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_devices (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      device_code VARCHAR(64) NOT NULL,
      device_name VARCHAR(255) NULL,
      location VARCHAR(128) NULL,
      device_type VARCHAR(64) DEFAULT 'Biometric',
      status VARCHAR(32) DEFAULT 'Online',
      last_sync_at DATETIME NULL,
      battery_pct INT DEFAULT 100,
      firmware VARCHAR(32) NULL,
      attendance_device_id INT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_swf_dev_inst (institution_id)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_corrections (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      correction_ref VARCHAR(64) NULL,
      staff_id VARCHAR(64) NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_category VARCHAR(32) NULL,
      attendance_date DATE NOT NULL,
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
      INDEX idx_swf_corr_inst (institution_id, status)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_overtime (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      staff_id VARCHAR(64) NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_category VARCHAR(32) NULL,
      overtime_date DATE NOT NULL,
      minutes INT DEFAULT 0,
      approved_minutes INT DEFAULT 0,
      status VARCHAR(32) DEFAULT 'Pending',
      reason TEXT NULL,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_swf_ot_inst (institution_id, overtime_date)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_audit_trail (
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
      INDEX idx_swf_audit_inst (institution_id, created_at)
    )`,
    `CREATE TABLE IF NOT EXISTS imis_swf_clock_schedules (
      id INT AUTO_INCREMENT PRIMARY KEY,
      institution_id INT NOT NULL,
      category VARCHAR(32) NOT NULL,
      effective_date DATE NOT NULL,
      time_in VARCHAR(16) NOT NULL,
      time_in_grace_minutes INT DEFAULT 15,
      time_out VARCHAR(16) NOT NULL,
      time_out_grace_minutes INT DEFAULT 5,
      deleted_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_swf_clock_sched_inst (institution_id, category, effective_date)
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

async function swfAudit(query, institutionId, user, action, entityType, entityId, entityRef, summary, payload) {
  await query(
    `INSERT INTO imis_swf_audit_trail (institution_id, action_code, entity_type, entity_id, entity_ref, summary, payload_json, user_id, user_name)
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

async function checkStaffOnLeave(query, institutionId, staffName, date) {
  try {
    const rows = await query(
      `SELECT id, leave_type, status FROM hr_leave_requests
       WHERE institution_id = ? AND applicant_name = ? AND status IN ('Approved','Active')
         AND ? BETWEEN start_date AND end_date LIMIT 1`,
      [institutionId, staffName, date]
    );
    return rows[0] || null;
  } catch (_) {
    return null;
  }
}

async function syncDevicesFromEcosystem(query, institutionId) {
  try {
    const eco = await query(
      `SELECT id, device_code, device_name, location, device_type, status, last_sync_at, battery_pct, firmware
       FROM imis_attendance_devices WHERE institution_id = ? AND deleted_at IS NULL`,
      [institutionId]
    );
    for (const d of eco) {
      const existing = await query(
        `SELECT id FROM imis_swf_devices WHERE institution_id = ? AND device_code = ? AND deleted_at IS NULL LIMIT 1`,
        [institutionId, d.device_code]
      );
      if (existing.length) {
        await query(
          `UPDATE imis_swf_devices SET device_name=?, location=?, device_type=?, status=?, last_sync_at=?, battery_pct=?, firmware=?, attendance_device_id=?, updated_at=NOW()
           WHERE id = ?`,
          [d.device_name, d.location, d.device_type, d.status, d.last_sync_at, d.battery_pct, d.firmware, d.id, existing[0].id]
        );
      } else {
        await query(
          `INSERT INTO imis_swf_devices (institution_id, device_code, device_name, location, device_type, status, last_sync_at, battery_pct, firmware, attendance_device_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [institutionId, d.device_code, d.device_name, d.location, d.device_type, d.status, d.last_sync_at, d.battery_pct, d.firmware, d.id]
        );
      }
    }
  } catch (_) {
    /* attendance ecosystem devices optional */
  }
}

async function seedSwfDemo(query, institutionId, userId) {
  const existing = await countRows(query, "imis_swf_attendance_daily", institutionId);
  if (existing > 0) return;

  const date = todayStr();
  await query(
    `INSERT INTO imis_swf_shifts (institution_id, shift_code, shift_name, start_time, end_time, grace_minutes, expected_hours, is_default)
     VALUES (?, 'STD-DAY', 'Standard Day Shift', '08:00', '17:00', 15, 8, 1)`,
    [institutionId]
  );

  const allStaff = [
    ...DEMO_TEACHERS.map((s) => ({ ...s, staff_category: "Teacher" })),
    ...DEMO_SUPPORT.map((s) => ({ ...s, staff_category: "Support Staff" }))
  ];

  for (const s of allStaff) {
    const metrics = calcDailyMetrics(s.clock_in, s.clock_out);
    let status = s.status;
    let leaveId = null;
    if (status === "On Leave") {
      leaveId = null;
    } else if (!s.clock_in && status !== "Absent") {
      status = "Absent";
    } else if (s.late > 0 && status === "Present") {
      status = "Late";
    }

    const daily = await query(
      `INSERT INTO imis_swf_attendance_daily (
        institution_id, staff_id, staff_name, staff_category, attendance_date,
        clock_in_time, clock_out_time, hours_worked, late_minutes, overtime_minutes, undertime_minutes,
        status, method_primary, geofence_ok
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        institutionId,
        s.staff_id,
        s.name,
        s.staff_category,
        date,
        s.clock_in || null,
        s.clock_out || null,
        metrics.hours_worked,
        s.late || metrics.late_minutes,
        metrics.overtime_minutes,
        metrics.undertime_minutes,
        status,
        s.method === "—" ? null : s.method
      ]
    );

    if (s.clock_in) {
      await query(
        `INSERT INTO imis_swf_clock_events (institution_id, staff_id, staff_name, staff_category, event_type, event_at, event_date, event_time, method, geofence_valid, biometric_status, created_by_user_id)
         VALUES (?, ?, ?, ?, 'clock_in', NOW(), ?, ?, ?, 1, 'verified', ?)`,
        [institutionId, s.staff_id, s.name, s.staff_category, date, s.clock_in, s.method, userId]
      );
    }
    if (s.clock_out) {
      await query(
        `INSERT INTO imis_swf_clock_events (institution_id, staff_id, staff_name, staff_category, event_type, event_at, event_date, event_time, method, geofence_valid, created_by_user_id)
         VALUES (?, ?, ?, ?, 'clock_out', NOW(), ?, ?, ?, 1, ?)`,
        [institutionId, s.staff_id, s.name, s.staff_category, date, s.clock_out, s.method, userId]
      );
    }

    await query(
      `INSERT INTO imis_swf_biometric_enrollment (institution_id, staff_id, staff_name, staff_category, fingerprint_enrolled, face_enrolled, rfid_card, enrollment_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
      [
        institutionId,
        s.staff_id,
        s.name,
        s.staff_category,
        s.method === "fingerprint" ? 1 : Math.random() > 0.3 ? 1 : 0,
        s.method === "face" ? 1 : Math.random() > 0.5 ? 1 : 0,
        s.method === "RFID" ? s.staff_id : null,
        date
      ]
    );

    if (metrics.overtime_minutes > 0) {
      await query(
        `INSERT INTO imis_swf_overtime (institution_id, staff_id, staff_name, staff_category, overtime_date, minutes, approved_minutes, status, reason)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'Pending', 'Auto-detected overtime')`,
        [institutionId, s.staff_id, s.name, s.staff_category, date, metrics.overtime_minutes]
      );
    }

    if (s.status === "Late") {
      await query(
        `INSERT INTO imis_swf_corrections (institution_id, correction_ref, staff_id, staff_name, staff_category, attendance_date, field_changed, original_value, corrected_value, reason, requested_by, status, daily_record_id)
         VALUES (?, ?, ?, ?, ?, ?, 'clock_in_time', ?, '08:00', 'Traffic delay — request adjustment', ?, 'Pending', ?)`,
        [institutionId, `COR-${Date.now()}-${s.staff_id}`, s.staff_id, s.name, s.staff_category, date, s.clock_in, s.name, daily.insertId]
      );
    }
  }

  const devCount = await countRows(query, "imis_swf_devices", institutionId);
  if (!devCount) {
    const devices = [
      { code: "BIO-MAIN-01", name: "Main Gate Biometric", loc: "Main Gate", type: "Biometric" },
      { code: "BIO-STAFF-02", name: "Staff Room Terminal", loc: "Staff Room", type: "Biometric" },
      { code: "RFID-CANTEEN", name: "Canteen RFID Reader", loc: "Canteen", type: "RFID" },
      { code: "MOB-GEO-01", name: "Mobile Geofence Check", loc: "Campus Perimeter", type: "Mobile" }
    ];
    for (const d of devices) {
      await query(
        `INSERT INTO imis_swf_devices (institution_id, device_code, device_name, location, device_type, status, last_sync_at, battery_pct, firmware)
         VALUES (?, ?, ?, ?, ?, 'Online', NOW(), ?, '1.2.0')`,
        [institutionId, d.code, d.name, d.loc, d.type, 85 + Math.floor(Math.random() * 15)]
      );
    }
  }

  await syncDevicesFromEcosystem(query, institutionId);
  await swfAudit(query, institutionId, { id: userId }, "SWF_SEED", "attendance", null, null, "Staff workforce demo data seeded", { staff_count: allStaff.length });
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return Number(req.user?.institution_id || 0) || null;
}

function demoDashboardStats() {
  const teachers = DEMO_TEACHERS;
  const support = DEMO_SUPPORT;
  const present = [...teachers, ...support].filter((s) => s.status === "Present" || s.status === "Late").length;
  const absent = [...teachers, ...support].filter((s) => s.status === "Absent").length;
  const onLeave = [...teachers, ...support].filter((s) => s.status === "On Leave").length;
  const late = [...teachers, ...support].filter((s) => s.status === "Late").length;
  return {
    teachers_present: teachers.filter((s) => s.status === "Present" || s.status === "Late").length,
    teachers_expected: teachers.length,
    support_present: support.filter((s) => s.status === "Present" || s.status === "Late").length,
    support_expected: support.length,
    total_present: present,
    total_absent: absent,
    on_leave: onLeave,
    late_today: late,
    overtime_pending: 2,
    corrections_pending: 2,
    biometric_enrollment_rate: 87,
    devices_online: 4,
    devices_total: 4,
    geofence_violations: 0,
    attendance_rate: Math.round((present / (present + absent + onLeave)) * 1000) / 10,
    demo: true
  };
}

async function aggregateDailyRecord(query, institutionId, staffId, staffName, staffCategory, date, shift = defaultShift()) {
  const events = await query(
    `SELECT event_type, event_time, method, geofence_valid FROM imis_swf_clock_events
     WHERE institution_id = ? AND staff_id = ? AND event_date = ? ORDER BY event_at ASC`,
    [institutionId, staffId, date]
  );
  const clockIn = events.find((e) => e.event_type === "clock_in");
  const clockOut = [...events].reverse().find((e) => e.event_type === "clock_out");
  const clockInTime = clockIn?.event_time || null;
  const clockOutTime = clockOut?.event_time || null;
  const methodPrimary = clockIn?.method || null;
  const geofenceOk = events.every((e) => e.geofence_valid !== 0) ? 1 : 0;

  const leave = await checkStaffOnLeave(query, institutionId, staffName, date);
  let status = "Absent";
  let leaveRequestId = null;

  if (leave) {
    status = "On Leave";
    leaveRequestId = leave.id;
  } else if (clockInTime) {
    const metrics = calcDailyMetrics(clockInTime, clockOutTime, shift);
    status = metrics.late_minutes > 0 ? "Late" : "Present";
    const existing = await query(
      `SELECT id FROM imis_swf_attendance_daily WHERE institution_id = ? AND staff_id = ? AND attendance_date = ? AND deleted_at IS NULL LIMIT 1`,
      [institutionId, staffId, date]
    );
    const metricsVals = [clockInTime, clockOutTime, metrics.hours_worked, metrics.late_minutes, metrics.overtime_minutes, metrics.undertime_minutes, status, methodPrimary, geofenceOk, leaveRequestId];
    if (existing.length) {
      await query(
        `UPDATE imis_swf_attendance_daily SET clock_in_time=?, clock_out_time=?, hours_worked=?, late_minutes=?, overtime_minutes=?, undertime_minutes=?, status=?, method_primary=?, geofence_ok=?, leave_request_id=?, updated_at=NOW() WHERE id=?`,
        [...metricsVals, existing[0].id]
      );
      if (metrics.overtime_minutes > 0) {
        await query(
          `INSERT INTO imis_swf_overtime (institution_id, staff_id, staff_name, staff_category, overtime_date, minutes, status, reason)
           VALUES (?, ?, ?, ?, ?, ?, 'Pending', 'Auto-detected on clock-out')
           ON DUPLICATE KEY UPDATE minutes=VALUES(minutes)`,
          [institutionId, staffId, staffName, staffCategory, date, metrics.overtime_minutes]
        ).catch(() => null);
      }
      return existing[0].id;
    }
    const ins = await query(
      `INSERT INTO imis_swf_attendance_daily (institution_id, staff_id, staff_name, staff_category, attendance_date, clock_in_time, clock_out_time, hours_worked, late_minutes, overtime_minutes, undertime_minutes, status, method_primary, geofence_ok, leave_request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [institutionId, staffId, staffName, staffCategory, date, ...metricsVals]
    );
    return ins.insertId;
  }
  return null;
}

function mountStaffWorkforceManagement(app, deps = {}) {
  const { auth, asyncHandler, query, auditLog, enforceModuleAccess, enforcePermission, PERMISSIONS, MODULE_KEYS } = deps;
  if (!app || !auth || !query) return;

  const moduleKey = MODULE_KEYS?.ATTENDANCE || "attendance";
  const viewGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.VIEW)].filter(Boolean);
  const editGuard = [auth, enforceModuleAccess?.(moduleKey), enforcePermission?.(PERMISSIONS?.EDIT || PERMISSIONS?.VIEW)].filter(Boolean);

  app.get(
    "/api/staff-workforce/health",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, status: "ok", methods: CLOCK_METHODS, categories: STAFF_CATEGORIES, submodules: SUBMODULE_KEYS });
    })
  );

  app.get(
    "/api/staff-workforce/meta",
    ...viewGuard,
    asyncHandler(async (_req, res) => {
      res.json({ methods: CLOCK_METHODS, categories: STAFF_CATEGORIES, geofence: CAMPUS_GEOFENCE, submodules: SUBMODULE_KEYS });
    })
  );

  app.get(
    "/api/staff-workforce/dashboard",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) {
        await seedSwfDemo(query, institutionId, req.user?.id);
        await syncDevicesFromEcosystem(query, institutionId);
      }

      if (!institutionId) return res.json({ rev: REV, ...demoDashboardStats() });

      const today = todayStr();
      const rows = await query(
        `SELECT staff_category, status, COUNT(*) total FROM imis_swf_attendance_daily
         WHERE institution_id = ? AND attendance_date = ? AND deleted_at IS NULL GROUP BY staff_category, status`,
        [institutionId, today]
      );
      let teachersPresent = 0;
      let supportPresent = 0;
      let totalAbsent = 0;
      let onLeave = 0;
      let lateToday = 0;
      for (const r of rows) {
        const n = toNum(r.total);
        if (r.status === "Absent") totalAbsent += n;
        if (r.status === "On Leave") onLeave += n;
        if (r.status === "Late") lateToday += n;
        if (r.status === "Present" || r.status === "Late") {
          if (r.staff_category === "Teacher") teachersPresent += n;
          else supportPresent += n;
        }
      }
      const teachersExpected = await countRows(query, "imis_swf_attendance_daily", institutionId, `AND staff_category = 'Teacher' AND attendance_date = '${today}'`);
      const supportExpected = await countRows(query, "imis_swf_attendance_daily", institutionId, `AND staff_category = 'Support Staff' AND attendance_date = '${today}'`);
      const correctionsPending = await countRows(query, "imis_swf_corrections", institutionId, "AND status = 'Pending'");
      const overtimePending = await countRows(query, "imis_swf_overtime", institutionId, "AND status = 'Pending'");
      const devicesOnline = await countRows(query, "imis_swf_devices", institutionId, "AND status = 'Online'");
      const devicesTotal = await countRows(query, "imis_swf_devices", institutionId);
      const bioRows = await query(`SELECT fingerprint_enrolled, face_enrolled FROM imis_swf_biometric_enrollment WHERE institution_id = ? AND deleted_at IS NULL`, [institutionId]);
      const bioRate = bioRows.length ? Math.round((bioRows.filter((b) => b.fingerprint_enrolled || b.face_enrolled).length / bioRows.length) * 100) : 0;
      const totalPresent = teachersPresent + supportPresent;
      const denom = totalPresent + totalAbsent + onLeave || 1;

      res.json({
        rev: REV,
        teachers_present: teachersPresent,
        teachers_expected: teachersExpected || DEMO_TEACHERS.length,
        support_present: supportPresent,
        support_expected: supportExpected || DEMO_SUPPORT.length,
        total_present: totalPresent,
        total_absent: totalAbsent,
        on_leave: onLeave,
        late_today: lateToday,
        overtime_pending: overtimePending,
        corrections_pending: correctionsPending,
        biometric_enrollment_rate: bioRate,
        devices_online: devicesOnline,
        devices_total: devicesTotal,
        geofence_violations: 0,
        attendance_rate: Math.round((totalPresent / denom) * 1000) / 10
      });
    })
  );

  app.get(
    "/api/staff-workforce/trends",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const days = Math.min(30, Math.max(1, toNum(req.query.days) || 7));
      const trends = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().slice(0, 10);
        let present = 0;
        if (institutionId) {
          present = await countRows(
            query,
            "imis_swf_attendance_daily",
            institutionId,
            `AND attendance_date = '${ds}' AND status IN ('Present','Late')`
          );
        } else {
          present = 6 + Math.floor(Math.random() * 3);
        }
        trends.push({ date: ds, present });
      }
      res.json({ rev: REV, trends });
    })
  );

  app.get(
    "/api/staff-workforce/daily",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const date = cleanValue(req.query.date) || todayStr();
      const category = cleanValue(req.query.category);

      if (!institutionId) {
        const demo = category === "Support Staff" ? DEMO_SUPPORT : category === "Teacher" ? DEMO_TEACHERS : [...DEMO_TEACHERS, ...DEMO_SUPPORT];
        return res.json({
          rev: REV,
          date,
          rows: demo.map((s) => ({
            staff_id: s.staff_id,
            staff_name: s.name,
            staff_category: DEMO_TEACHERS.includes(s) ? "Teacher" : "Support Staff",
            attendance_date: date,
            clock_in_time: s.clock_in,
            clock_out_time: s.clock_out,
            status: s.status,
            method_primary: s.method,
            late_minutes: s.late || 0,
            hours_worked: calcDailyMetrics(s.clock_in, s.clock_out).hours_worked
          })),
          demo: true
        });
      }

      if (institutionId) await seedSwfDemo(query, institutionId, req.user?.id);
      let sql = `SELECT * FROM imis_swf_attendance_daily WHERE institution_id = ? AND attendance_date = ? AND deleted_at IS NULL`;
      const params = [institutionId, date];
      if (category) {
        sql += ` AND staff_category = ?`;
        params.push(category);
      }
      sql += ` ORDER BY staff_name ASC`;
      const rows = await query(sql, params);
      res.json({ rev: REV, date, rows });
    })
  );

  app.get(
    "/api/staff-workforce/clock-window",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const category = cleanValue(req.query.category) || "Teacher";
      const staffId = cleanValue(req.query.staff_id);
      const date = cleanValue(req.query.date) || todayStr();
      if (!institutionId) {
        const schedule = { category, time_in: "07:30", time_in_grace_minutes: 15, time_out: "16:00", time_out_grace_minutes: 5 };
        return res.json({
          rev: REV,
          demo: true,
          date,
          schedule,
          clock_in_allowed: true,
          clock_out_allowed: false,
          server_time: formatEventTimeWithMs(new Date())
        });
      }
      const status = await resolveClockWindowStatus(query, institutionId, { category, staffId, dateStr: date });
      res.json({ rev: REV, ...status });
    })
  );

  app.post(
    "/api/staff-workforce/clock",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required for clock events." });

      const body = req.body || {};
      const eventType = cleanValue(body.event_type || body.action).toLowerCase();
      if (!["clock_in", "clock_out", "in", "out"].includes(eventType)) {
        return res.status(400).json({ error: "event_type must be clock_in or clock_out." });
      }
      const normalizedType = eventType.includes("out") ? "clock_out" : "clock_in";
      const staffId = cleanValue(body.staff_id) || `STF-${Date.now()}`;
      const staffName = cleanValue(body.staff_name);
      const staffCategory = cleanValue(body.staff_category) || "Teacher";
      const method = cleanValue(body.method) || "manual";
      if (!staffName) return res.status(400).json({ error: "staff_name is required." });
      if (!CLOCK_METHODS.includes(method)) return res.status(400).json({ error: "Invalid clock method." });

      const now = new Date();
      const date = cleanValue(body.date) || todayStr();
      const time = formatEventTimeWithMs(now);
      const schedule = await getActiveClockSchedule(query, institutionId, staffCategory, date);
      const lateOverride = await hasApprovedLateClockIn(query, institutionId, staffId, date);
      const state = await getTodayClockState(query, institutionId, staffId, date);
      const windowEval = evaluateClockWindow(schedule, now, normalizedType, {
        hasLateOverride: lateOverride,
        hasClockIn: state.has_clock_in,
        hasClockOut: state.has_clock_out
      });
      if (!windowEval.allowed) {
        return res.status(403).json({ error: windowEval.reason, code: windowEval.late ? "LATE_REQUIRES_HOI" : "CLOCK_WINDOW_CLOSED" });
      }

      const geo = validateGeofence(body.gps_lat, body.gps_lng);

      const leave = await checkStaffOnLeave(query, institutionId, staffName, date);
      if (leave && normalizedType === "clock_in") {
        await aggregateDailyRecord(query, institutionId, staffId, staffName, staffCategory, date);
        await swfAudit(query, institutionId, req.user, "SWF_CLOCK_BLOCKED_LEAVE", "clock", null, staffId, `${staffName} on approved leave`, body);
        return res.status(409).json({ error: "Staff member is on approved leave.", status: "On Leave", leave_type: leave.leave_type });
      }

      const result = await query(
        `INSERT INTO imis_swf_clock_events (
          institution_id, staff_id, staff_name, staff_category, event_type, event_at, event_date, event_time,
          method, device_id, gps_lat, gps_lng, geofence_valid, geofence_distance_m, biometric_status, photo_url, remarks, created_by_user_id
        ) VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          staffId,
          staffName,
          staffCategory,
          normalizedType,
          date,
          time,
          method,
          cleanValue(body.device_id) || null,
          body.gps_lat != null ? toNum(body.gps_lat) : null,
          body.gps_lng != null ? toNum(body.gps_lng) : null,
          geo.valid ? 1 : 0,
          geo.distance_m,
          cleanValue(body.biometric_status) || (method === "fingerprint" || method === "face" ? "verified" : null),
          cleanValue(body.photo_url) || null,
          cleanValue(body.remarks) || null,
          req.user?.id || null
        ]
      );

      const dailyId = await aggregateDailyRecord(query, institutionId, staffId, staffName, staffCategory, date);
      await swfAudit(query, institutionId, req.user, "SWF_CLOCK", "clock", result.insertId, staffId, `${normalizedType} — ${staffName}`, { method, geofence: geo });
      if (auditLog) await auditLog(req.user, "SWF_CLOCK", "imis_swf_clock_events", result.insertId, { event_type: normalizedType, staff_name: staffName });

      res.status(201).json({
        message: `${normalizedType === "clock_in" ? "Clock-in" : "Clock-out"} recorded.`,
        id: result.insertId,
        daily_record_id: dailyId,
        geofence: geo,
        time,
        clock_time: formatClockDisplayWithMs(now),
        event_date: date,
        event_type: normalizedType
      });
    })
  );

  app.get(
    "/api/staff-workforce/clock-schedules",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.json({
          rev: REV,
          demo: true,
          rows: [
            { id: 1, category: "Teacher", effective_date: todayStr(), time_in: "07:30", time_in_grace_minutes: 15, time_out: "16:00", time_out_grace_minutes: 5 },
            { id: 2, category: "Support Staff", effective_date: todayStr(), time_in: "07:00", time_in_grace_minutes: 10, time_out: "15:30", time_out_grace_minutes: 5 }
          ]
        });
      }
      const category = cleanValue(req.query.category);
      let sql = `SELECT * FROM imis_swf_clock_schedules WHERE institution_id = ? AND deleted_at IS NULL`;
      const params = [institutionId];
      if (category) {
        sql += ` AND category = ?`;
        params.push(category);
      }
      sql += ` ORDER BY effective_date DESC, id DESC LIMIT 200`;
      const rows = await query(sql, params);
      res.json({ rev: REV, rows });
    })
  );

  app.post(
    "/api/staff-workforce/clock-schedules",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const body = req.body || {};
      const category = cleanValue(body.category);
      if (!STAFF_CATEGORIES.includes(category)) return res.status(400).json({ error: "Invalid category." });
      const effectiveDate = cleanValue(body.effective_date) || todayStr();
      const timeIn = cleanValue(body.time_in) || "08:00";
      const timeOut = cleanValue(body.time_out) || "17:00";
      const result = await query(
        `INSERT INTO imis_swf_clock_schedules (institution_id, category, effective_date, time_in, time_in_grace_minutes, time_out, time_out_grace_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          institutionId,
          category,
          effectiveDate,
          timeIn.slice(0, 5),
          toNum(body.time_in_grace_minutes) || 15,
          timeOut.slice(0, 5),
          toNum(body.time_out_grace_minutes) || 5
        ]
      );
      await swfAudit(query, institutionId, req.user, "SWF_CLOCK_SCHEDULE_CREATE", "clock_schedule", result.insertId, category, `Schedule ${category} ${effectiveDate}`, body);
      res.status(201).json({ message: "Clock schedule saved.", id: result.insertId });
    })
  );

  app.patch(
    "/api/staff-workforce/clock-schedules/:id(\\d+)",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const id = Number(req.params.id || 0);
      const body = req.body || {};
      const [existing] = await query(
        `SELECT id FROM imis_swf_clock_schedules WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
        [id, institutionId]
      );
      if (!existing) return res.status(404).json({ error: "Schedule not found." });
      await query(
        `UPDATE imis_swf_clock_schedules SET effective_date = ?, time_in = ?, time_in_grace_minutes = ?, time_out = ?, time_out_grace_minutes = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
        [
          cleanValue(body.effective_date) || todayStr(),
          cleanValue(body.time_in).slice(0, 5) || "08:00",
          toNum(body.time_in_grace_minutes) || 15,
          cleanValue(body.time_out).slice(0, 5) || "17:00",
          toNum(body.time_out_grace_minutes) || 5,
          id,
          institutionId
        ]
      );
      res.json({ message: "Clock schedule updated." });
    })
  );

  app.get(
    "/api/staff-workforce/biometric",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedSwfDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        const all = [...DEMO_TEACHERS, ...DEMO_SUPPORT];
        return res.json({
          rev: REV,
          enrolled: all.filter((s) => s.method === "fingerprint" || s.method === "face").length,
          total: all.length,
          enrollment_rate: 75,
          rows: all.map((s) => ({
            staff_name: s.name,
            staff_id: s.staff_id,
            fingerprint_enrolled: s.method === "fingerprint" ? 1 : 0,
            face_enrolled: s.method === "face" ? 1 : 0,
            status: "Active"
          })),
          demo: true
        });
      }

      const rows = await query(
        `SELECT * FROM imis_swf_biometric_enrollment WHERE institution_id = ? AND deleted_at IS NULL ORDER BY staff_name`,
        [institutionId]
      );
      const enrolled = rows.filter((r) => r.fingerprint_enrolled || r.face_enrolled).length;
      res.json({
        rev: REV,
        enrolled,
        total: rows.length,
        enrollment_rate: rows.length ? Math.round((enrolled / rows.length) * 100) : 0,
        rows
      });
    })
  );

  app.get(
    "/api/staff-workforce/devices",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) {
        await syncDevicesFromEcosystem(query, institutionId);
        await seedSwfDemo(query, institutionId, req.user?.id);
      }

      if (!institutionId) {
        return res.json({
          rev: REV,
          online: 4,
          offline: 0,
          total: 4,
          devices: [
            { device_code: "BIO-MAIN-01", device_name: "Main Gate Biometric", location: "Main Gate", device_type: "Biometric", status: "Online", battery_pct: 92, last_sync_at: new Date().toISOString() },
            { device_code: "BIO-STAFF-02", device_name: "Staff Room Terminal", location: "Staff Room", device_type: "Biometric", status: "Online", battery_pct: 88, last_sync_at: new Date().toISOString() }
          ],
          demo: true
        });
      }

      const devices = await query(`SELECT * FROM imis_swf_devices WHERE institution_id = ? AND deleted_at IS NULL ORDER BY device_code`, [institutionId]);
      const online = devices.filter((d) => String(d.status).toLowerCase() === "online").length;
      res.json({ rev: REV, online, offline: devices.length - online, total: devices.length, devices });
    })
  );

  app.post(
    "/api/staff-workforce/devices/sync",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      await syncDevicesFromEcosystem(query, institutionId);
      const body = req.body || {};
      if (cleanValue(body.device_code)) {
        await query(
          `UPDATE imis_swf_devices SET last_sync_at = NOW(), status = 'Online', battery_pct = COALESCE(?, battery_pct) WHERE institution_id = ? AND device_code = ?`,
          [body.battery_pct != null ? toNum(body.battery_pct) : null, institutionId, cleanValue(body.device_code)]
        );
      }
      await swfAudit(query, institutionId, req.user, "SWF_DEVICE_SYNC", "device", null, body.device_code, "Device sync completed", body);
      const devices = await query(`SELECT * FROM imis_swf_devices WHERE institution_id = ? AND deleted_at IS NULL`, [institutionId]);
      res.json({ message: "Devices synchronized.", count: devices.length, devices });
    })
  );

  app.get(
    "/api/staff-workforce/command-centre",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const today = todayStr();
      if (institutionId) await seedSwfDemo(query, institutionId, req.user?.id);

      let feed = [];
      if (institutionId) {
        feed = await query(
          `SELECT staff_name, staff_category, event_type, event_time, method, geofence_valid, event_at
           FROM imis_swf_clock_events WHERE institution_id = ? AND event_date = ? ORDER BY event_at DESC LIMIT 50`,
          [institutionId, today]
        );
      } else {
        feed = [
          { staff_name: "Edwin Kamau", staff_category: "Teacher", event_type: "clock_in", event_time: "07:52", method: "fingerprint", geofence_valid: 1 },
          { staff_name: "George Mutua", staff_category: "Support Staff", event_type: "clock_in", event_time: "06:58", method: "RFID", geofence_valid: 1 },
          { staff_name: "Jane Wanjiru", staff_category: "Teacher", event_type: "clock_in", event_time: "08:22", method: "mobile", geofence_valid: 1 }
        ];
      }
      res.json({ rev: REV, feed, demo: !institutionId });
    })
  );

  app.get(
    "/api/staff-workforce/corrections",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const status = cleanValue(req.query.status);
      if (institutionId) await seedSwfDemo(query, institutionId, req.user?.id);

      if (!institutionId) {
        return res.json({
          rev: REV,
          rows: [
            { id: 1, correction_ref: "COR-DEMO-01", staff_name: "Jane Wanjiru", attendance_date: todayStr(), field_changed: "clock_in_time", original_value: "08:22", corrected_value: "08:00", status: "Pending", reason: "Traffic delay" }
          ],
          demo: true
        });
      }

      let sql = `SELECT * FROM imis_swf_corrections WHERE institution_id = ? AND deleted_at IS NULL`;
      const params = [institutionId];
      if (status) {
        sql += ` AND status = ?`;
        params.push(status);
      }
      sql += ` ORDER BY created_at DESC LIMIT 200`;
      const rows = await query(sql, params);
      res.json({ rev: REV, rows });
    })
  );

  app.post(
    "/api/staff-workforce/corrections",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const body = req.body || {};
      const ref = cleanValue(body.correction_ref) || `COR-${Date.now()}`;
      const result = await query(
        `INSERT INTO imis_swf_corrections (institution_id, correction_ref, staff_id, staff_name, staff_category, attendance_date, field_changed, original_value, corrected_value, reason, requested_by, status, daily_record_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`,
        [
          institutionId,
          ref,
          cleanValue(body.staff_id),
          cleanValue(body.staff_name),
          cleanValue(body.staff_category),
          cleanValue(body.attendance_date) || todayStr(),
          cleanValue(body.field_changed),
          cleanValue(body.original_value),
          cleanValue(body.corrected_value),
          cleanValue(body.reason),
          req.user?.name || req.user?.username || cleanValue(body.requested_by),
          body.daily_record_id || null
        ]
      );
      await swfAudit(query, institutionId, req.user, "SWF_CORRECTION_REQUEST", "correction", result.insertId, ref, "Correction requested", body);
      res.status(201).json({ message: "Correction submitted for approval.", id: result.insertId, ref });
    })
  );

  app.patch(
    "/api/staff-workforce/corrections/:id",
    ...editGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required." });
      const id = toNum(req.params.id);
      const status = cleanValue(req.body?.status);
      if (!["Approved", "Rejected"].includes(status)) return res.status(400).json({ error: "status must be Approved or Rejected." });

      const rows = await query(`SELECT * FROM imis_swf_corrections WHERE id = ? AND institution_id = ? AND deleted_at IS NULL`, [id, institutionId]);
      const row = rows[0];
      if (!row) return res.status(404).json({ error: "Correction not found." });

      await query(
        `UPDATE imis_swf_corrections SET status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?`,
        [status, req.user?.name || req.user?.username, id]
      );

      if (status === "Approved" && row.daily_record_id && row.field_changed && row.corrected_value) {
        const field = row.field_changed === "clock_out_time" ? "clock_out_time" : "clock_in_time";
        if (row.field_changed !== "late_clock_in_allow") {
          await query(`UPDATE imis_swf_attendance_daily SET ${field} = ?, updated_at = NOW() WHERE id = ? AND institution_id = ?`, [
            row.corrected_value,
            row.daily_record_id,
            institutionId
          ]);
        }
      }

      await swfAudit(query, institutionId, req.user, "SWF_CORRECTION_DECIDE", "correction", id, row.correction_ref, `Correction ${status}`, req.body);
      res.json({ message: `Correction ${status.toLowerCase()}.`, id, status });
    })
  );

  app.get(
    "/api/staff-workforce/analytics",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (institutionId) await seedSwfDemo(query, institutionId, req.user?.id);

      const today = todayStr();
      if (!institutionId) {
        return res.json({
          rev: REV,
          by_category: [
            { label: "Teachers Present", value: 3 },
            { label: "Support Present", value: 3 },
            { label: "On Leave", value: 1 },
            { label: "Absent", value: 1 }
          ],
          late_leaders: [{ staff_name: "Jane Wanjiru", late_days: 4 }, { staff_name: "Ruth Chebet", late_days: 3 }],
          overtime_hours: 12.5,
          demo: true
        });
      }

      const catRows = await query(
        `SELECT staff_category, status, COUNT(*) total FROM imis_swf_attendance_daily
         WHERE institution_id = ? AND attendance_date = ? AND deleted_at IS NULL GROUP BY staff_category, status`,
        [institutionId, today]
      );
      const byCategory = catRows.map((r) => ({ label: `${r.staff_category} — ${r.status}`, value: toNum(r.total) }));
      const lateLeaders = await query(
        `SELECT staff_name, SUM(late_minutes > 0) late_days, SUM(late_minutes) total_late
         FROM imis_swf_attendance_daily WHERE institution_id = ? AND deleted_at IS NULL
         GROUP BY staff_name ORDER BY late_days DESC LIMIT 5`,
        [institutionId]
      );
      const otRows = await query(
        `SELECT SUM(minutes) total FROM imis_swf_overtime WHERE institution_id = ? AND deleted_at IS NULL`,
        [institutionId]
      );
      res.json({
        rev: REV,
        by_category: byCategory,
        late_leaders: lateLeaders,
        overtime_hours: Math.round((toNum(otRows[0]?.total) / 60) * 10) / 10
      });
    })
  );

  app.get(
    "/api/staff-workforce/audit",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      if (!institutionId) {
        return res.json({
          rev: REV,
          rows: [{ action_code: "SWF_CLOCK", summary: "clock_in — Edwin Kamau", user_name: "System", created_at: new Date().toISOString() }],
          demo: true
        });
      }
      const rows = await query(
        `SELECT * FROM imis_swf_audit_trail WHERE institution_id = ? ORDER BY created_at DESC LIMIT 200`,
        [institutionId]
      );
      res.json({ rev: REV, rows });
    })
  );

  app.get(
    "/api/staff-workforce/ai-risk",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const all = [...DEMO_TEACHERS, ...DEMO_SUPPORT];
      const scores = all.map((s, i) => ({
        staff_id: s.staff_id,
        staff_name: s.name,
        staff_category: DEMO_TEACHERS.includes(s) ? "Teacher" : "Support Staff",
        risk_score: s.status === "Absent" ? 72 : s.status === "Late" ? 45 : s.status === "On Leave" ? 10 : 15 + i * 3,
        trend: s.status === "Late" ? "rising" : s.status === "Absent" ? "high" : "stable",
        factors: s.status === "Late" ? ["Repeated lateness", "Mobile clock-in"] : s.status === "Absent" ? ["Unexcused absence"] : ["Good attendance pattern"]
      }));

      if (institutionId) {
        const lateRows = await query(
          `SELECT staff_id, staff_name, staff_category, SUM(late_minutes) late_mins, SUM(status = 'Absent') absences
           FROM imis_swf_attendance_daily WHERE institution_id = ? AND deleted_at IS NULL GROUP BY staff_id, staff_name, staff_category`,
          [institutionId]
        );
        if (lateRows.length) {
          return res.json({
            rev: REV,
            riskScores: lateRows.map((r) => {
              const score = Math.min(99, toNum(r.late_mins) * 0.5 + toNum(r.absences) * 25 + 10);
              return {
                staff_id: r.staff_id,
                staff_name: r.staff_name,
                staff_category: r.staff_category,
                risk_score: Math.round(score),
                trend: score > 60 ? "rising" : score > 35 ? "moderate" : "stable",
                factors: toNum(r.absences) > 0 ? ["Absence pattern"] : toNum(r.late_mins) > 30 ? ["Lateness trend"] : ["Within normal range"]
              };
            })
          });
        }
      }

      res.json({ rev: REV, riskScores: scores, demo: !institutionId });
    })
  );

  app.get(
    "/api/staff-workforce/reports/:format",
    ...viewGuard,
    asyncHandler(async (req, res) => {
      await ensureSwfTables(query);
      const institutionId = await resolveInstitution(deps, req);
      const format = cleanValue(req.params.format).toLowerCase();
      const date = cleanValue(req.query.date) || todayStr();
      const category = cleanValue(req.query.category);

      let rows = [];
      if (institutionId) {
        await seedSwfDemo(query, institutionId, req.user?.id);
        let sql = `SELECT staff_name, staff_category, clock_in_time, clock_out_time, status, late_minutes, hours_worked, method_primary FROM imis_swf_attendance_daily WHERE institution_id = ? AND attendance_date = ? AND deleted_at IS NULL`;
        const params = [institutionId, date];
        if (category) {
          sql += ` AND staff_category = ?`;
          params.push(category);
        }
        rows = await query(sql, params);
      } else {
        const demo = category === "Support Staff" ? DEMO_SUPPORT : category === "Teacher" ? DEMO_TEACHERS : [...DEMO_TEACHERS, ...DEMO_SUPPORT];
        rows = demo.map((s) => ({
          staff_name: s.name,
          staff_category: DEMO_TEACHERS.includes(s) ? "Teacher" : "Support Staff",
          clock_in_time: s.clock_in,
          clock_out_time: s.clock_out,
          status: s.status,
          late_minutes: s.late,
          hours_worked: calcDailyMetrics(s.clock_in, s.clock_out).hours_worked,
          method_primary: s.method
        }));
      }

      const title = `Staff Attendance Report — ${date}`;
      if (format === "csv") {
        const header = "Staff Name,Category,Clock In,Clock Out,Status,Late (min),Hours,Method\n";
        const body = rows
          .map(
            (r) =>
              `"${r.staff_name}","${r.staff_category}","${r.clock_in_time || ""}","${r.clock_out_time || ""}","${r.status}",${r.late_minutes || 0},${r.hours_worked || 0},"${r.method_primary || ""}"`
          )
          .join("\n");
        res.setHeader("Content-Type", "text/csv");
        res.setHeader("Content-Disposition", `attachment; filename="staff-attendance-${date}.csv"`);
        return res.send(header + body);
      }

      if (format === "pdf") {
        const lines = rows.map((r) => `${r.staff_name} | ${r.staff_category} | ${r.status} | In: ${r.clock_in_time || "—"} Out: ${r.clock_out_time || "—"}`);
        const pdfContent = `%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R/Contents 4 0 R>>endobj\n4 0 obj<</Length ${title.length + lines.join("").length + 50}>>stream\nBT /F1 12 Tf 50 750 Td (${title.replace(/[()\\]/g, "")}) Tj ${lines.map((l, i) => `0 -14 Td (${l.replace(/[()\\]/g, "").slice(0, 80)}) Tj`).join(" ")} ET\nendstream\nendobj\nxref\n0 5\ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n0\n%%EOF`;
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="staff-attendance-${date}.pdf"`);
        return res.send(pdfContent);
      }

      res.json({ rev: REV, title, date, format: format || "json", rows, print_ready: true });
    })
  );
}

module.exports = {
  mountStaffWorkforceManagement,
  ensureSwfTables,
  seedSwfDemo,
  REV,
  CLOCK_METHODS,
  DEMO_TEACHERS,
  DEMO_SUPPORT
};
