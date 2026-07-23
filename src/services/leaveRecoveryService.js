"use strict";

const { query } = require("../config/db");

let smsServiceRef = null;
function getSmsService() {
  if (!smsServiceRef) {
    try {
      smsServiceRef = require("./smsService");
    } catch (_) {
      smsServiceRef = null;
    }
  }
  return smsServiceRef;
}

const LEAVE_TYPES = [
  "Annual Leave",
  "Sick Leave",
  "Maternity Leave",
  "Paternity Leave",
  "Compassionate Leave",
  "Bereavement Leave",
  "Study Leave",
  "Official Duty Leave",
  "Emergency Leave",
  "Unpaid Leave",
  "Special Leave",
  "Medical Leave",
  "Examination Leave",
  "Half-Day Leave",
  "Time-Off Request",
  "Permission to Leave Station",
  "Early Departure Request",
  "Late Reporting Request",
  "Casual Leave",
  "Public Holiday Leave",
  "Religious Leave",
  "Sports Leave",
  "Conference Leave",
  "Training Leave",
  "Research Leave",
  "Sabbatical Leave",
  "Adoption Leave",
  "Parental Leave",
  "Work From Home",
  "Compensatory Off",
  "Marriage Leave",
  "Jury Duty Leave",
  "Military Leave",
  "Disability Leave",
  "Quarantine Leave",
  "Other Leave"
];

const STAFF_CATEGORIES = [
  "teaching",
  "support",
  "lab",
  "library",
  "ICT",
  "drivers",
  "security",
  "board",
  "contract"
];

const STATUS_WORKFLOW = [
  "Draft",
  "Submitted",
  "Pending Review",
  "HOD Review",
  "Deputy Review",
  "Principal Review",
  "HR Review",
  "Approved",
  "Rejected",
  "Returned",
  "Cancelled",
  "On Leave",
  "Completed",
  "Archived"
];

const APPROVAL_STAGES = [
  { stage: "Deputy Review", role: "DEPUTY_HEAD_OF_INSTITUTION", order: 1 },
  { stage: "Principal Review", role: "HEAD_OF_INSTITUTION", order: 2 }
];

const LEAVE_APPROVER_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "PRINCIPAL",
  "DEPUTY_PRINCIPAL"
]);

const EXECUTIVE_APPLICANT_ROLES = new Set([
  "HEAD_OF_INSTITUTION",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "PRINCIPAL",
  "DEPUTY_PRINCIPAL"
]);

function normalizeLeaveRole(role = "") {
  return String(role || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
}

function inferStaffProfileType(user = {}, body = {}) {
  const cat = String(body.staff_category || user?.role || "").toLowerCase();
  if (cat.includes("support") || cat.includes("non-teaching") || cat.includes("non_teaching")) {
    return "Non-Teaching Staff";
  }
  return "Teacher";
}

function normalizeWeekday(day = "") {
  const raw = String(day || "").trim().toLowerCase();
  if (raw.startsWith("mon")) return "Monday";
  if (raw.startsWith("tue")) return "Tuesday";
  if (raw.startsWith("wed")) return "Wednesday";
  if (raw.startsWith("thu")) return "Thursday";
  if (raw.startsWith("fri")) return "Friday";
  if (raw.startsWith("sat")) return "Saturday";
  if (raw.startsWith("sun")) return "Sunday";
  return String(day || "").trim();
}

const DEMO_STAFF = [
  { name: "Edwin Kamau", staff_number: "ST-ED-001", category: "teaching", department: "Sciences", phone: "+254712000001" },
  { name: "Jane Wanjiru", staff_number: "ST-JN-002", category: "teaching", department: "Languages", phone: "+254712000002" },
  { name: "Peter Ochieng", staff_number: "ST-PT-003", category: "teaching", department: "Mathematics", phone: "+254712000003" },
  { name: "Mary Akinyi", staff_number: "ST-MY-004", category: "support", department: "Administration", phone: "+254712000004" },
  { name: "George Mutua", staff_number: "ST-GR-005", category: "lab", department: "Laboratory", phone: "+254712000005" },
  { name: "Ruth Chebet", staff_number: "ST-RT-006", category: "library", department: "Library", phone: "+254712000006" },
  { name: "Kevin Mwangi", staff_number: "ST-KV-007", category: "ICT", department: "ICT", phone: "+254712000007" },
  { name: "Florence Njeri", staff_number: "ST-FL-008", category: "security", department: "Security", phone: "+254712000008" },
  { name: "Brian Otieno", staff_number: "ST-BR-009", category: "drivers", department: "Transport", phone: "+254712000009" }
];

async function columnExists(table, column) {
  try {
    const rows = await query(
      `SELECT COUNT(*) AS total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column]
    );
    return Number(rows[0]?.total || 0) > 0;
  } catch (_) {
    return false;
  }
}

async function ensureColumn(table, column, ddl) {
  try {
    if (await columnExists(table, column)) return;
    await query(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[leaveRecovery] ensureColumn ${table}.${column}:`, err.message);
  }
}

async function syncLegacyLeaveColumns() {
  try {
    if ((await columnExists("hr_leave_requests", "staff_name")) && (await columnExists("hr_leave_requests", "applicant_name"))) {
      await query(
        `UPDATE hr_leave_requests SET applicant_name = staff_name
         WHERE (applicant_name IS NULL OR TRIM(applicant_name) = '') AND staff_name IS NOT NULL`
      );
    }
    if ((await columnExists("hr_leave_requests", "applied_by_user_id")) && (await columnExists("hr_leave_requests", "applicant_user_id"))) {
      await query(
        `UPDATE hr_leave_requests SET applicant_user_id = applied_by_user_id
         WHERE applicant_user_id IS NULL AND applied_by_user_id IS NOT NULL`
      );
    }
    if ((await columnExists("hr_leave_requests", "created_by_user_id")) && (await columnExists("hr_leave_requests", "created_by"))) {
      await query(
        `UPDATE hr_leave_requests SET created_by = CAST(created_by_user_id AS UNSIGNED)
         WHERE created_by IS NULL AND created_by_user_id IS NOT NULL AND created_by_user_id <> ''`
      );
    }
    if (await columnExists("hr_leave_requests", "request_number")) {
      await query(
        `UPDATE hr_leave_requests SET request_number = CONCAT('LV-', id)
         WHERE request_number IS NULL OR TRIM(request_number) = ''`
      );
    }
    if (await columnExists("hr_leave_requests", "days_requested")) {
      await query(
        `UPDATE hr_leave_requests
         SET days_requested = GREATEST(1, DATEDIFF(end_date, start_date) + 1)
         WHERE (days_requested IS NULL OR days_requested = 0)
           AND start_date IS NOT NULL AND end_date IS NOT NULL`
      );
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[leaveRecovery] syncLegacyLeaveColumns:", err.message);
  }
}

async function ensureLeaveRecoveryTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_requests (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      request_number VARCHAR(40) NOT NULL,
      applicant_user_id BIGINT UNSIGNED NULL,
      staff_number VARCHAR(60) NULL,
      tsc_number VARCHAR(60) NULL,
      applicant_name VARCHAR(180) NOT NULL,
      department VARCHAR(120) NULL,
      teaching_category VARCHAR(120) NULL,
      staff_category VARCHAR(60) NULL,
      position_title VARCHAR(120) NULL,
      employment_type VARCHAR(60) NULL,
      leave_type VARCHAR(80) NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      days_requested DECIMAL(6,2) NOT NULL DEFAULT 0,
      half_day_session VARCHAR(20) NULL,
      return_date DATE NULL,
      reason TEXT NULL,
      destination VARCHAR(255) NULL,
      travel_details TEXT NULL,
      medical_certificate_ref VARCHAR(120) NULL,
      emergency_contact VARCHAR(180) NULL,
      contact_phone VARCHAR(40) NULL,
      contact_email VARCHAR(180) NULL,
      relief_teacher_required TINYINT(1) NOT NULL DEFAULT 0,
      lesson_recovery_required TINYINT(1) NOT NULL DEFAULT 0,
      substitute_required TINYINT(1) NOT NULL DEFAULT 0,
      grade_name VARCHAR(80) NULL,
      stream_name VARCHAR(80) NULL,
      learning_area VARCHAR(120) NULL,
      lessons_lost INT NULL,
      handover_notes TEXT NULL,
      duties_delegated_to VARCHAR(255) NULL,
      payroll_impact VARCHAR(80) NULL,
      payroll_deduction_days DECIMAL(6,2) NULL,
      opening_balance DECIMAL(8,2) NULL,
      remaining_balance DECIMAL(8,2) NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'Draft',
      approval_stage VARCHAR(80) NULL,
      current_approver_role VARCHAR(80) NULL,
      submitted_at DATETIME NULL,
      approved_at DATETIME NULL,
      archived_at DATETIME NULL,
      rejection_reason TEXT NULL,
      supporting_docs_json JSON NULL,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      deleted_at DATETIME NULL,
      deleted_by BIGINT UNSIGNED NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_leave_request_no (institution_id, request_number),
      KEY idx_leave_status (institution_id, status, start_date),
      KEY idx_leave_deleted (institution_id, deleted_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const leaveCols = [
    ["staff_profile_type", "staff_profile_type VARCHAR(50) NOT NULL DEFAULT 'Teacher'"],
    ["staff_profile_id", "staff_profile_id BIGINT UNSIGNED NULL"],
    ["id_number", "id_number VARCHAR(60) NULL"],
    ["request_number", "request_number VARCHAR(40) NULL"],
    ["applicant_user_id", "applicant_user_id BIGINT UNSIGNED NULL"],
    ["staff_number", "staff_number VARCHAR(60) NULL"],
    ["tsc_number", "tsc_number VARCHAR(60) NULL"],
    ["applicant_name", "applicant_name VARCHAR(180) NULL"],
    ["department", "department VARCHAR(120) NULL"],
    ["teaching_category", "teaching_category VARCHAR(120) NULL"],
    ["staff_category", "staff_category VARCHAR(60) NULL"],
    ["position_title", "position_title VARCHAR(120) NULL"],
    ["employment_type", "employment_type VARCHAR(60) NULL"],
    ["days_requested", "days_requested DECIMAL(6,2) NOT NULL DEFAULT 0"],
    ["half_day_session", "half_day_session VARCHAR(20) NULL"],
    ["return_date", "return_date DATE NULL"],
    ["destination", "destination VARCHAR(255) NULL"],
    ["travel_details", "travel_details TEXT NULL"],
    ["medical_certificate_ref", "medical_certificate_ref VARCHAR(120) NULL"],
    ["emergency_contact", "emergency_contact VARCHAR(180) NULL"],
    ["contact_phone", "contact_phone VARCHAR(40) NULL"],
    ["contact_email", "contact_email VARCHAR(180) NULL"],
    ["relief_teacher_required", "relief_teacher_required TINYINT(1) NOT NULL DEFAULT 0"],
    ["lesson_recovery_required", "lesson_recovery_required TINYINT(1) NOT NULL DEFAULT 0"],
    ["substitute_required", "substitute_required TINYINT(1) NOT NULL DEFAULT 0"],
    ["grade_name", "grade_name VARCHAR(80) NULL"],
    ["stream_name", "stream_name VARCHAR(80) NULL"],
    ["learning_area", "learning_area VARCHAR(120) NULL"],
    ["lessons_lost", "lessons_lost INT NULL"],
    ["handover_notes", "handover_notes TEXT NULL"],
    ["duties_delegated_to", "duties_delegated_to VARCHAR(255) NULL"],
    ["payroll_impact", "payroll_impact VARCHAR(80) NULL"],
    ["payroll_deduction_days", "payroll_deduction_days DECIMAL(6,2) NULL"],
    ["opening_balance", "opening_balance DECIMAL(8,2) NULL"],
    ["remaining_balance", "remaining_balance DECIMAL(8,2) NULL"],
    ["current_approver_role", "current_approver_role VARCHAR(80) NULL"],
    ["submitted_at", "submitted_at DATETIME NULL"],
    ["approved_at", "approved_at DATETIME NULL"],
    ["archived_at", "archived_at DATETIME NULL"],
    ["rejection_reason", "rejection_reason TEXT NULL"],
    ["supporting_docs_json", "supporting_docs_json JSON NULL"],
    ["created_by", "created_by BIGINT UNSIGNED NULL"],
    ["updated_by", "updated_by BIGINT UNSIGNED NULL"],
    ["deleted_at", "deleted_at DATETIME NULL"],
    ["deleted_by", "deleted_by BIGINT UNSIGNED NULL"]
  ];
  for (const [col, ddl] of leaveCols) await ensureColumn("hr_leave_requests", col, ddl);
  await query(
    `UPDATE hr_leave_requests SET staff_profile_type = COALESCE(NULLIF(staff_profile_type, ''), 'Teacher')
     WHERE staff_profile_type IS NULL OR staff_profile_type = ''`
  ).catch(() => {});
  await query(
    `ALTER TABLE hr_leave_requests MODIFY COLUMN staff_profile_type VARCHAR(50) NOT NULL DEFAULT 'Teacher'`
  ).catch(() => {});

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_balances (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      staff_number VARCHAR(60) NOT NULL,
      staff_name VARCHAR(180) NOT NULL,
      staff_category VARCHAR(60) NULL,
      leave_type VARCHAR(80) NOT NULL DEFAULT 'Annual Leave',
      allocated_days DECIMAL(8,2) NOT NULL DEFAULT 0,
      used_days DECIMAL(8,2) NOT NULL DEFAULT 0,
      pending_days DECIMAL(8,2) NOT NULL DEFAULT 0,
      remaining_days DECIMAL(8,2) NOT NULL DEFAULT 0,
      carry_forward_days DECIMAL(8,2) NOT NULL DEFAULT 0,
      fiscal_year VARCHAR(20) NULL,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      deleted_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_leave_balance (institution_id, staff_number, leave_type, fiscal_year),
      KEY idx_balance_staff (institution_id, staff_number)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_approvals (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NOT NULL,
      stage VARCHAR(80) NOT NULL,
      approver_role VARCHAR(80) NULL,
      approver_user_id BIGINT UNSIGNED NULL,
      approver_name VARCHAR(180) NULL,
      decision VARCHAR(40) NULL,
      comments TEXT NULL,
      decided_at DATETIME NULL,
      sequence_order INT NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_approval_leave (leave_request_id, sequence_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_handover (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NOT NULL,
      handover_to_name VARCHAR(180) NOT NULL,
      handover_to_staff_number VARCHAR(60) NULL,
      duties_summary TEXT NULL,
      lesson_recovery_plan TEXT NULL,
      recovery_status VARCHAR(40) DEFAULT 'Pending',
      completed_at DATETIME NULL,
      created_by BIGINT UNSIGNED NULL,
      deleted_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_handover_leave (leave_request_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_substitutes (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NOT NULL,
      substitute_user_id BIGINT UNSIGNED NULL,
      substitute_name VARCHAR(180) NOT NULL,
      substitute_staff_number VARCHAR(60) NULL,
      grade_name VARCHAR(80) NULL,
      stream_name VARCHAR(80) NULL,
      learning_area VARCHAR(120) NULL,
      period_from DATE NULL,
      period_to DATE NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'Assigned',
      created_by BIGINT UNSIGNED NULL,
      deleted_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_substitute_leave (leave_request_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_audit_trail (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NULL,
      entity_type VARCHAR(60) NOT NULL DEFAULT 'leave_request',
      entity_id BIGINT UNSIGNED NULL,
      action VARCHAR(80) NOT NULL,
      actor_user_id BIGINT UNSIGNED NULL,
      actor_name VARCHAR(180) NULL,
      actor_role VARCHAR(80) NULL,
      before_json JSON NULL,
      after_json JSON NULL,
      ip_address VARCHAR(64) NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_audit_inst (institution_id, created_at),
      KEY idx_audit_leave (leave_request_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_policies (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      policy_key VARCHAR(80) NOT NULL,
      policy_label VARCHAR(180) NOT NULL,
      policy_value TEXT NULL,
      leave_type VARCHAR(80) NULL,
      staff_category VARCHAR(60) NULL,
      max_days DECIMAL(8,2) NULL,
      requires_medical TINYINT(1) DEFAULT 0,
      requires_hod TINYINT(1) DEFAULT 1,
      active TINYINT(1) DEFAULT 1,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      deleted_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_policy_key (institution_id, policy_key),
      KEY idx_policy_type (institution_id, leave_type)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_documents (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NOT NULL,
      doc_type VARCHAR(60) NOT NULL,
      file_name VARCHAR(255) NULL,
      file_path VARCHAR(512) NULL,
      mime_type VARCHAR(120) NULL,
      uploaded_by BIGINT UNSIGNED NULL,
      deleted_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_doc_leave (leave_request_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS hr_leave_notifications (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NULL,
      recipient_phone VARCHAR(40) NOT NULL,
      message_text TEXT NOT NULL,
      channel VARCHAR(40) DEFAULT 'sms',
      status VARCHAR(40) DEFAULT 'queued',
      provider_response JSON NULL,
      sent_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_notif_status (status, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS lesson_recovery_records (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      recovery_number VARCHAR(40) NOT NULL,
      leave_request_id BIGINT UNSIGNED NULL,
      teacher_user_id BIGINT UNSIGNED NULL,
      teacher_name VARCHAR(180) NOT NULL,
      grade_name VARCHAR(80) NULL,
      stream_name VARCHAR(80) NULL,
      learning_area VARCHAR(120) NULL,
      date_missed DATE NOT NULL,
      lesson_time VARCHAR(40) NULL,
      reason_missed VARCHAR(180) NULL,
      lessons_lost INT NOT NULL DEFAULT 1,
      recovery_date DATE NULL,
      recovery_time VARCHAR(40) NULL,
      recovery_method VARCHAR(80) NULL,
      venue VARCHAR(120) NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'Draft',
      learners_expected INT NULL,
      learners_present INT NULL,
      compliance_status VARCHAR(40) NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_recovery_no (institution_id, recovery_number),
      KEY idx_recovery_status (institution_id, status, date_missed)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS leave_recovery_relief_assignments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      leave_request_id BIGINT UNSIGNED NOT NULL,
      relief_teacher_user_id BIGINT UNSIGNED NULL,
      relief_teacher_name VARCHAR(180) NOT NULL,
      grade_name VARCHAR(80) NULL,
      stream_name VARCHAR(80) NULL,
      learning_area VARCHAR(120) NULL,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      status VARCHAR(40) NOT NULL DEFAULT 'Assigned',
      KEY idx_relief_leave (leave_request_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  for (const table of [
    "hr_leave_requests",
    "hr_leave_balances",
    "hr_leave_handover",
    "hr_leave_substitutes",
    "hr_leave_policies",
    "hr_leave_documents"
  ]) {
    await ensureColumn(table, "deleted_at", "deleted_at DATETIME NULL");
  }

  await syncLegacyLeaveColumns();
}

function nextCode(prefix) {
  return `${prefix}-${Date.now()}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
}

function instId(v) {
  return Number(v || 0);
}

async function writeAudit(institutionId, payload = {}) {
  await ensureLeaveRecoveryTables();
  await query(
    `INSERT INTO hr_leave_audit_trail
      (institution_id, leave_request_id, entity_type, entity_id, action, actor_user_id, actor_name, actor_role, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      instId(institutionId),
      payload.leave_request_id || null,
      payload.entity_type || "leave_request",
      payload.entity_id || payload.leave_request_id || null,
      payload.action || "update",
      payload.actor_user_id || null,
      payload.actor_name || null,
      payload.actor_role || null,
      payload.before_json ? JSON.stringify(payload.before_json) : null,
      payload.after_json ? JSON.stringify(payload.after_json) : null
    ]
  );
}

async function queueLeaveSms(institutionId, leaveRequestId, phone, message) {
  if (!phone || !message) return { queued: false };
  const sms = getSmsService();
  if (sms?.sendTransactionalSms && sms?.smsChannelReady?.()) {
    try {
      const result = await sms.sendTransactionalSms({ to: phone, text: message });
      await query(
        `INSERT INTO hr_leave_notifications (institution_id, leave_request_id, recipient_phone, message_text, status, sent_at)
         VALUES (?, ?, ?, ?, 'sent', NOW())`,
        [instId(institutionId), leaveRequestId || null, phone, message]
      );
      return { queued: false, sent: true, result };
    } catch (err) {
      await query(
        `INSERT INTO hr_leave_notifications (institution_id, leave_request_id, recipient_phone, message_text, status, provider_response)
         VALUES (?, ?, ?, ?, 'failed', ?)`,
        [instId(institutionId), leaveRequestId || null, phone, message, JSON.stringify({ error: err.message })]
      );
    }
  }
  await query(
    `INSERT INTO hr_leave_notifications (institution_id, leave_request_id, recipient_phone, message_text, status)
     VALUES (?, ?, ?, ?, 'queued')`,
    [instId(institutionId), leaveRequestId || null, phone, message]
  );
  return { queued: true };
}

async function getLeaveDashboard(institutionId) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const base = `FROM hr_leave_requests WHERE institution_id = ? AND deleted_at IS NULL`;
  const [
    draft,
    submitted,
    pending,
    approved,
    rejected,
    onLeaveToday,
    upcoming,
    overdue,
    recoveryPending,
    balancesLow
  ] = await Promise.all([
    query(`SELECT COUNT(*) c ${base} AND status = 'Draft'`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status = 'Submitted'`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status IN ('Pending Review','HOD Review','Deputy Review','Principal Review','HR Review')`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status = 'Approved'`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status = 'Rejected'`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status IN ('Approved','On Leave') AND start_date <= CURDATE() AND end_date >= CURDATE()`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status = 'Approved' AND start_date > CURDATE()`, [id]),
    query(`SELECT COUNT(*) c ${base} AND status IN ('Submitted','Pending Review','HOD Review','Deputy Review','Principal Review','HR Review') AND submitted_at < DATE_SUB(NOW(), INTERVAL 3 DAY)`, [id]),
    query(`SELECT COUNT(*) c FROM lesson_recovery_records WHERE institution_id = ? AND status IN ('Submitted','Approved','Draft')`, [id]),
    query(`SELECT COUNT(*) c FROM hr_leave_balances WHERE institution_id = ? AND deleted_at IS NULL AND remaining_days <= 2 AND leave_type = 'Annual Leave'`, [id])
  ]);
  return {
    draft_requests: Number(draft[0]?.c || 0),
    active_requests: Number(submitted[0]?.c || 0) + Number(pending[0]?.c || 0),
    pending_requests: Number(pending[0]?.c || 0),
    submitted_requests: Number(submitted[0]?.c || 0),
    approved_requests: Number(approved[0]?.c || 0),
    rejected_requests: Number(rejected[0]?.c || 0),
    staff_on_leave_today: Number(onLeaveToday[0]?.c || 0),
    upcoming_leave: Number(upcoming[0]?.c || 0),
    overdue_approvals: Number(overdue[0]?.c || 0),
    recovery_pending: Number(recoveryPending[0]?.c || 0),
    low_balance_staff: Number(balancesLow[0]?.c || 0)
  };
}

async function getRecoveryDashboard(institutionId) {
  await ensureLeaveRecoveryTables();
  const inst = instId(institutionId);
  const [lostMonth, recoveredMonth, overdue, compliance, handoverPending] = await Promise.all([
    query(
      `SELECT COALESCE(SUM(lessons_lost),0) c FROM lesson_recovery_records
       WHERE institution_id = ? AND date_missed >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      [inst]
    ),
    query(
      `SELECT COALESCE(SUM(lessons_lost),0) c FROM lesson_recovery_records
       WHERE institution_id = ? AND status = 'Completed' AND recovery_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      [inst]
    ),
    query(
      `SELECT COUNT(*) c FROM lesson_recovery_records
       WHERE institution_id = ? AND status IN ('Submitted','Approved') AND recovery_date IS NOT NULL AND recovery_date < CURDATE()`,
      [inst]
    ),
    query(
      `SELECT COUNT(*) total, SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) done
       FROM lesson_recovery_records WHERE institution_id = ?`,
      [inst]
    ),
    query(
      `SELECT COUNT(*) c FROM hr_leave_handover WHERE institution_id = ? AND deleted_at IS NULL AND recovery_status = 'Pending'`,
      [inst]
    )
  ]);
  const total = Number(compliance[0]?.total || 0);
  const done = Number(compliance[0]?.done || 0);
  return {
    lessons_lost_30d: Number(lostMonth[0]?.c || 0),
    lessons_recovered_30d: Number(recoveredMonth[0]?.c || 0),
    overdue_recoveries: Number(overdue[0]?.c || 0),
    compliance_rate: total ? Math.round((done / total) * 100) : 100,
    handover_pending: Number(handoverPending[0]?.c || 0)
  };
}

async function listApplications(institutionId, filters = {}) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  let sql = `SELECT * FROM hr_leave_requests WHERE institution_id = ? AND deleted_at IS NULL`;
  const params = [id];
  if (filters.applicant_user_id) {
    sql += ` AND applicant_user_id = ?`;
    params.push(filters.applicant_user_id);
  }
  if (filters.status) {
    sql += ` AND status = ?`;
    params.push(filters.status);
  }
  if (filters.pending_approval) {
    sql += ` AND status IN ('Submitted','Pending Review','HOD Review','Deputy Review','Principal Review','HR Review')`;
  }
  sql += ` ORDER BY id DESC LIMIT 500`;
  return query(sql, params);
}

async function getApplication(id, institutionId) {
  const rows = await query(
    `SELECT * FROM hr_leave_requests WHERE id = ? AND institution_id = ? AND deleted_at IS NULL LIMIT 1`,
    [id, instId(institutionId)]
  );
  return rows[0] || null;
}

function buildInsertFields(body, user) {
  const tscNumber = cleanValue(body.tsc_number || user?.tsc_number || "");
  const idNumber = cleanValue(body.id_number || user?.id_number || user?.national_id || "");
  return {
    staff_profile_type: body.staff_profile_type || inferStaffProfileType(user, body),
    staff_profile_id: Number(body.staff_profile_id || user?.teacher_profile_id || user?.staff_profile_id || 0) || null,
    staff_number: body.staff_number || null,
    tsc_number: tscNumber || idNumber || null,
    id_number: idNumber || null,
    applicant_name: body.applicant_name || user?.full_name || "Applicant",
    department: body.department || null,
    teaching_category: body.teaching_category || null,
    staff_category: body.staff_category || null,
    position_title: body.position_title || null,
    employment_type: body.employment_type || null,
    leave_type: body.leave_type || "Annual Leave",
    start_date: body.start_date,
    end_date: body.end_date,
    days_requested: Number(body.days_requested || 1),
    half_day_session: body.half_day_session || null,
    return_date: body.return_date || null,
    reason: body.reason || null,
    destination: body.destination || null,
    travel_details: body.travel_details || null,
    medical_certificate_ref: body.medical_certificate_ref || null,
    emergency_contact: body.emergency_contact || null,
    contact_phone: body.contact_phone || null,
    contact_email: body.contact_email || null,
    relief_teacher_required: body.relief_teacher_required ? 1 : 0,
    lesson_recovery_required: body.lesson_recovery_required ? 1 : 0,
    substitute_required: body.substitute_required ? 1 : 0,
    grade_name: body.grade_name || null,
    stream_name: body.stream_name || null,
    learning_area: body.learning_area || null,
    lessons_lost: body.lessons_lost != null ? Number(body.lessons_lost) : null,
    handover_notes: body.handover_notes || null,
    duties_delegated_to: body.duties_delegated_to || null,
    payroll_impact: body.payroll_impact || null,
    payroll_deduction_days: body.payroll_deduction_days != null ? Number(body.payroll_deduction_days) : null,
    opening_balance: body.opening_balance != null ? Number(body.opening_balance) : null,
    remaining_balance: body.remaining_balance != null ? Number(body.remaining_balance) : null
  };
}

async function projectLessonsDuringLeave(institutionId, user, body = {}) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const start = body.start_date;
  const end = body.end_date;
  if (!start || !end) {
    return { lessons: [], count: 0, recovery_required: false, manual_entry: true, summary: "" };
  }
  const teacherName = String(body.applicant_name || user?.full_name || "").trim().toLowerCase();
  const teacherUserId = Number(user?.id || body.applicant_user_id || 0);
  const rows = await query(
    `SELECT * FROM staff_lesson_allocations WHERE institution_id = ? ORDER BY day_of_week, start_time`,
    [id]
  ).catch(() => []);
  const mine = rows.filter((row) => {
    const name = String(row.teacher_name || "").trim().toLowerCase();
    const key = String(row.teacher_key || "");
    if (teacherName && name === teacherName) return true;
    if (teacherUserId > 0 && (key === `uid:${teacherUserId}` || key.endsWith(`:${teacherUserId}`))) return true;
    return false;
  });
  const startD = new Date(`${start}T00:00:00`);
  const endD = new Date(`${end}T00:00:00`);
  if (Number.isNaN(startD.getTime()) || Number.isNaN(endD.getTime()) || endD < startD) {
    return { lessons: [], count: 0, recovery_required: false, manual_entry: true, summary: "" };
  }
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const missed = [];
  let coveredBySubstitute = false;
  for (let cursor = new Date(startD); cursor <= endD; cursor.setDate(cursor.getDate() + 1)) {
    const dayName = dayNames[cursor.getDay()];
    const dateStr = cursor.toISOString().slice(0, 10);
    mine
      .filter((row) => normalizeWeekday(row.day_of_week) === dayName)
      .forEach((row) => {
        const substitute = String(row.substitute_teacher || row.relief_teacher || row.cover_teacher || "").trim();
        if (substitute) coveredBySubstitute = true;
        missed.push({
          date_missed: dateStr,
          day_of_week: dayName,
          start_time: String(row.start_time || "").slice(0, 5),
          end_time: String(row.end_time || "").slice(0, 5),
          grade_name: row.grade || "",
          stream_name: row.stream || "",
          learning_area: row.learning_area || "",
          slot_label: row.slot_label || "",
          substitute_teacher: substitute || null
        });
      });
  }
  const activeLessons = missed.filter((l) => !l.substitute_teacher);
  const summary = activeLessons
    .map(
      (l) =>
        `${l.date_missed} ${l.start_time || ""}-${l.end_time || ""} · ${l.learning_area || "Lesson"} (${l.grade_name || ""} ${l.stream_name || ""})`.trim()
    )
    .join("\n");
  return {
    lessons: activeLessons,
    all_lessons: missed,
    count: activeLessons.length,
    recovery_required: activeLessons.length > 0,
    covered_by_substitute: coveredBySubstitute,
    manual_entry: !mine.length,
    summary
  };
}

async function createApplication(institutionId, body, user) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  if (!body.start_date || !body.end_date) {
    return { error: "Start date and end date are required.", status: 400 };
  }
  if (!body.leave_type) {
    return { error: "Leave type is required.", status: 400 };
  }
  const requestNumber = nextCode("LV");
  const fields = buildInsertFields(body, user);
  const projected =
    Array.isArray(body.projected_lessons) && body.projected_lessons.length
      ? { lessons: body.projected_lessons, count: body.projected_lessons.length }
      : await projectLessonsDuringLeave(id, user, body);
  const lessonsLost = Number(body.lessons_lost ?? projected.count ?? 0);
  const recoveryRequired =
    body.lesson_recovery_required != null
      ? Boolean(body.lesson_recovery_required)
      : projected.count > 0 && !projected.covered_by_substitute;
  const lessonsSummary = body.lessons_summary || projected.summary || null;
  const supportingDocs = {
    projected_lessons: projected.lessons || [],
    lessons_summary: lessonsSummary || ""
  };
  const submit = Boolean(body.submit);
  const status = submit ? "Submitted" : "Draft";
  const approvalStage = submit ? APPROVAL_STAGES[0].stage : null;
  const result = await query(
    `INSERT INTO hr_leave_requests
      (institution_id, staff_profile_type, staff_profile_id, request_number, applicant_user_id, staff_number, tsc_number, id_number, applicant_name,
       department, teaching_category, staff_category, position_title, employment_type, leave_type,
       start_date, end_date, days_requested, half_day_session, return_date, reason, destination,
       travel_details, medical_certificate_ref, emergency_contact, contact_phone, contact_email,
       relief_teacher_required, lesson_recovery_required, substitute_required, grade_name, stream_name,
       learning_area, lessons_lost, handover_notes, duties_delegated_to, payroll_impact, payroll_deduction_days,
       opening_balance, remaining_balance, status, approval_stage, current_approver_role, created_by, submitted_at, supporting_docs_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      fields.staff_profile_type,
      fields.staff_profile_id,
      requestNumber,
      user?.id || null,
      fields.staff_number,
      fields.tsc_number,
      fields.id_number,
      fields.applicant_name,
      fields.department,
      fields.teaching_category,
      fields.staff_category,
      fields.position_title,
      fields.employment_type,
      fields.leave_type,
      fields.start_date,
      fields.end_date,
      fields.days_requested,
      fields.half_day_session,
      fields.return_date,
      fields.reason,
      fields.destination,
      fields.travel_details,
      fields.medical_certificate_ref,
      fields.emergency_contact,
      fields.contact_phone,
      fields.contact_email,
      fields.relief_teacher_required,
      recoveryRequired ? 1 : 0,
      fields.substitute_required,
      fields.grade_name,
      fields.stream_name,
      fields.learning_area,
      lessonsLost || null,
      body.lessons_summary || projected.summary || null,
      fields.duties_delegated_to,
      fields.payroll_impact,
      fields.payroll_deduction_days,
      fields.opening_balance,
      fields.remaining_balance,
      status,
      approvalStage,
      submit ? APPROVAL_STAGES[0].role : null,
      user?.id || null,
      submit ? new Date() : null,
      JSON.stringify(supportingDocs)
    ]
  );
  const leaveId = result.insertId;
  if (submit) {
    await query(
      `INSERT INTO hr_leave_approvals (institution_id, leave_request_id, stage, approver_role, sequence_order)
       VALUES (?, ?, ?, ?, ?)`,
      [id, leaveId, APPROVAL_STAGES[0].stage, APPROVAL_STAGES[0].role, 1]
    );
  }
  if (fields.handover_notes || fields.duties_delegated_to) {
    await query(
      `INSERT INTO hr_leave_handover (institution_id, leave_request_id, handover_to_name, duties_summary, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [id, leaveId, fields.duties_delegated_to || "TBD", fields.handover_notes || fields.duties_delegated_to, user?.id || null]
    );
  }
  await writeAudit(id, {
    leave_request_id: leaveId,
    action: submit ? "submitted" : "created",
    actor_user_id: user?.id,
    actor_name: user?.full_name,
    actor_role: user?.role,
    after_json: { request_number: requestNumber, status }
  });
  if (submit && fields.contact_phone) {
    await queueLeaveSms(id, leaveId, fields.contact_phone, `IMIS: Leave ${requestNumber} submitted for ${fields.leave_type}.`);
  }
  return { id: leaveId, request_number: requestNumber, status, message: submit ? "Leave application submitted successfully." : "Leave draft saved successfully." };
}

async function updateApplication(leaveId, institutionId, body, user) {
  const existing = await getApplication(leaveId, institutionId);
  if (!existing) return null;
  const fields = buildInsertFields(body, user);
  const submit = Boolean(body.submit);
  const status = submit ? "Submitted" : existing.status === "Draft" ? "Draft" : existing.status;
  await query(
    `UPDATE hr_leave_requests SET
      staff_profile_type=?, staff_profile_id=?, staff_number=?, tsc_number=?, id_number=?, applicant_name=?, department=?, teaching_category=?, staff_category=?,
      position_title=?, employment_type=?, leave_type=?, start_date=?, end_date=?, days_requested=?,
      half_day_session=?, return_date=?, reason=?, destination=?, travel_details=?, medical_certificate_ref=?,
      emergency_contact=?, contact_phone=?, contact_email=?, relief_teacher_required=?, lesson_recovery_required=?,
      substitute_required=?, grade_name=?, stream_name=?, learning_area=?, lessons_lost=?, handover_notes=?,
      duties_delegated_to=?, payroll_impact=?, payroll_deduction_days=?, opening_balance=?, remaining_balance=?,
      status=?, approval_stage=?, current_approver_role=?, submitted_at=?, updated_by=?
     WHERE id=? AND institution_id=?`,
    [
      fields.staff_profile_type,
      fields.staff_profile_id,
      fields.staff_number,
      fields.tsc_number,
      fields.id_number,
      fields.applicant_name,
      fields.department,
      fields.teaching_category,
      fields.staff_category,
      fields.position_title,
      fields.employment_type,
      fields.leave_type,
      fields.start_date,
      fields.end_date,
      fields.days_requested,
      fields.half_day_session,
      fields.return_date,
      fields.reason,
      fields.destination,
      fields.travel_details,
      fields.medical_certificate_ref,
      fields.emergency_contact,
      fields.contact_phone,
      fields.contact_email,
      fields.relief_teacher_required,
      fields.lesson_recovery_required,
      fields.substitute_required,
      fields.grade_name,
      fields.stream_name,
      fields.learning_area,
      fields.lessons_lost,
      fields.handover_notes,
      fields.duties_delegated_to,
      fields.payroll_impact,
      fields.payroll_deduction_days,
      fields.opening_balance,
      fields.remaining_balance,
      status,
      submit ? APPROVAL_STAGES[0].stage : existing.approval_stage,
      submit ? APPROVAL_STAGES[0].role : existing.current_approver_role,
      submit ? new Date() : existing.submitted_at,
      user?.id || null,
      leaveId,
      instId(institutionId)
    ]
  );
  await writeAudit(instId(institutionId), {
    leave_request_id: leaveId,
    action: submit ? "resubmitted" : "updated",
    actor_user_id: user?.id,
    actor_name: user?.full_name,
    before_json: { status: existing.status },
    after_json: { status }
  });
  return { id: leaveId, status };
}

async function softDeleteApplication(leaveId, institutionId, user) {
  await query(
    `UPDATE hr_leave_requests SET deleted_at = NOW(), deleted_by = ?, status = 'Archived', archived_at = NOW()
     WHERE id = ? AND institution_id = ?`,
    [user?.id || null, leaveId, instId(institutionId)]
  );
  await writeAudit(instId(institutionId), {
    leave_request_id: leaveId,
    action: "archived",
    actor_user_id: user?.id,
    actor_name: user?.full_name
  });
}

async function decideApplication(leaveId, institutionId, body, user) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const leave = await getApplication(leaveId, id);
  if (!leave) return { error: "Leave request not found." };

  const approverRole = normalizeLeaveRole(user?.role);
  if (!LEAVE_APPROVER_ROLES.has(approverRole)) {
    return { error: "You are not authorized to approve leave applications.", status: 403 };
  }
  if (Number(leave.applicant_user_id) === Number(user?.id)) {
    return { error: "You cannot approve or reject your own leave application.", status: 403 };
  }

  const applicantRows = leave.applicant_user_id
    ? await query(
      `SELECT role, tsc_number FROM users WHERE id = ? AND institution_id = ? LIMIT 1`,
      [leave.applicant_user_id, id]
    ).catch(() => [])
    : [];
  const applicantRole = normalizeLeaveRole(applicantRows[0]?.role || leave.staff_category);
  if (EXECUTIVE_APPLICANT_ROLES.has(applicantRole)) {
    const approverTsc = cleanValue(user?.tsc_number || "");
    if (approverRole !== "SUPER_SYSTEM_DEVELOPER" && !approverTsc) {
      return {
        error: "Principal/HoI leave must be approved by a TSC-registered user or Super System Developer.",
        status: 403
      };
    }
  }

  const decision = String(body.decision || "").trim().toLowerCase();
  if (decision === "reject") {
    await query(
      `UPDATE hr_leave_requests SET status='Rejected', rejection_reason=?, approved_at=NULL, current_approver_role=?, updated_by=?
       WHERE id=? AND institution_id=?`,
      [body.rejection_reason || body.comments || "Not approved", user?.role || null, user?.id || null, leaveId, id]
    );
    await query(
      `UPDATE hr_leave_approvals SET decision='Rejected', approver_user_id=?, approver_name=?, comments=?, decided_at=NOW()
       WHERE leave_request_id=? AND decision IS NULL ORDER BY sequence_order DESC LIMIT 1`,
      [user?.id || null, user?.full_name || null, body.rejection_reason || null, leaveId]
    );
    await writeAudit(id, { leave_request_id: leaveId, action: "rejected", actor_user_id: user?.id, actor_name: user?.full_name });
    if (leave.contact_phone) {
      await queueLeaveSms(id, leaveId, leave.contact_phone, `IMIS: Leave ${leave.request_number} was rejected.`);
    }
    return { status: "Rejected", message: "Leave application rejected." };
  }

  if (decision === "return") {
    await query(
      `UPDATE hr_leave_requests SET status='Returned', rejection_reason=?, current_approver_role=?, updated_by=? WHERE id=? AND institution_id=?`,
      [body.rejection_reason || "Returned for correction", user?.role || null, user?.id || null, leaveId, id]
    );
    await writeAudit(id, { leave_request_id: leaveId, action: "returned", actor_user_id: user?.id });
    return { status: "Returned" };
  }

  const approveWithAmendments =
    decision === "approve_with_amendments" ||
    decision === "approve_amended" ||
    decision === "amended";
  const approveFinal =
    decision === "approve" ||
    decision === "approve_no_amendments" ||
    decision === "approve_without_amendments" ||
    approveWithAmendments;

  if (!approveFinal) {
    return { error: "Unsupported approval decision.", status: 400 };
  }

  let nextStart = leave.start_date;
  let nextEnd = leave.end_date;
  let nextDays = leave.days_requested;
  if (approveWithAmendments) {
    nextStart = body.start_date || body.amended_start_date || leave.start_date;
    nextEnd = body.end_date || body.amended_end_date || leave.end_date;
    nextDays = Number(body.days_requested || body.amended_days || leave.days_requested || 1);
    await query(
      `UPDATE hr_leave_requests SET start_date=?, end_date=?, days_requested=?, updated_by=? WHERE id=? AND institution_id=?`,
      [nextStart, nextEnd, nextDays, user?.id || null, leaveId, id]
    );
  }

  const currentStageIdx = APPROVAL_STAGES.findIndex((s) => s.stage === leave.approval_stage);
  const nextStage = currentStageIdx >= 0 && currentStageIdx < APPROVAL_STAGES.length - 1 ? APPROVAL_STAGES[currentStageIdx + 1] : null;

  await query(
    `UPDATE hr_leave_approvals SET decision='Approved', approver_user_id=?, approver_name=?, comments=?, decided_at=NOW()
     WHERE leave_request_id=? AND stage=? AND decision IS NULL ORDER BY id DESC LIMIT 1`,
    [user?.id || null, user?.full_name || null, body.comments || body.approval_comment || null, leaveId, leave.approval_stage || APPROVAL_STAGES[0].stage]
  );

  if (nextStage) {
    await query(
      `UPDATE hr_leave_requests SET status=?, approval_stage=?, current_approver_role=?, updated_by=? WHERE id=? AND institution_id=?`,
      [nextStage.stage, nextStage.stage, nextStage.role, user?.id || null, leaveId, id]
    );
    await query(
      `INSERT INTO hr_leave_approvals (institution_id, leave_request_id, stage, approver_role, sequence_order)
       VALUES (?, ?, ?, ?, ?)`,
      [id, leaveId, nextStage.stage, nextStage.role, nextStage.order]
    );
    await writeAudit(id, { leave_request_id: leaveId, action: "approved_stage", actor_user_id: user?.id, after_json: { stage: nextStage.stage } });
    return { status: nextStage.stage, message: `Forwarded to ${nextStage.stage}.` };
  }

  await query(
    `UPDATE hr_leave_requests SET status='Approved', approval_stage='Approved', current_approver_role=NULL, approved_at=NOW(), updated_by=?
     WHERE id=? AND institution_id=?`,
    [user?.id || null, leaveId, id]
  );

  if (leave.lesson_recovery_required) {
    await query(
      `INSERT INTO lesson_recovery_records
        (institution_id, recovery_number, leave_request_id, teacher_user_id, teacher_name, grade_name, stream_name, learning_area, date_missed, reason_missed, lessons_lost, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')`,
      [
        id,
        nextCode("RCV"),
        leaveId,
        leave.applicant_user_id,
        leave.applicant_name,
        leave.grade_name,
        leave.stream_name,
        leave.learning_area,
        leave.start_date,
        `Leave: ${leave.leave_type}`,
        leave.lessons_lost || 1
      ]
    );
  }

  if (leave.substitute_required || leave.relief_teacher_required) {
    await query(
      `INSERT INTO hr_leave_substitutes (institution_id, leave_request_id, substitute_name, grade_name, stream_name, learning_area, period_from, period_to, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        leaveId,
        body.substitute_name || leave.duties_delegated_to || "Relief TBD",
        leave.grade_name,
        leave.stream_name,
        leave.learning_area,
        leave.start_date,
        leave.end_date,
        user?.id || null
      ]
    );
    await query(
      `INSERT INTO leave_recovery_relief_assignments (institution_id, leave_request_id, relief_teacher_name, grade_name, stream_name, learning_area)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, leaveId, body.substitute_name || "Relief TBD", leave.grade_name, leave.stream_name, leave.learning_area]
    );
  }

  await query(
    `UPDATE hr_leave_balances SET used_days = used_days + ?, pending_days = GREATEST(pending_days - ?, 0),
     remaining_days = GREATEST(allocated_days + carry_forward_days - used_days - pending_days, 0)
     WHERE institution_id = ? AND staff_number = ? AND leave_type = ? AND deleted_at IS NULL`,
    [leave.days_requested, leave.days_requested, id, leave.staff_number || "", leave.leave_type]
  ).catch(() => null);

  await writeAudit(id, { leave_request_id: leaveId, action: "approved", actor_user_id: user?.id, actor_name: user?.full_name });
  if (leave.contact_phone) {
    await queueLeaveSms(id, leaveId, leave.contact_phone, `IMIS: Leave ${leave.request_number} approved (${leave.leave_type}).`);
  }
  return { status: "Approved", message: approveWithAmendments ? "Leave approved with amendments." : "Leave approved without amendments." };
}

async function checkConflicts(institutionId, body) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const start = body.start_date;
  const end = body.end_date;
  const staffNumber = body.staff_number || null;
  const conflicts = [];

  if (staffNumber) {
    const staffRows = await query(
      `SELECT id, request_number, applicant_name, leave_type, start_date, end_date, status
       FROM hr_leave_requests
       WHERE institution_id = ? AND deleted_at IS NULL AND staff_number = ?
         AND status NOT IN ('Rejected','Cancelled','Archived','Draft')
         AND start_date <= ? AND end_date >= ?
         ${body.exclude_id ? "AND id <> ?" : ""}`,
      body.exclude_id ? [id, staffNumber, end, start, body.exclude_id] : [id, staffNumber, end, start]
    );
    conflicts.push(...staffRows.map((r) => ({ type: "staff_overlap", ...r })));
  }

  const deptRows = await query(
    `SELECT id, request_number, applicant_name, department, leave_type, start_date, end_date, status
     FROM hr_leave_requests
     WHERE institution_id = ? AND deleted_at IS NULL AND department = ?
       AND status IN ('Approved','On Leave','Submitted','HOD Review','Deputy Review','Principal Review','HR Review')
       AND start_date <= ? AND end_date >= ?`,
    [id, body.department || "", end, start]
  );
  if (deptRows.length >= 3) {
    conflicts.push({ type: "department_capacity", count: deptRows.length, department: body.department });
  }

  const subRows = await query(
    `SELECT s.*, l.applicant_name FROM hr_leave_substitutes s
     JOIN hr_leave_requests l ON l.id = s.leave_request_id
     WHERE s.institution_id = ? AND s.deleted_at IS NULL AND s.substitute_name = ?
       AND s.period_from <= ? AND s.period_to >= ?`,
    [id, body.substitute_name || "", end, start]
  );
  conflicts.push(...subRows.map((r) => ({ type: "substitute_conflict", ...r })));

  return { conflicts, has_conflicts: conflicts.length > 0 };
}

async function listBalances(institutionId) {
  await ensureLeaveRecoveryTables();
  return query(
    `SELECT * FROM hr_leave_balances WHERE institution_id = ? AND deleted_at IS NULL ORDER BY staff_name, leave_type`,
    [instId(institutionId)]
  );
}

async function upsertBalance(institutionId, body, user) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const fiscal = body.fiscal_year || new Date().getFullYear().toString();
  const allocated = Number(body.allocated_days || 0);
  const used = Number(body.used_days || 0);
  const pending = Number(body.pending_days || 0);
  const carry = Number(body.carry_forward_days || 0);
  const remaining = allocated + carry - used - pending;
  await query(
    `INSERT INTO hr_leave_balances
      (institution_id, staff_number, staff_name, staff_category, leave_type, allocated_days, used_days, pending_days, remaining_days, carry_forward_days, fiscal_year, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      staff_name=VALUES(staff_name), staff_category=VALUES(staff_category),
      allocated_days=VALUES(allocated_days), used_days=VALUES(used_days), pending_days=VALUES(pending_days),
      remaining_days=VALUES(remaining_days), carry_forward_days=VALUES(carry_forward_days), updated_by=?`,
    [
      id,
      body.staff_number,
      body.staff_name,
      body.staff_category || null,
      body.leave_type || "Annual Leave",
      allocated,
      used,
      pending,
      remaining,
      carry,
      fiscal,
      user?.id || null,
      user?.id || null
    ]
  );
  return { staff_number: body.staff_number, remaining_days: remaining };
}

async function getCalendar(institutionId, month) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const m = month || new Date().toISOString().slice(0, 7);
  const rows = await query(
    `SELECT id, request_number, applicant_name, leave_type, start_date, end_date, status, department, staff_category
     FROM hr_leave_requests
     WHERE institution_id = ? AND deleted_at IS NULL
       AND status IN ('Approved','On Leave','Submitted','HOD Review','Deputy Review','Principal Review','HR Review')
       AND DATE_FORMAT(start_date,'%Y-%m') <= ? AND DATE_FORMAT(end_date,'%Y-%m') >= ?
     ORDER BY start_date`,
    [id, m, m]
  );
  return { month: m, events: rows };
}

async function listHandover(institutionId) {
  await ensureLeaveRecoveryTables();
  const rows = await query(
    `SELECT h.*, l.request_number, l.applicant_name, l.leave_type, l.start_date, l.end_date, l.status AS leave_status
     FROM hr_leave_handover h
     JOIN hr_leave_requests l ON l.id = h.leave_request_id
     WHERE h.institution_id = ? AND h.deleted_at IS NULL AND l.deleted_at IS NULL
     ORDER BY h.id DESC LIMIT 300`,
    [instId(institutionId)]
  );
  const recovery = await query(
    `SELECT * FROM lesson_recovery_records WHERE institution_id = ? ORDER BY date_missed DESC LIMIT 300`,
    [instId(institutionId)]
  );
  return { handover_rows: rows, recovery_rows: recovery };
}

async function saveHandover(institutionId, body, user) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  if (body.id) {
    await query(
      `UPDATE hr_leave_handover SET handover_to_name=?, handover_to_staff_number=?, duties_summary=?, lesson_recovery_plan=?, recovery_status=? WHERE id=? AND institution_id=?`,
      [
        body.handover_to_name,
        body.handover_to_staff_number || null,
        body.duties_summary || null,
        body.lesson_recovery_plan || null,
        body.recovery_status || "Pending",
        body.id,
        id
      ]
    );
    return { id: body.id };
  }
  const result = await query(
    `INSERT INTO hr_leave_handover (institution_id, leave_request_id, handover_to_name, handover_to_staff_number, duties_summary, lesson_recovery_plan, recovery_status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      body.leave_request_id,
      body.handover_to_name,
      body.handover_to_staff_number || null,
      body.duties_summary || null,
      body.lesson_recovery_plan || null,
      body.recovery_status || "Pending",
      user?.id || null
    ]
  );
  return { id: result.insertId };
}

async function getAnalytics(institutionId) {
  const dash = await getLeaveDashboard(institutionId);
  const rec = await getRecoveryDashboard(institutionId);
  const byType = await query(
    `SELECT leave_type, COUNT(*) cnt FROM hr_leave_requests WHERE institution_id = ? AND deleted_at IS NULL GROUP BY leave_type ORDER BY cnt DESC`,
    [instId(institutionId)]
  );
  const byCategory = await query(
    `SELECT staff_category, COUNT(*) cnt FROM hr_leave_requests WHERE institution_id = ? AND deleted_at IS NULL GROUP BY staff_category`,
    [instId(institutionId)]
  );
  const byDept = await query(
    `SELECT department, COUNT(*) cnt FROM hr_leave_requests WHERE institution_id = ? AND deleted_at IS NULL GROUP BY department ORDER BY cnt DESC LIMIT 10`,
    [instId(institutionId)]
  );
  return { dashboard: dash, recovery: rec, by_leave_type: byType, by_staff_category: byCategory, by_department: byDept };
}

async function listPolicies(institutionId) {
  await ensureLeaveRecoveryTables();
  return query(
    `SELECT * FROM hr_leave_policies WHERE institution_id = ? AND deleted_at IS NULL ORDER BY policy_label`,
    [instId(institutionId)]
  );
}

async function savePolicy(institutionId, body, user) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  if (body.id) {
    await query(
      `UPDATE hr_leave_policies SET policy_label=?, policy_value=?, leave_type=?, staff_category=?, max_days=?, requires_medical=?, requires_hod=?, active=?, updated_by=? WHERE id=? AND institution_id=?`,
      [
        body.policy_label,
        body.policy_value || null,
        body.leave_type || null,
        body.staff_category || null,
        body.max_days != null ? Number(body.max_days) : null,
        body.requires_medical ? 1 : 0,
        body.requires_hod !== false ? 1 : 0,
        body.active !== false ? 1 : 0,
        user?.id || null,
        body.id,
        id
      ]
    );
    return { id: body.id };
  }
  const result = await query(
    `INSERT INTO hr_leave_policies (institution_id, policy_key, policy_label, policy_value, leave_type, staff_category, max_days, requires_medical, requires_hod, active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      body.policy_key || nextCode("POL"),
      body.policy_label,
      body.policy_value || null,
      body.leave_type || null,
      body.staff_category || null,
      body.max_days != null ? Number(body.max_days) : null,
      body.requires_medical ? 1 : 0,
      body.requires_hod !== false ? 1 : 0,
      body.active !== false ? 1 : 0,
      user?.id || null
    ]
  );
  return { id: result.insertId };
}

async function listAudit(institutionId, limit = 200) {
  await ensureLeaveRecoveryTables();
  return query(
    `SELECT * FROM hr_leave_audit_trail WHERE institution_id = ? ORDER BY id DESC LIMIT ?`,
    [instId(institutionId), Math.min(Number(limit) || 200, 500)]
  );
}

async function getAiRecommendations(institutionId) {
  const dash = await getLeaveDashboard(institutionId);
  const analytics = await getAnalytics(institutionId);
  const suggestions = [];
  if (dash.overdue_approvals > 0) {
    suggestions.push({
      priority: "high",
      category: "approvals",
      title: "Overdue approvals",
      detail: `${dash.overdue_approvals} leave request(s) pending more than 3 days.`,
      action: "Review Leave Approval Centre and escalate to Deputy HoI."
    });
  }
  if (dash.low_balance_staff > 0) {
    suggestions.push({
      priority: "medium",
      category: "balances",
      title: "Low annual leave balances",
      detail: `${dash.low_balance_staff} staff have ≤2 annual leave days remaining.`,
      action: "Notify staff and HR before year-end forfeiture."
    });
  }
  if (dash.recovery_pending > 0) {
    suggestions.push({
      priority: "medium",
      category: "recovery",
      title: "Pending lesson recovery",
      detail: `${dash.recovery_pending} recovery record(s) need completion.`,
      action: "Open Leave Recovery & Handover submodule."
    });
  }
  const topType = analytics.by_leave_type?.[0];
  if (topType) {
    suggestions.push({
      priority: "low",
      category: "trends",
      title: "Most common leave type",
      detail: `${topType.leave_type}: ${topType.cnt} request(s) this period.`,
      action: "Review policy limits for this leave category."
    });
  }
  if (!suggestions.length) {
    suggestions.push({
      priority: "info",
      category: "general",
      title: "No critical issues",
      detail: "Leave operations are within normal thresholds.",
      action: "Continue monitoring dashboard KPIs weekly."
    });
  }
  return { generated_at: new Date().toISOString(), suggestions };
}

function buildReportCsv(rows) {
  if (!rows.length) return "request_number,applicant_name,leave_type,start_date,end_date,status\n";
  const keys = Object.keys(rows[0]);
  const lines = [keys.join(",")];
  for (const row of rows) {
    lines.push(keys.map((k) => `"${String(row[k] ?? "").replace(/"/g, '""')}"`).join(","));
  }
  return lines.join("\n");
}

async function exportReport(institutionId, format) {
  const rows = await listApplications(institutionId);
  if (format === "csv") {
    return { content_type: "text/csv", body: buildReportCsv(rows), filename: `leave-report-${Date.now()}.csv` };
  }
  const html = `<!DOCTYPE html><html><head><title>Leave Report</title></head><body>
    <h1>Leave & Time Off Report</h1>
    <table border="1" cellpadding="4"><tr><th>No.</th><th>Name</th><th>Type</th><th>Start</th><th>End</th><th>Status</th></tr>
    ${rows.map((r) => `<tr><td>${r.request_number}</td><td>${r.applicant_name}</td><td>${r.leave_type}</td><td>${r.start_date}</td><td>${r.end_date}</td><td>${r.status}</td></tr>`).join("")}
    </table></body></html>`;
  if (format === "pdf") {
    return { content_type: "application/pdf", body: html, filename: `leave-report-${Date.now()}.pdf`, note: "Print to PDF from browser print dialog." };
  }
  return { content_type: "text/html", body: html, filename: `leave-report-${Date.now()}.html` };
}

async function seedDemoData(institutionId, user) {
  await ensureLeaveRecoveryTables();
  const id = instId(institutionId);
  const existing = await query(`SELECT COUNT(*) c FROM hr_leave_balances WHERE institution_id = ?`, [id]);
  if (Number(existing[0]?.c || 0) >= 9) return { seeded: false, message: "Demo data already present." };

  for (const staff of DEMO_STAFF) {
    await upsertBalance(id, {
      staff_number: staff.staff_number,
      staff_name: staff.name,
      staff_category: staff.category,
      leave_type: "Annual Leave",
      allocated_days: 21,
      used_days: Math.floor(Math.random() * 5),
      pending_days: 0,
      carry_forward_days: 3
    }, user);

    const start = new Date();
    start.setDate(start.getDate() + Math.floor(Math.random() * 14) + 1);
    const end = new Date(start);
    end.setDate(end.getDate() + 2);
    const types = ["Annual Leave", "Sick Leave", "Study Leave"];
    await createApplication(
      id,
      {
        applicant_name: staff.name,
        staff_number: staff.staff_number,
        department: staff.department,
        staff_category: staff.category,
        leave_type: types[Math.floor(Math.random() * types.length)],
        start_date: start.toISOString().slice(0, 10),
        end_date: end.toISOString().slice(0, 10),
        days_requested: 3,
        contact_phone: staff.phone,
        reason: "Demo seed request",
        lesson_recovery_required: staff.category === "teaching",
        substitute_required: staff.category === "teaching",
        submit: Math.random() > 0.4
      },
      user
    );
  }

  for (const lt of ["Annual Leave", "Sick Leave"]) {
    await savePolicy(id, {
      policy_key: `default_${lt.toLowerCase().replace(/\s+/g, "_")}`,
      policy_label: `${lt} Policy`,
      policy_value: `Standard ${lt} entitlements per institution policy.`,
      leave_type: lt,
      max_days: lt === "Annual Leave" ? 21 : 14,
      requires_medical: lt === "Sick Leave" ? 1 : 0
    }, user);
  }

  return { seeded: true, staff_count: DEMO_STAFF.length };
}

module.exports = {
  LEAVE_TYPES,
  STAFF_CATEGORIES,
  STATUS_WORKFLOW,
  APPROVAL_STAGES,
  DEMO_STAFF,
  ensureLeaveRecoveryTables,
  nextCode,
  getLeaveDashboard,
  getRecoveryDashboard,
  listApplications,
  getApplication,
  createApplication,
  updateApplication,
  softDeleteApplication,
  decideApplication,
  projectLessonsDuringLeave,
  checkConflicts,
  listBalances,
  upsertBalance,
  getCalendar,
  listHandover,
  saveHandover,
  getAnalytics,
  listPolicies,
  savePolicy,
  listAudit,
  getAiRecommendations,
  exportReport,
  seedDemoData,
  writeAudit,
  queueLeaveSms
};
