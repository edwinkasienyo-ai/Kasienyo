require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { execSync } = require("child_process");
const app = require("./app");
const { startBackupScheduler } = require("./services/backupService");
const {
  readPublicIndexFingerprint,
  readPublicDashboardFingerprint
} = require("./readIndexFingerprint");

const IIMS_BUILD_STAMP = process.env.IIMS_BUILD_STAMP || "rev601-aa-full-sync";
const { seedPretechKjseaBankForAllInstitutions } = require("./services/pretechKjseaBankSeedService");
const { query } = require("./config/db");
const { hashPassword } = require("./utils/password");
const { ROLES, MODULE_KEYS } = require("./config/constants");
const { PLATFORM_COMPANY_NAME } = require("./constants/platformBrand");
const { PLATFORM_INSTITUTION_CODES } = require("./config/institutionCodeSchema");
const { seedJssCoreCurriculumForInstitution } = require("./services/jssCurriculumSeedService");

function startLearnerAutoPromotionScheduler() {
  const runAutoPromoteForAllInstitutions = async () => {
    const now = new Date();
    const isJanFirst = now.getMonth() === 0 && now.getDate() === 1;
    if (!isJanFirst && !truthyEnv(process.env.IIMS_FORCE_LEARNER_AUTO_PROMOTE, false)) return;
    try {
      const institutions = await query("SELECT id FROM institutions WHERE is_active = 1 LIMIT 5000");
      for (const row of institutions) {
        const institutionId = Number(row.id || 0);
        if (!institutionId) continue;
        const learners = await query(
          `SELECT id, grade, form_name, stream, status
           FROM learners
           WHERE institution_id = ?
             AND COALESCE(status, '') NOT IN ('alumni','transferred','deceased','deserter','withdrawn','rejected')`,
          [institutionId]
        );
        let promoted = 0;
        let graduated = 0;
        for (const learner of learners) {
          const currentGrade = String(learner.grade || learner.form_name || "").trim();
          const gradeNumMatch = currentGrade.match(/^grade\s*(\d+)$/i);
          if (gradeNumMatch && Number(gradeNumMatch[1]) >= 9) {
            await query(
              `UPDATE learners SET status = 'alumni', reason_for_leaving = COALESCE(reason_for_leaving, 'Graduated') WHERE id = ? AND institution_id = ?`,
              [learner.id, institutionId]
            );
            graduated += 1;
            continue;
          }
          const nextGrade = (() => {
            const m = currentGrade.match(/^grade\s*(\d+)$/i);
            if (m) {
              const n = Number(m[1]);
              if (Number.isFinite(n) && n >= 1 && n < 12) return `Grade ${n + 1}`;
            }
            return "";
          })();
          if (!nextGrade) continue;
          await query(`UPDATE learners SET grade = ? WHERE id = ? AND institution_id = ?`, [
            nextGrade,
            learner.id,
            institutionId
          ]);
          promoted += 1;
        }
        if (promoted || graduated) {
          // eslint-disable-next-line no-console
          console.log(
            `[IIMS] Learner auto-promotion institution ${institutionId}: promoted=${promoted}, graduated=${graduated}`
          );
        }
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn("[IIMS] Learner auto-promotion scheduler failed:", error?.message || error);
    }
  };
  setTimeout(() => {
    runAutoPromoteForAllInstitutions().catch(() => {});
  }, 15000).unref();
  setInterval(
    () => {
      runAutoPromoteForAllInstitutions().catch(() => {});
    },
    6 * 60 * 60 * 1000
  ).unref();
}

const PORT = Number(process.env.PORT || 5002);
const HOST = String(process.env.HOST || process.env.LISTEN_HOST || "0.0.0.0").trim() || "0.0.0.0";

function getPortHolderPids(port) {
  const pids = [];
  if (process.platform === "win32") {
    try {
      const out = execSync(`netstat -ano | findstr :${port}`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "ignore"]
      });
      const portRe = new RegExp(`:${port}\\s`);
      for (const line of out.split(/\r?\n/)) {
        if (!line.includes("LISTENING") || !portRe.test(line)) continue;
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && /^\d+$/.test(pid) && pid !== "0" && !pids.includes(pid)) pids.push(pid);
      }
    } catch {
      // ignore
    }
  } else {
    try {
      const out = execSync(`lsof -nP -iTCP:${port} -sTCP:LISTEN -t`, {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "ignore"]
      });
      for (const pid of out.split(/\r?\n/)) {
        if (pid.trim() && !pids.includes(pid.trim())) pids.push(pid.trim());
      }
    } catch {
      // ignore
    }
  }
  return pids;
}

function truthyEnv(value, defaultFallback = false) {
  const v = String(value ?? "").trim().toLowerCase();
  if (!v) return defaultFallback;
  return ["1", "true", "yes", "on"].includes(v);
}

/** By default ONLY one listener: exit if PORT is busy (prevents stale :5002 + new :5003 confusion). Set IIMS_PORT_FALLBACK=1 to allow next-port retry. */
const IIMS_ALLOW_PORT_FALLBACK = truthyEnv(process.env.IIMS_PORT_FALLBACK, false);

const JWT_SECRET_MIN_LENGTH = 16;
const MAX_PORT_FALLBACK_ATTEMPTS = 25;

function ensureJwtSecretConfig() {
  const jwtSecret = String(process.env.JWT_SECRET || "").trim();
  const nodeEnv = String(process.env.NODE_ENV || "").toLowerCase();
  if (!jwtSecret) {
    if (nodeEnv === "production") {
      throw new Error(
        "JWT_SECRET is missing. Add JWT_SECRET in your .env file before starting the server."
      );
    }
    // eslint-disable-next-line no-console
    console.warn(
      "JWT_SECRET missing; using development fallback secret. Set JWT_SECRET in .env for persistent sessions."
    );
    return;
  }
  if (jwtSecret.length < JWT_SECRET_MIN_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${JWT_SECRET_MIN_LENGTH} characters for secure token signing.`
    );
  }
}

async function ensureDefaultInstitutionAndAdmin() {
  if (truthyEnv(process.env.IMIS_LIVE_ONLY_INSTITUTIONS, false)) {
    const liveRows = await query(
      "SELECT id FROM institutions WHERE id IN (3, 4) AND is_active = 1 ORDER BY id ASC LIMIT 1"
    );
    return liveRows[0]?.id || null;
  }
  const institutionName = "Default Institution";
  const existingInstitutions = await query(
    "SELECT id FROM institutions WHERE institution_name = ? LIMIT 1",
    [institutionName]
  );

  let institutionId = null;
  if (!existingInstitutions.length) {
    const institutionInsert = await query(
      `INSERT INTO institutions (institution_name, institution_code, email, phone, county, sub_county, location, village)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [institutionName, "DEFAULT", "admin@school.local", "+254700000000", "N/A", "N/A", "N/A", "N/A"]
    );
    institutionId = institutionInsert.insertId;
  } else {
    institutionId = existingInstitutions[0].id;
  }

  if (!truthyEnv(process.env.CREATE_DEFAULT_LEGACY_ADMIN_USER, false)) {
    return institutionId;
  }

  const username = process.env.DEFAULT_ADMIN_USERNAME || "admin";
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "1234";
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const existingAdmin = await query(
    `SELECT id, password_last_changed_at, password_expires_at
     FROM users
     WHERE username = ? AND institution_id = ? LIMIT 1`,
    [username, institutionId]
  );

  if (!existingAdmin.length) {
    const passwordHash = await hashPassword(password);
    await query(
      `INSERT INTO users
        (institution_id, full_name, username, password_hash, password_last_changed_at, password_expires_at, role, email, phone, is_active)
       VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?, 1)`,
      [
        institutionId,
        "System Administrator",
        username,
        passwordHash,
        expiresAt,
        ROLES.HEAD_OF_INSTITUTION,
        "admin@school.local",
        "+254700000000"
      ]
    );
    // eslint-disable-next-line no-console
    console.log("Legacy default admin user created (CREATE_DEFAULT_LEGACY_ADMIN_USER=true).");
  } else if (!existingAdmin[0].password_last_changed_at || !existingAdmin[0].password_expires_at) {
    await query(
      `UPDATE users
       SET password_last_changed_at = COALESCE(password_last_changed_at, NOW()),
           password_expires_at = COALESCE(password_expires_at, ?)
       WHERE id = ?`,
      [expiresAt, existingAdmin[0].id]
    );
  }
  return institutionId;
}

/** Ensure legacy/mislabelled HOI 2 accounts use canonical role key for API authorization. */
async function purgeLegacyAdministratorAccounts() {
  try {
    const migrated = await query(
      `UPDATE users
       SET role = ?
       WHERE is_active = 1
         AND UPPER(TRIM(role)) = 'ADMIN'`,
      [ROLES.HEAD_OF_INSTITUTION]
    );
    const deactivated = await query(
      `UPDATE users
       SET is_active = 0, is_suspended = 1
       WHERE is_active = 1
         AND (
           LOWER(TRIM(COALESCE(full_name, ''))) IN ('administrator', 'system administrator', 'legacy administrator')
           OR LOWER(TRIM(COALESCE(username, ''))) IN ('administrator', 'admin', 'legacy_admin')
         )`
    );
    const removed = Number(migrated?.affectedRows || 0) + Number(deactivated?.affectedRows || 0);
    if (removed > 0) {
      // eslint-disable-next-line no-console
      console.log(`[IIMS] Legacy Administrator account cleanup: ${removed} user row(s) updated.`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] Legacy Administrator cleanup skipped:", err.message);
  }
}

async function normalizePrincipalHoi2UserRoles() {
  try {
    const result = await query(
      `UPDATE users
       SET role = ?
       WHERE is_active = 1
         AND role <> ?
         AND (
           UPPER(REPLACE(REPLACE(REPLACE(role, ' ', ''), '/', ''), '-', '')) LIKE '%HOI%2%'
           OR UPPER(REPLACE(REPLACE(role, ' ', '_'), '/', '_')) IN (
             'PRINCIPAL_HOI_2', 'PRINCIPAL__HOI_2', 'HOI2', 'HOI_2', 'HEAD_OF_INSTITUTION_2'
           )
           OR UPPER(role) IN ('PRINCIPAL / HOI 2', 'PRINCIPAL/HOI 2', 'PRINCIPAL_HOI_2', 'HOI2', 'HOI_2')
         )`,
      [ROLES.HEAD_OF_INSTITUTION_2, ROLES.HEAD_OF_INSTITUTION_2]
    );
    if (Number(result?.affectedRows || 0) > 0) {
      // eslint-disable-next-line no-console
      console.log(`[IIMS] Normalized ${result.affectedRows} user role(s) to HEAD_OF_INSTITUTION_2.`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] Principal/HOI 2 role normalization skipped:", err.message);
  }
}

/**
 * One-time style migration for upgraded databases: when IMIS_SEED_EXISTING_ADMIN_MODULE_RIGHTS=1,
 * grant institution administrators the same broad module list they had before strict zero-default rights.
 */
async function seedLegacyAdministratorModuleRightsIfRequested() {
  if (!truthyEnv(process.env.IMIS_SEED_EXISTING_ADMIN_MODULE_RIGHTS, false)) {
    return;
  }
  const legacyModuleList = Object.values(MODULE_KEYS).filter((key) => key !== MODULE_KEYS.SECURITY_AUDIT);
  const rows = await query(
    `SELECT id, institution_id, role
     FROM users
     WHERE is_active = 1
       AND role IN (?, ?, ?, ?, ?)`,
    [
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.SYSTEM_ADMINISTRATOR
    ]
  );
  let inserted = 0;
  for (const row of rows || []) {
    const userId = Number(row.id || 0);
    const institutionId = Number(row.institution_id || 0);
    if (!userId || !institutionId) continue;
    for (const moduleKey of legacyModuleList) {
      // eslint-disable-next-line no-await-in-loop
      const exists = await query(
        `SELECT id FROM user_module_access_overrides
         WHERE user_id = ? AND module_key = ?
           AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
         LIMIT 1`,
        [userId, moduleKey]
      );
      if (exists.length) continue;
      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO user_module_access_overrides
          (institution_id, user_id, module_key, permission_key, can_access, created_by_user_id)
         VALUES (?, ?, ?, 'ACCESS', 1, NULL)`,
        [institutionId, userId, moduleKey]
      );
      inserted += 1;
    }
  }
  // eslint-disable-next-line no-console
  console.log(
    `[IIMS] IMIS_SEED_EXISTING_ADMIN_MODULE_RIGHTS: inserted ${inserted} module override row(s) for institution administrators.`
  );
}

async function insertMissingExamStackOverrides(userRows, bundleKeys, logLabel) {
  let inserted = 0;
  for (const row of userRows || []) {
    const userId = Number(row.id || 0);
    const institutionId = Number(row.institution_id || 0);
    if (!userId || !institutionId) continue;
    for (const moduleKey of bundleKeys) {
      // eslint-disable-next-line no-await-in-loop
      const exists = await query(
        `SELECT id FROM user_module_access_overrides
         WHERE user_id = ? AND module_key = ?
           AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
         LIMIT 1`,
        [userId, moduleKey]
      );
      if (exists.length) continue;
      // eslint-disable-next-line no-await-in-loop
      await query(
        `INSERT INTO user_module_access_overrides
          (institution_id, user_id, module_key, permission_key, can_access, created_by_user_id)
         VALUES (?, ?, ?, 'ACCESS', 1, NULL)`,
        [institutionId, userId, moduleKey]
      );
      inserted += 1;
    }
  }
  // eslint-disable-next-line no-console
  console.log(`[IIMS] ${logLabel}: inserted ${inserted} module override row(s) for examination stack.`);
}

/**
 * Optional pilot shortcut: grant the examination stack alone (dashboard key cbc-curriculum-editor plus
 * academic-exams/academic-marks) to ACTIVE institution admins without opening every module like IMIS_SEED_EXISTING_ADMIN_MODULE_RIGHTS.
 */
async function seedInstitutionExaminationStackIfRequested() {
  if (!truthyEnv(process.env.IMIS_SEED_INSTITUTION_EXAM_ACCESS, false)) {
    return;
  }
  const bundleKeys = [
    MODULE_KEYS.CBC_CURRICULUM_EDITOR,
    MODULE_KEYS.ACADEMIC_EXAMS,
    MODULE_KEYS.ACADEMIC_MARKS
  ];
  const rows = await query(
    `SELECT id, institution_id, role
     FROM users
     WHERE is_active = 1
       AND institution_id IS NOT NULL AND institution_id <> 0
       AND role IN (?, ?, ?, ?, ?, ?, ?)`,
    [
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.DEPUTY_HEAD_OF_INSTITUTION,
      ROLES.ICT_MANAGER,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.DIRECTOR_OF_STUDIES,
      ROLES.EXAMINATION_OFFICER
    ]
  );
  await insertMissingExamStackOverrides(rows, bundleKeys, "IMIS_SEED_INSTITUTION_EXAM_ACCESS");
}

/**
 * Optional: grant examination stack ACCESS to teachers / departmental leads tied to an institution.
 */
async function seedTeacherExaminationStackIfRequested() {
  if (!truthyEnv(process.env.IMIS_SEED_TEACHER_EXAM_ACCESS, false)) {
    return;
  }
  const bundleKeys = [
    MODULE_KEYS.CBC_CURRICULUM_EDITOR,
    MODULE_KEYS.ACADEMIC_EXAMS,
    MODULE_KEYS.ACADEMIC_MARKS
  ];
  const rows = await query(
    `SELECT id, institution_id, role
     FROM users
     WHERE is_active = 1
       AND institution_id IS NOT NULL AND institution_id <> 0
       AND role IN (?, ?, ?)`,
    [ROLES.TEACHER, ROLES.SENIOR_TEACHER, ROLES.HEAD_OF_DEPARTMENT]
  );
  await insertMissingExamStackOverrides(rows, bundleKeys, "IMIS_SEED_TEACHER_EXAM_ACCESS");
}

async function ensureSystemDeveloperAccount(defaultInstitutionId) {
  const liveOnly = truthyEnv(process.env.IMIS_LIVE_ONLY_INSTITUTIONS, false);
  const systemDeveloperEmail = process.env.SYSTEM_DEVELOPER_EMAIL || "mwendeguenterpriseltd@gmail.com";
  const systemDeveloperPhone = process.env.SYSTEM_DEVELOPER_PHONE || "+254725757767";
  const systemDeveloperInstitutionName =
    process.env.SYSTEM_DEVELOPER_INSTITUTION_NAME || PLATFORM_COMPANY_NAME;
  const systemDeveloperInstitutionCode =
    process.env.SYSTEM_DEVELOPER_INSTITUTION_CODE || PLATFORM_INSTITUTION_CODES.SSD;
  const maxSystemDevelopers = Number(process.env.SYSTEM_DEVELOPER_MAX_ACCOUNTS || 5000);
  const maxSuperSystemDevelopers = Number(process.env.SUPER_SYSTEM_DEVELOPER_MAX_ACCOUNTS || 5);
  let systemDeveloperInstitutionId = defaultInstitutionId;
  const institutionRows = await query(
    `SELECT id
     FROM institutions
     WHERE UPPER(institution_code) = ?
        OR institution_name = ?
     ORDER BY CASE WHEN UPPER(institution_code) = ? THEN 0 ELSE 1 END, id ASC
     LIMIT 1`,
    [
      systemDeveloperInstitutionCode.toUpperCase(),
      systemDeveloperInstitutionName,
      systemDeveloperInstitutionCode.toUpperCase()
    ]
  );
  if (institutionRows.length) {
    systemDeveloperInstitutionId = institutionRows[0].id;
    await query(
      `UPDATE institutions
       SET institution_name = ?,
           institution_code = ?,
           email = COALESCE(NULLIF(email, ''), ?),
           phone = COALESCE(NULLIF(phone, ''), ?)
       WHERE id = ?`,
      [
        systemDeveloperInstitutionName,
        systemDeveloperInstitutionCode,
        systemDeveloperEmail,
        systemDeveloperPhone,
        systemDeveloperInstitutionId
      ]
    );
  } else {
    const insertedInstitution = await query(
      `INSERT INTO institutions (institution_name, institution_code, email, phone, county, sub_county, location, village)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        systemDeveloperInstitutionName,
        systemDeveloperInstitutionCode,
        systemDeveloperEmail,
        systemDeveloperPhone,
        "Nairobi",
        "SSD",
        "National",
        "National"
      ]
    );
    systemDeveloperInstitutionId = insertedInstitution.insertId || defaultInstitutionId;
  }
  const superSystemDevelopers = [
    {
      username: process.env.SUPER_SYSTEM_DEVELOPER_USERNAME || "29645654",
      password: process.env.SUPER_SYSTEM_DEVELOPER_PASSWORD || "Sheeza@2015",
      full_name: process.env.SUPER_SYSTEM_DEVELOPER_FULL_NAME || "Edwin Onyango",
      role: ROLES.SUPER_SYSTEM_DEVELOPER
    }
  ].slice(0, maxSuperSystemDevelopers);
  const reservedSuperUsernames = new Set(
    [
      process.env.SUPER_SYSTEM_DEVELOPER_USERNAME,
      ...(process.env.SUPER_SYSTEM_DEVELOPER_USERNAMES || process.env.PRIMARY_SUPER_SYSTEM_DEVELOPER_USERNAMES || "952252")
        .split(",")
    ]
      .map((item) => String(item || "").trim())
      .filter(Boolean)
  );
  const optionalSystemDevelopers = [
    {
      username: process.env.SYSTEM_DEVELOPER_USERNAME || "",
      password: process.env.SYSTEM_DEVELOPER_PASSWORD || "",
      full_name: process.env.SYSTEM_DEVELOPER_FULL_NAME || "System Developer",
      role: ROLES.SYSTEM_DEVELOPER
    }
  ].filter((item) => item.username && item.password && !reservedSuperUsernames.has(String(item.username).trim()));
  const seedAccounts = [...superSystemDevelopers, ...optionalSystemDevelopers];
  const seedByUsername = new Map();
  for (const seed of seedAccounts) {
    const key = String(seed.username || "").trim().toUpperCase();
    if (!key) continue;
    const existingSeed = seedByUsername.get(key);
    if (!existingSeed || seed.role === ROLES.SUPER_SYSTEM_DEVELOPER) {
      seedByUsername.set(key, seed);
    }
  }
  const dedupedSeedAccounts = Array.from(seedByUsername.values());

  for (const seed of dedupedSeedAccounts) {
    const seedUsername = String(seed.username || "").trim().toUpperCase();
    const existing = await query(
      `SELECT id
       FROM users
       WHERE UPPER(username) = ?
       ORDER BY id ASC`,
      [seedUsername]
    );
    if (!existing.length) {
      const passwordHash = await hashPassword(seed.password);
      if (seed.role === ROLES.SYSTEM_DEVELOPER) {
        const [{ total: totalSystemDevelopersRaw } = { total: 0 }] = await query(
          "SELECT COUNT(*) AS total FROM users WHERE role = ?",
          [ROLES.SYSTEM_DEVELOPER]
        );
        if (Number(totalSystemDevelopersRaw || 0) >= maxSystemDevelopers) {
          // eslint-disable-next-line no-console
          console.warn(
            `System developer seed account skipped (${seed.username}). Existing count reached configured maximum (${maxSystemDevelopers}).`
          );
          // eslint-disable-next-line no-continue
          continue;
        }
      }
      await query(
        `INSERT INTO users
          (institution_id, full_name, username, password_hash, password_last_changed_at, password_expires_at, must_change_password, role, email, phone, is_active)
         VALUES (?, ?, ?, ?, NOW(), NULL, 0, ?, ?, ?, 1)`,
        [
          systemDeveloperInstitutionId,
          seed.full_name,
          seedUsername,
          passwordHash,
          seed.role,
          systemDeveloperEmail,
          systemDeveloperPhone
        ]
      );
      // eslint-disable-next-line no-console
      console.log(`${seed.role} account created: ${seedUsername}`);
      // eslint-disable-next-line no-continue
      continue;
    }
    await query(
      `UPDATE users
       SET full_name = ?,
           institution_id = ?,
           role = CASE
             WHEN ? = ? AND UPPER(TRIM(role)) = ? THEN ?
             ELSE ?
           END,
           is_active = 1
       WHERE UPPER(username) = ?`,
      [
        seed.full_name,
        systemDeveloperInstitutionId,
        seed.role,
        ROLES.SYSTEM_DEVELOPER,
        ROLES.SUPER_SYSTEM_DEVELOPER,
        ROLES.SUPER_SYSTEM_DEVELOPER,
        seed.role,
        seedUsername
      ]
    );
    // eslint-disable-next-line no-console
    console.log(`${seed.role} account metadata synced: ${seedUsername}`);
  }

  await query(
    `UPDATE users
     SET failed_login_attempts = 0,
         locked_until = NULL,
         last_failed_login_at = NULL
     WHERE role = ?
       AND (failed_login_attempts > 0 OR locked_until IS NOT NULL)`,
    [ROLES.SUPER_SYSTEM_DEVELOPER]
  );
}

async function ensureUserPasswordPolicyColumns() {
  const passwordChangedRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'password_last_changed_at'`
  );
  if (!Number(passwordChangedRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN password_last_changed_at DATETIME NULL");
  }

  const passwordExpiresRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'password_expires_at'`
  );
  if (!Number(passwordExpiresRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN password_expires_at DATETIME NULL");
  }

  const mustChangeRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'must_change_password'`
  );
  if (!Number(mustChangeRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0");
  }

  const loginAttemptsRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'failed_login_attempts'`
  );
  if (!Number(loginAttemptsRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN failed_login_attempts INT NOT NULL DEFAULT 0");
  }

  const lockUntilRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'locked_until'`
  );
  if (!Number(lockUntilRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN locked_until DATETIME NULL");
  }

  const lastFailedLoginRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'last_failed_login_at'`
  );
  if (!Number(lastFailedLoginRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN last_failed_login_at DATETIME NULL");
  }

  const assignedGradeRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'assigned_grade'`
  );
  if (!Number(assignedGradeRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN assigned_grade VARCHAR(64) NULL");
  }

  const assignedStreamRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'assigned_stream'`
  );
  if (!Number(assignedStreamRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN assigned_stream VARCHAR(64) NULL");
  }

  const institutionUserSerialRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'institution_user_serial'`
  );
  if (!Number(institutionUserSerialRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN institution_user_serial INT NULL");
  }

  const institutionPostalAddressRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'postal_address'`
  );
  if (!Number(institutionPostalAddressRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN postal_address VARCHAR(255) NULL");
  }

  const institutionPostalCodeRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'postal_code'`
  );
  if (!Number(institutionPostalCodeRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN postal_code VARCHAR(20) NULL");
  }

  const institutionTownRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'town'`
  );
  if (!Number(institutionTownRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN town VARCHAR(120) NULL");
  }

  const institutionCategoryRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'category'`
  );
  if (!Number(institutionCategoryRows[0]?.total || 0)) {
    // Backward compatibility for older search queries that still reference institutions.category.
    await query("ALTER TABLE institutions ADD COLUMN category VARCHAR(100) NULL");
  }

  const institutionHeroImagePathRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'login_hero_image_path'`
  );
  if (!Number(institutionHeroImagePathRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN login_hero_image_path VARCHAR(255) NULL");
  }

  const institutionAgreementTemplateRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'agreement_template_text'`
  );
  if (!Number(institutionAgreementTemplateRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN agreement_template_text TEXT NULL");
  }

  const institutionAgreementTemplateFileRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'agreement_template_file_url'`
  );
  if (!Number(institutionAgreementTemplateFileRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN agreement_template_file_url VARCHAR(255) NULL");
  }

  const institutionLetterheadRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'letterhead_file_path'`
  );
  if (!Number(institutionLetterheadRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN letterhead_file_path VARCHAR(255) NULL");
  }

  const institutionWatermarkRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'watermark_file_path'`
  );
  if (!Number(institutionWatermarkRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN watermark_file_path VARCHAR(255) NULL");
  }
  await query(
    `UPDATE institutions SET watermark_file_path = NULL
     WHERE watermark_file_path IS NOT NULL AND TRIM(watermark_file_path) <> ''`
  ).catch(() => {});

  const admissionLetterTemplateTextRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'admission_letter_template_text'`
  );
  if (!Number(admissionLetterTemplateTextRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN admission_letter_template_text LONGTEXT NULL");
  }

  const admissionLetterTemplateFileRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'admission_letter_template_file_url'`
  );
  if (!Number(admissionLetterTemplateFileRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN admission_letter_template_file_url VARCHAR(255) NULL");
  }

  const institutionActiveRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'is_active'`
  );
  if (!Number(institutionActiveRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1");
  }

  const institutionSuspendedRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'is_suspended'`
  );
  if (!Number(institutionSuspendedRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN is_suspended TINYINT(1) NOT NULL DEFAULT 0");
  }

  const institutionStatusReasonRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'status_reason'`
  );
  if (!Number(institutionStatusReasonRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN status_reason TEXT NULL");
  }

  const userSuspendedRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'is_suspended'`
  );
  if (!Number(userSuspendedRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN is_suspended TINYINT(1) NOT NULL DEFAULT 0");
  }

  const userStatusReasonRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'status_reason'`
  );
  if (!Number(userStatusReasonRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN status_reason TEXT NULL");
  }

  const userMarksEntrySuspendedRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'marks_entry_suspended'`
  );
  if (!Number(userMarksEntrySuspendedRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN marks_entry_suspended TINYINT(1) NOT NULL DEFAULT 0");
  }
  const userMarksEntrySuspendedAtRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'marks_entry_suspended_at'`
  );
  if (!Number(userMarksEntrySuspendedAtRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN marks_entry_suspended_at DATETIME NULL");
  }
  const userMarksEntrySuspendedByRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'marks_entry_suspended_by_user_id'`
  );
  if (!Number(userMarksEntrySuspendedByRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN marks_entry_suspended_by_user_id BIGINT NULL");
  }

  const institutionSuspendedReasonRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'suspended_reason'`
  );
  if (!Number(institutionSuspendedReasonRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN suspended_reason TEXT NULL");
  }

  // status_updated_at + status_updated_by_user_id are referenced by the
  // institution suspend/deactivate UPDATE in app.js but were missing from
  // both schema.sql and the migration loop. Without them, suspending an
  // institution from the SysDev console throws ER_BAD_FIELD_ERROR.
  const institutionStatusUpdatedAtRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'status_updated_at'`
  );
  if (!Number(institutionStatusUpdatedAtRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN status_updated_at DATETIME NULL");
  }

  const institutionStatusUpdatedByRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'status_updated_by_user_id'`
  );
  if (!Number(institutionStatusUpdatedByRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN status_updated_by_user_id BIGINT NULL");
  }

  const userSuspendedReasonRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'suspended_reason'`
  );
  let usersHasSuspendedReason = Number(userSuspendedReasonRows[0]?.total || 0) > 0;
  if (!usersHasSuspendedReason) {
    await query("ALTER TABLE users ADD COLUMN suspended_reason TEXT NULL");
    usersHasSuspendedReason = true;
  }

  const userSuspensionReasonRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'users'
       AND COLUMN_NAME = 'suspension_reason'`
  );
  if (!Number(userSuspensionReasonRows[0]?.total || 0)) {
    await query("ALTER TABLE users ADD COLUMN suspension_reason VARCHAR(255) NULL");
    if (usersHasSuspendedReason) {
      await query(
        `UPDATE users
         SET suspension_reason = NULLIF(TRIM(CAST(suspended_reason AS CHAR)), '')
         WHERE suspension_reason IS NULL
           AND suspended_reason IS NOT NULL
           AND TRIM(CAST(suspended_reason AS CHAR)) <> ''`
      ).catch(() => {});
    }
    // eslint-disable-next-line no-console
    console.warn("[IIMS] Added users.suspension_reason (aligned with suspended_reason).");
  }

  const institutionSuspensionReasonRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'suspension_reason'`
  );
  if (!Number(institutionSuspensionReasonRows[0]?.total || 0)) {
    await query("ALTER TABLE institutions ADD COLUMN suspension_reason VARCHAR(255) NULL");
  }

  const moduleAccessRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'user_module_access_overrides'`
  );
  if (!Number(moduleAccessRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE user_module_access_overrides (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        user_id BIGINT NOT NULL,
        module_key VARCHAR(120) NOT NULL,
        can_access TINYINT(1) NOT NULL DEFAULT 1,
        created_by_user_id BIGINT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_module_override_lookup (user_id, module_key, created_at)
      )`
    );
  }

  const modulePermissionRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'user_module_access_overrides'
       AND COLUMN_NAME = 'permission_key'`
  );
  if (!Number(modulePermissionRows[0]?.total || 0)) {
    await query("ALTER TABLE user_module_access_overrides ADD COLUMN permission_key VARCHAR(60) NULL AFTER module_key");
    await query(
      `UPDATE user_module_access_overrides
       SET permission_key = 'ACCESS'
       WHERE permission_key IS NULL`
    );
  }

  const recycleBinRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'recycle_bin_items'`
  );
  if (!Number(recycleBinRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE recycle_bin_items (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        entity_name VARCHAR(120) NOT NULL,
        entity_id BIGINT NULL,
        archived_payload_json JSON NULL,
        deleted_by_user_id BIGINT NULL,
        deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        restored_at DATETIME NULL,
        restored_by_user_id BIGINT NULL,
        permanently_deleted_at DATETIME NULL,
        permanently_deleted_by_user_id BIGINT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'TRASHED',
        INDEX idx_recycle_bin_lookup (institution_id, entity_name, status, deleted_at)
      )`
    );
  }

  const recycleBinHiddenRolesRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'recycle_bin_items'
       AND COLUMN_NAME = 'hidden_for_roles_json'`
  );
  if (!Number(recycleBinHiddenRolesRows[0]?.total || 0)) {
    await query("ALTER TABLE recycle_bin_items ADD COLUMN hidden_for_roles_json JSON NULL");
  }

  const cbcCurriculumRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cbc_curriculum_entries'`
  );
  if (!Number(cbcCurriculumRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE cbc_curriculum_entries (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        grade VARCHAR(60) NOT NULL,
        form_name VARCHAR(60) NULL,
        learning_area VARCHAR(180) NOT NULL,
        strand VARCHAR(180) NOT NULL,
        sub_strand VARCHAR(180) NULL,
        specific_learning_outcomes TEXT NULL,
        key_inquiry_questions TEXT NULL,
        suggested_assessment_rubric TEXT NULL,
        learning_experiences TEXT NULL,
        resources_reference TEXT NULL,
        term VARCHAR(60) NULL,
        year INT NULL,
        notes TEXT NULL,
        created_by_user_id BIGINT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_cbc_curriculum_inst_lookup (institution_id, grade, learning_area, term, year)
      )`
    );
  }

  const cbcStructureMappingRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cbc_structure_mappings'`
  );
  if (!Number(cbcStructureMappingRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE cbc_structure_mappings (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        learning_area VARCHAR(180) NOT NULL,
        strand VARCHAR(180) NOT NULL,
        sub_strand VARCHAR(180) NOT NULL,
        notes TEXT NULL,
        grade VARCHAR(60) NULL,
        form_name VARCHAR(60) NULL,
        source_label VARCHAR(120) NULL,
        created_by_user_id BIGINT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_cbc_mapping_lookup (institution_id, learning_area, grade, form_name, strand)
      )`
    );
  }
  const cbcStructureNotesRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cbc_structure_mappings'
       AND COLUMN_NAME = 'notes'`
  );
  if (!Number(cbcStructureNotesRows[0]?.total || 0)) {
    await query("ALTER TABLE cbc_structure_mappings ADD COLUMN notes TEXT NULL AFTER sub_strand");
  }
  const cbcCurriculumColumns = await query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cbc_curriculum_entries'`
  );
  const cbcColumnSet = new Set((cbcCurriculumColumns || []).map((row) => String(row?.COLUMN_NAME || "").toLowerCase()));
  if (!cbcColumnSet.has("form_name")) {
    await query("ALTER TABLE cbc_curriculum_entries ADD COLUMN form_name VARCHAR(60) NULL AFTER grade");
  }

  const communicationChatRoomsRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'communication_chat_rooms'`
  );
  if (!Number(communicationChatRoomsRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE communication_chat_rooms (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        room_key VARCHAR(160) NOT NULL,
        participant_roles_json JSON NULL,
        created_by_user_id VARCHAR(100) NULL,
        is_active TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_chat_room_inst_key (institution_id, room_key),
        INDEX idx_chat_room_inst_created (institution_id, created_at)
      )`
    );
  }

  const financePayrollRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_payroll_records'`
  );
  if (!Number(financePayrollRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE finance_payroll_records (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        staff_profile_type VARCHAR(50) NOT NULL,
        staff_profile_id BIGINT NULL,
        staff_name VARCHAR(255) NOT NULL,
        staff_number VARCHAR(120) NULL,
        id_number VARCHAR(120) NULL,
        payroll_month VARCHAR(20) NOT NULL,
        payroll_year INT NOT NULL,
        basic_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
        allowances DECIMAL(12,2) NOT NULL DEFAULT 0,
        deductions DECIMAL(12,2) NOT NULL DEFAULT 0,
        net_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
        payment_status VARCHAR(40) DEFAULT 'Pending',
        payment_date DATETIME NULL,
        remarks TEXT NULL,
        created_by_user_id VARCHAR(100) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_payroll_lookup (institution_id, payroll_year, payroll_month, staff_name)
      )`
    );
  }

  const financeSalaryAdvanceRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_salary_advances'`
  );
  if (!Number(financeSalaryAdvanceRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE finance_salary_advances (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        staff_profile_type VARCHAR(50) NOT NULL,
        staff_profile_id BIGINT NULL,
        staff_name VARCHAR(255) NOT NULL,
        staff_number VARCHAR(120) NULL,
        amount_requested DECIMAL(12,2) NOT NULL,
        request_date DATE NOT NULL,
        reason TEXT NULL,
        approval_status VARCHAR(40) DEFAULT 'Pending',
        approved_by_user_id BIGINT NULL,
        approved_at DATETIME NULL,
        amount_approved DECIMAL(12,2) NULL,
        processing_status VARCHAR(40) DEFAULT 'Pending',
        processed_date DATETIME NULL,
        repayment_status VARCHAR(40) DEFAULT 'Pending',
        clearance_date DATETIME NULL,
        deduction_plan TEXT NULL,
        created_by_user_id VARCHAR(100) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_salary_advance_lookup (institution_id, approval_status, processing_status, repayment_status, staff_name)
      )`
    );
  }

  const financeSessionSyncRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_session_sync'`
  );
  if (!Number(financeSessionSyncRows[0]?.total || 0)) {
    await query(
      `CREATE TABLE finance_session_sync (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        institution_id BIGINT NOT NULL,
        academic_year_label VARCHAR(20) NOT NULL,
        term_name VARCHAR(20) NOT NULL,
        capitation_received DECIMAL(12,2) NOT NULL DEFAULT 0,
        fee_paid DECIMAL(12,2) NOT NULL DEFAULT 0,
        grant_other DECIMAL(12,2) NOT NULL DEFAULT 0,
        outstanding_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
        liabilities DECIMAL(12,2) NOT NULL DEFAULT 0,
        created_by_user_id VARCHAR(100) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_fin_session (institution_id, academic_year_label, term_name),
        INDEX idx_fin_session_lookup (institution_id, academic_year_label, term_name)
      )`
    );
  }
  const financeSessionAcademicYearRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_session_sync'
       AND COLUMN_NAME = 'academic_year'`
  );
  if (!Number(financeSessionAcademicYearRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_session_sync ADD COLUMN academic_year VARCHAR(20) NULL");
    await query(
      `UPDATE finance_session_sync
       SET academic_year = academic_year_label
       WHERE academic_year IS NULL OR academic_year = ''`
    );
  }
  const financeSessionAcademicYearLabelRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_session_sync'
       AND COLUMN_NAME = 'academic_year_label'`
  );
  if (!Number(financeSessionAcademicYearLabelRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_session_sync ADD COLUMN academic_year_label VARCHAR(20) NULL");
    await query(
      `UPDATE finance_session_sync
       SET academic_year_label = academic_year
       WHERE academic_year_label IS NULL OR academic_year_label = ''`
    );
  }
  const financeSessionAvailableBalanceRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_session_sync'
       AND COLUMN_NAME = 'available_balance'`
  );
  if (!Number(financeSessionAvailableBalanceRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_session_sync ADD COLUMN available_balance DECIMAL(12,2) NOT NULL DEFAULT 0");
  }
  const financeSessionVoteHeadsRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_session_sync'
       AND COLUMN_NAME = 'vote_heads_json'`
  );
  if (!Number(financeSessionVoteHeadsRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_session_sync ADD COLUMN vote_heads_json TEXT NULL");
  }

  const otpVerifyAttemptsRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'otp_sessions'
       AND COLUMN_NAME = 'verify_attempts'`
  );
  if (!Number(otpVerifyAttemptsRows[0]?.total || 0)) {
    await query("ALTER TABLE otp_sessions ADD COLUMN verify_attempts INT NOT NULL DEFAULT 0");
  }

  const otpMaxAttemptsRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'otp_sessions'
       AND COLUMN_NAME = 'max_attempts'`
  );
  if (!Number(otpMaxAttemptsRows[0]?.total || 0)) {
    await query("ALTER TABLE otp_sessions ADD COLUMN max_attempts INT NOT NULL DEFAULT 5");
  }

  const otpLastAttemptRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'otp_sessions'
       AND COLUMN_NAME = 'last_attempt_at'`
  );
  if (!Number(otpLastAttemptRows[0]?.total || 0)) {
    await query("ALTER TABLE otp_sessions ADD COLUMN last_attempt_at DATETIME NULL");
  }

  const feePaymentsAcademicYearRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_fee_payments'
       AND COLUMN_NAME = 'academic_year'`
  );
  if (!Number(feePaymentsAcademicYearRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_fee_payments ADD COLUMN academic_year VARCHAR(20) NULL");
  }

  const feePaymentsTermRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_fee_payments'
       AND COLUMN_NAME = 'term'`
  );
  if (!Number(feePaymentsTermRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_fee_payments ADD COLUMN term VARCHAR(40) NULL");
  }

  const feePaymentsCapitationRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_fee_payments'
       AND COLUMN_NAME = 'capitation_received'`
  );
  if (!Number(feePaymentsCapitationRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_fee_payments ADD COLUMN capitation_received DECIMAL(12,2) NULL");
  }

  const feePaymentsGrantRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_fee_payments'
       AND COLUMN_NAME = 'grant_other'`
  );
  if (!Number(feePaymentsGrantRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_fee_payments ADD COLUMN grant_other DECIMAL(12,2) NULL");
  }

  const feePaymentsLiabilitiesRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'finance_fee_payments'
       AND COLUMN_NAME = 'liabilities'`
  );
  if (!Number(feePaymentsLiabilitiesRows[0]?.total || 0)) {
    await query("ALTER TABLE finance_fee_payments ADD COLUMN liabilities DECIMAL(12,2) NULL");
  }

  const learnersReasonLeavingRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'learners'
       AND COLUMN_NAME = 'reason_for_leaving'`
  );
  if (!Number(learnersReasonLeavingRows[0]?.total || 0)) {
    await query("ALTER TABLE learners ADD COLUMN reason_for_leaving VARCHAR(120) NULL");
  }

  const learnerColMigrations = [
    ["learner_serial_number", "BIGINT NULL"],
    ["learner_condition", "VARCHAR(80) NULL"],
    ["disability_type", "VARCHAR(120) NULL"],
    ["biological_parental_status", "VARCHAR(80) NULL"],
    ["parent_phone_secondary", "VARCHAR(50) NULL"],
    ["parent2_full_name", "VARCHAR(255) NULL"],
    ["parent2_id_number", "VARCHAR(120) NULL"],
    ["parent2_phone_primary", "VARCHAR(50) NULL"],
    ["parent2_phone_secondary", "VARCHAR(50) NULL"],
    ["parent2_nationality", "VARCHAR(100) NULL"],
    ["parent2_residence", "VARCHAR(255) NULL"],
    ["parent2_occupation", "VARCHAR(150) NULL"],
    ["parent2_email", "VARCHAR(255) NULL"],
    ["parent2_relationship", "VARCHAR(80) NULL"],
    // conduct_status is referenced by the dashboard (Suspended / Expelled / Drop
    // Out / Completion / Transferred cards) but was never present in
    // sql/schema.sql nor previously migrated. Add it idempotently here so
    // existing databases gain the column on next startup.
    ["conduct_status", "VARCHAR(80) NULL"],
    ["postal_address", "VARCHAR(255) NULL"],
    ["postal_code", "VARCHAR(20) NULL"],
    ["town", "VARCHAR(120) NULL"],
    ["has_medical_condition", "VARCHAR(10) NULL"],
    ["medical_condition_notes", "TEXT NULL"],
    ["learner_system_id", "VARCHAR(32) NULL"],
    ["biometric_status", "VARCHAR(20) NULL DEFAULT 'none'"]
  ];
  for (const [colName, ddl] of learnerColMigrations) {
    // eslint-disable-next-line no-await-in-loop
    const checkCol = await query(
      `SELECT COUNT(*) total
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'learners'
         AND COLUMN_NAME = ?`,
      [colName]
    );
    // eslint-disable-next-line no-await-in-loop
    if (!Number(checkCol[0]?.total || 0)) {
      await query(`ALTER TABLE learners ADD COLUMN ${colName} ${ddl}`);
    }
  }

  // Backfill permanent learner serials for legacy rows (first-registered order by id).
  const learnerSerialNullRows = await query(
    `SELECT id
     FROM learners
     WHERE learner_serial_number IS NULL
     ORDER BY id ASC`
  );
  if (learnerSerialNullRows.length) {
    for (const row of learnerSerialNullRows) {
      // eslint-disable-next-line no-await-in-loop
      await query(
        `UPDATE learners
         SET learner_serial_number = ?
         WHERE id = ? AND learner_serial_number IS NULL`,
        [Number(row.id), Number(row.id)]
      );
    }
  }

  const learnerSerialDuplicateRows = await query(
    `SELECT institution_id, learner_serial_number
     FROM learners
     WHERE learner_serial_number IS NOT NULL
     GROUP BY institution_id, learner_serial_number
     HAVING COUNT(*) > 1`
  );
  if (learnerSerialDuplicateRows.length) {
    const duplicateLearners = await query(
      `SELECT l.id, l.institution_id, l.learner_serial_number
       FROM learners l
       INNER JOIN (
         SELECT institution_id, learner_serial_number
         FROM learners
         WHERE learner_serial_number IS NOT NULL
         GROUP BY institution_id, learner_serial_number
         HAVING COUNT(*) > 1
       ) d ON d.institution_id = l.institution_id
         AND d.learner_serial_number = l.learner_serial_number
       ORDER BY l.institution_id ASC, l.learner_serial_number ASC, l.id ASC`
    );
    const keepIds = new Set();
    for (const row of duplicateLearners) {
      const key = `${row.institution_id}|${row.learner_serial_number}`;
      if (!keepIds.has(key)) {
        keepIds.add(key);
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      await query(
        `UPDATE learners
         SET learner_serial_number = ?
         WHERE id = ? AND institution_id = ?`,
        [Number(row.id), Number(row.id), Number(row.institution_id)]
      );
    }
  }

  const learnerSerialIndexRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'learners'
       AND INDEX_NAME = 'unique_learner_serial_number'`
  );
  const institutionSerialIndexRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'learners'
       AND INDEX_NAME = 'unique_institution_learner_serial'`
  );
  if (Number(learnerSerialIndexRows[0]?.total || 0) > 0) {
    await query("ALTER TABLE learners DROP INDEX unique_learner_serial_number");
  }
  if (!Number(institutionSerialIndexRows[0]?.total || 0)) {
    await query(
      "ALTER TABLE learners ADD UNIQUE KEY unique_institution_learner_serial (institution_id, learner_serial_number)"
    );
  }

  const teacherEmploymentStatusRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'teacher_profiles'
       AND COLUMN_NAME = 'employment_status'`
  );
  if (!Number(teacherEmploymentStatusRows[0]?.total || 0)) {
    await query("ALTER TABLE teacher_profiles ADD COLUMN employment_status VARCHAR(60) NOT NULL DEFAULT 'Active'");
  }

  const teacherLeaveStatusRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'teacher_profiles'
       AND COLUMN_NAME = 'leave_status'`
  );
  if (!Number(teacherLeaveStatusRows[0]?.total || 0)) {
    await query("ALTER TABLE teacher_profiles ADD COLUMN leave_status VARCHAR(60) NULL");
  }

  const teacherAccountabilityStatusRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'teacher_profiles'
       AND COLUMN_NAME = 'accountability_status'`
  );
  if (!Number(teacherAccountabilityStatusRows[0]?.total || 0)) {
    await query("ALTER TABLE teacher_profiles ADD COLUMN accountability_status VARCHAR(60) NULL");
  }

  const teacherEmployerEntityRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'teacher_profiles'
       AND COLUMN_NAME = 'employer_entity'`
  );
  if (!Number(teacherEmployerEntityRows[0]?.total || 0)) {
    await query("ALTER TABLE teacher_profiles ADD COLUMN employer_entity VARCHAR(40) NULL DEFAULT NULL AFTER employment_status");
  }

  const teacherPostalCols = [
    ["postal_address", "VARCHAR(255) NULL"],
    ["town", "VARCHAR(120) NULL"],
    ["postal_code", "VARCHAR(20) NULL"],
    ["email_address", "VARCHAR(255) NULL"],
    ["passport_photo_path", "VARCHAR(255) NULL"],
    ["gender", "VARCHAR(16) NULL"]
  ];
  for (const [colName, ddl] of teacherPostalCols) {
    // eslint-disable-next-line no-await-in-loop
    const chk = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'teacher_profiles' AND COLUMN_NAME = ?`,
      [colName]
    );
    // eslint-disable-next-line no-await-in-loop
    if (!Number(chk[0]?.total || 0)) {
      await query(`ALTER TABLE teacher_profiles ADD COLUMN ${colName} ${ddl}`);
    }
  }

  const supportPostalCols = [
    ["email_address", "VARCHAR(255) NULL"],
    ["postal_address", "VARCHAR(255) NULL"],
    ["town", "VARCHAR(120) NULL"],
    ["postal_code", "VARCHAR(20) NULL"],
    ["next_of_kin_email", "VARCHAR(255) NULL"],
    ["next_of_kin_mobile", "VARCHAR(60) NULL"],
    ["passport_photo_path", "VARCHAR(255) NULL"],
    ["next_of_kin_relationship", "VARCHAR(100) NULL"]
  ];
  for (const [colName, ddl] of supportPostalCols) {
    // eslint-disable-next-line no-await-in-loop
    const chk = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'non_teaching_staff_profiles' AND COLUMN_NAME = ?`,
      [colName]
    );
    // eslint-disable-next-line no-await-in-loop
    if (!Number(chk[0]?.total || 0)) {
      await query(`ALTER TABLE non_teaching_staff_profiles ADD COLUMN ${colName} ${ddl}`);
    }
  }

  for (const tableName of ["teacher_profiles", "non_teaching_staff_profiles"]) {
    // eslint-disable-next-line no-await-in-loop
    const userIdCol = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'user_id'`,
      [tableName]
    );
    // eslint-disable-next-line no-await-in-loop
    if (!Number(userIdCol[0]?.total || 0)) {
      await query(`ALTER TABLE ${tableName} ADD COLUMN user_id BIGINT NULL`);
      await query(`ALTER TABLE ${tableName} ADD INDEX idx_${tableName}_user (institution_id, user_id)`);
    }
  }

  await query(`
CREATE TABLE IF NOT EXISTS service_provider_profiles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  company_name VARCHAR(255) NULL,
  id_number VARCHAR(120) NULL,
  service_rendered VARCHAR(255) NULL,
  kra_pin VARCHAR(60) NULL,
  bank_name VARCHAR(120) NULL,
  bank_account VARCHAR(120) NULL,
  provider_category VARCHAR(80) NULL,
  postal_address VARCHAR(255) NULL,
  town VARCHAR(120) NULL,
  postal_code VARCHAR(20) NULL,
  phone_number VARCHAR(60) NULL,
  email_address VARCHAR(255) NULL,
  next_of_kin_name VARCHAR(255) NULL,
  next_of_kin_relationship VARCHAR(100) NULL,
  next_of_kin_mobile VARCHAR(60) NULL,
  next_of_kin_email VARCHAR(255) NULL,
  passport_photo_path VARCHAR(255) NULL,
  employment_status VARCHAR(60) NOT NULL DEFAULT 'Active',
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_service_providers_institution (institution_id, full_name),
  CONSTRAINT fk_service_providers_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  const spProfileCols = [
    ["kra_pin", "VARCHAR(60) NULL"],
    ["bank_name", "VARCHAR(120) NULL"],
    ["bank_account", "VARCHAR(120) NULL"],
    ["provider_category", "VARCHAR(80) NULL"]
  ];
  for (const [colName, ddl] of spProfileCols) {
    const chk = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'service_provider_profiles' AND COLUMN_NAME = ?`,
      [colName]
    );
    if (!Number(chk[0]?.total || 0)) {
      await query(`ALTER TABLE service_provider_profiles ADD COLUMN ${colName} ${ddl}`);
    }
  }

  await query(`
CREATE TABLE IF NOT EXISTS teacher_class_assignments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  teacher_user_id BIGINT NOT NULL,
  teacher_key VARCHAR(120) NULL,
  teacher_name VARCHAR(255) NULL,
  grade VARCHAR(60) NOT NULL,
  stream VARCHAR(120) NULL,
  learning_area VARCHAR(255) NULL,
  lesson_type VARCHAR(30) NOT NULL DEFAULT 'Normal',
  day_of_week VARCHAR(20) NULL,
  slot_label VARCHAR(60) NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tca_teacher (teacher_user_id, grade),
  INDEX idx_tca_institution (institution_id),
  INDEX idx_tca_type (institution_id, lesson_type),
  CONSTRAINT fk_tca_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  const tcaCols = [
    ["teacher_key", "VARCHAR(120) NULL"],
    ["teacher_name", "VARCHAR(255) NULL"],
    ["lesson_type", "VARCHAR(30) NOT NULL DEFAULT 'Normal'"],
    ["day_of_week", "VARCHAR(20) NULL"],
    ["slot_label", "VARCHAR(60) NULL"],
    ["start_time", "TIME NULL"],
    ["end_time", "TIME NULL"]
  ];
  for (const [colName, ddl] of tcaCols) {
    const chk = await query(
      `SELECT COUNT(*) AS total FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'teacher_class_assignments' AND COLUMN_NAME = ?`,
      [colName]
    );
    if (!Number(chk[0]?.total || 0)) {
      await query(`ALTER TABLE teacher_class_assignments ADD COLUMN ${colName} ${ddl}`);
    }
  }

  await query(`
CREATE TABLE IF NOT EXISTS institution_timetable_settings (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  lesson_type VARCHAR(30) NOT NULL DEFAULT 'Normal',
  day_start TIME NOT NULL DEFAULT '08:00:00',
  day_end TIME NOT NULL DEFAULT '16:00:00',
  slots_json JSON NULL,
  breaks_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inst_timetable_type (institution_id, lesson_type),
  INDEX idx_inst_timetable (institution_id),
  CONSTRAINT fk_inst_timetable_settings FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS service_provider_tenders (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  category VARCHAR(120) NULL,
  budget DECIMAL(14,2) NULL,
  closing_date DATE NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'draft',
  published_at TIMESTAMP NULL,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_spt_institution_status (institution_id, status, closing_date),
  CONSTRAINT fk_spt_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS service_provider_tender_applications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  tender_id BIGINT NOT NULL,
  provider_id BIGINT NOT NULL,
  company_name VARCHAR(255) NULL,
  bid_amount DECIMAL(14,2) NULL,
  documents_json JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'draft',
  submitted_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_spta_provider (provider_id, status),
  INDEX idx_spta_tender (tender_id, status),
  CONSTRAINT fk_spta_tender FOREIGN KEY (tender_id) REFERENCES service_provider_tenders(id),
  CONSTRAINT fk_spta_provider FOREIGN KEY (provider_id) REFERENCES service_provider_profiles(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS bom_profiles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  id_number VARCHAR(120) NULL,
  postal_address VARCHAR(255) NULL,
  town VARCHAR(120) NULL,
  postal_code VARCHAR(20) NULL,
  phone_number VARCHAR(60) NULL,
  email_address VARCHAR(255) NULL,
  passport_photo_path VARCHAR(255) NULL,
  employment_status VARCHAR(60) NOT NULL DEFAULT 'Active',
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bom_institution (institution_id, full_name),
  CONSTRAINT fk_bom_profiles_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  const bomProfileCols = [
    ["position", "VARCHAR(120) NULL"]
  ];
  for (const [colName, ddl] of bomProfileCols) {
    const chk = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bom_profiles' AND COLUMN_NAME = ?`,
      [colName]
    );
    if (!Number(chk[0]?.total || 0)) {
      await query(`ALTER TABLE bom_profiles ADD COLUMN ${colName} ${ddl}`);
    }
  }

  await query(`
CREATE TABLE IF NOT EXISTS pa_profiles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  id_number VARCHAR(120) NULL,
  position VARCHAR(120) NULL,
  postal_address VARCHAR(255) NULL,
  town VARCHAR(120) NULL,
  postal_code VARCHAR(20) NULL,
  phone_number VARCHAR(60) NULL,
  email_address VARCHAR(255) NULL,
  passport_photo_path VARCHAR(255) NULL,
  employment_status VARCHAR(60) NOT NULL DEFAULT 'Active',
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pa_institution (institution_id, full_name),
  CONSTRAINT fk_pa_profiles_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS sponsor_profiles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  id_number VARCHAR(120) NULL,
  organisation_name VARCHAR(255) NULL,
  postal_address VARCHAR(255) NULL,
  town VARCHAR(120) NULL,
  postal_code VARCHAR(20) NULL,
  phone_number VARCHAR(60) NULL,
  email_address VARCHAR(255) NULL,
  passport_photo_path VARCHAR(255) NULL,
  employment_status VARCHAR(60) NOT NULL DEFAULT 'Active',
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sponsor_institution (institution_id, full_name),
  CONSTRAINT fk_sponsor_profiles_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS institution_streams (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  grade_or_form VARCHAR(60) NULL,
  stream_name VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stream_per_institution (institution_id, grade_or_form, stream_name),
  INDEX idx_stream_institution (institution_id, is_active),
  CONSTRAINT fk_stream_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS teacher_timetable (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  teacher_profile_id BIGINT NOT NULL,
  teacher_name VARCHAR(255) NULL,
  timetable_category VARCHAR(60) NOT NULL DEFAULT 'Normal Lesson',
  term VARCHAR(30) NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  learning_area VARCHAR(120) NULL,
  day_of_week VARCHAR(20) NULL,
  lesson_order INT NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  lessons_per_week INT NULL,
  is_manual_time TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  generated_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_timetable_teacher (institution_id, teacher_profile_id),
  INDEX idx_timetable_day (institution_id, day_of_week, start_time),
  CONSTRAINT fk_timetable_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS staff_lesson_allocations (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  lesson_type VARCHAR(60) NOT NULL DEFAULT 'Normal',
  teacher_key VARCHAR(120) NOT NULL,
  teacher_name VARCHAR(255) NULL,
  teacher_profile_id BIGINT NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  learning_area VARCHAR(120) NULL,
  day_of_week VARCHAR(20) NULL,
  slot_label VARCHAR(60) NULL,
  start_time VARCHAR(10) NULL,
  end_time VARCHAR(10) NULL,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_staff_alloc_inst (institution_id, lesson_type, day_of_week),
  INDEX idx_staff_alloc_teacher (institution_id, teacher_key),
  CONSTRAINT fk_staff_alloc_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS staff_timetable_settings (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  lesson_type VARCHAR(60) NOT NULL DEFAULT 'Normal',
  day_start VARCHAR(10) NULL,
  day_end VARCHAR(10) NULL,
  slots_json JSON NULL,
  updated_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_tt_settings (institution_id, lesson_type),
  CONSTRAINT fk_staff_tt_settings_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS lesson_clock_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  teacher_profile_id BIGINT NULL,
  teacher_timetable_id BIGINT NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  learning_area VARCHAR(120) NULL,
  day_of_week VARCHAR(20) NULL,
  lesson_date DATE NOT NULL,
  scheduled_start TIME NULL,
  scheduled_end TIME NULL,
  event_type ENUM('clock_in','clock_out') NOT NULL,
  event_at DATETIME NOT NULL,
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  device_info VARCHAR(255) NULL,
  recorded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lesson_clock_inst_date (institution_id, lesson_date),
  INDEX idx_lesson_clock_teacher (teacher_profile_id, event_at),
  INDEX idx_lesson_clock_timetable (teacher_timetable_id, lesson_date, event_type),
  CONSTRAINT fk_lesson_clock_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS learner_discipline_records (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  category VARCHAR(160) NOT NULL,
  custom_breach VARCHAR(255) NULL,
  occurred_at DATETIME NULL,
  other_persons_involved VARCHAR(255) NULL,
  action_taken TEXT NULL,
  recorded_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_discipline_institution (institution_id, grade, stream),
  CONSTRAINT fk_discipline_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS learner_assignments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NOT NULL,
  title VARCHAR(255) NOT NULL,
  learning_area VARCHAR(150) NULL,
  assigned_by_user_id BIGINT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'assigned',
  due_date DATE NULL,
  completed_at DATETIME NULL,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_learner_assignments_learner (learner_id, status, due_date),
  CONSTRAINT fk_learner_assignments_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  // Idempotent column additions for rev44 HR leave workflow
  const leaveCols = [
    ["amended_days", "INT NULL"],
    ["approval_comment", "TEXT NULL"],
    ["approved_by_user_id", "VARCHAR(100) NULL"]
  ];
  for (const [colName, ddl] of leaveCols) {
    // eslint-disable-next-line no-await-in-loop
    const chk = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hr_leave_requests' AND COLUMN_NAME = ?`,
      [colName]
    );
    if (!Number(chk[0]?.total || 0)) {
      // eslint-disable-next-line no-await-in-loop
      await query(`ALTER TABLE hr_leave_requests ADD COLUMN ${colName} ${ddl}`);
    }
  }

  await query(`
CREATE TABLE IF NOT EXISTS hr_institutional_letters (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  record_type VARCHAR(120) NOT NULL,
  title VARCHAR(255) NULL,
  target_user_id BIGINT NULL,
  target_staff_name VARCHAR(255) NULL,
  target_staff_category VARCHAR(80) NULL,
  target_id_number VARCHAR(120) NULL,
  target_mobile VARCHAR(60) NULL,
  target_email VARCHAR(255) NULL,
  terms_of_service VARCHAR(80) NULL,
  position_name VARCHAR(200) NULL,
  description TEXT NULL,
  body_text LONGTEXT NULL,
  file_path VARCHAR(255) NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'Draft',
  created_by_user_id VARCHAR(100) NULL,
  issued_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_hr_letters_inst_type (institution_id, record_type),
  INDEX idx_hr_letters_target (institution_id, target_user_id),
  CONSTRAINT fk_hr_letters_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS institutional_registers (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  register_type VARCHAR(160) NOT NULL,
  title VARCHAR(255) NULL,
  description TEXT NULL,
  file_path VARCHAR(255) NULL,
  file_name VARCHAR(255) NULL,
  uploaded_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_registers_inst_type (institution_id, register_type),
  CONSTRAINT fk_registers_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS institution_documents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  module_key VARCHAR(120) NULL,
  submodule_key VARCHAR(120) NULL,
  document_type VARCHAR(120) NOT NULL,
  document_title VARCHAR(255) NOT NULL,
  notes TEXT NULL,
  file_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NULL,
  uploaded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_institution_documents_lookup (institution_id, document_type, module_key),
  CONSTRAINT fk_institution_documents_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS exam_templates (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  template_key VARCHAR(120) NOT NULL,
  template_name VARCHAR(255) NOT NULL,
  version_tag VARCHAR(60) NULL,
  content LONGTEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_templates_lookup (institution_id, template_key, is_active),
  CONSTRAINT fk_exam_templates_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS exam_archives (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  archive_type VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  reference_id BIGINT NULL,
  payload_json JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'ARCHIVED',
  created_by_user_id VARCHAR(100) NULL,
  archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_archives_lookup (institution_id, archive_type, status),
  CONSTRAINT fk_exam_archives_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS exam_module_settings (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  settings_json JSON NULL,
  updated_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_module_settings_inst (institution_id),
  CONSTRAINT fk_exam_module_settings_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS system_security_incidents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  incident_code VARCHAR(60) NOT NULL,
  incident_type VARCHAR(120) NOT NULL DEFAULT 'GENERAL',
  severity VARCHAR(30) NOT NULL DEFAULT 'MEDIUM',
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  affected_module VARCHAR(120) NULL,
  source_channel VARCHAR(80) NULL,
  details_json JSON NULL,
  response_actions TEXT NULL,
  assigned_to_user_id VARCHAR(100) NULL,
  resolution_notes TEXT NULL,
  detected_at DATETIME NOT NULL,
  resolved_at DATETIME NULL,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_security_incident_code (incident_code),
  INDEX idx_security_incident_scope (institution_id, status, severity, detected_at),
  CONSTRAINT fk_security_incident_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS system_module_health_snapshots (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  module_key VARCHAR(120) NOT NULL,
  module_label VARCHAR(180) NULL,
  status VARCHAR(40) NOT NULL,
  total_rows BIGINT NULL,
  metric_payload_json JSON NULL,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_module_health_snapshot_scope (institution_id, module_key, created_at),
  CONSTRAINT fk_module_health_snapshot_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS system_developer_institution_assignments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  developer_user_id BIGINT NOT NULL,
  institution_id BIGINT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_system_dev_institution (developer_user_id, institution_id),
  INDEX idx_system_dev_assign_inst (institution_id, is_active),
  CONSTRAINT fk_system_dev_assign_user FOREIGN KEY (developer_user_id) REFERENCES users(id),
  CONSTRAINT fk_system_dev_assign_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS online_admission_requests (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  applicant_email VARCHAR(255) NULL,
  applicant_phone VARCHAR(80) NULL,
  learner_name VARCHAR(255) NOT NULL,
  learner_type VARCHAR(40) NOT NULL DEFAULT 'NEW',
  grade_or_form VARCHAR(120) NULL,
  stream VARCHAR(120) NULL,
  payload_json JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'PENDING',
  review_comment TEXT NULL,
  reviewed_at DATETIME NULL,
  reviewed_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_online_admission_inst_status (institution_id, status, created_at),
  CONSTRAINT fk_online_admission_inst FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS exam_question_bank (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  grade_or_form VARCHAR(120) NULL,
  learning_area VARCHAR(255) NOT NULL,
  strand VARCHAR(255) NULL,
  sub_strand VARCHAR(255) NULL,
  slo_reference VARCHAR(120) NULL,
  competency_tag VARCHAR(120) NULL,
  bloom_level VARCHAR(40) NULL,
  difficulty VARCHAR(40) NULL,
  question_type VARCHAR(40) NOT NULL DEFAULT 'STRUCTURED',
  stem_text MEDIUMTEXT NOT NULL,
  mcq_json JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'DRAFT',
  source VARCHAR(40) NOT NULL DEFAULT 'MANUAL',
  reviewed_at DATETIME NULL,
  reviewed_by_user_id BIGINT NULL,
  deleted_at DATETIME NULL,
  created_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_exam_question_bank_scope (institution_id, learning_area, grade_or_form, question_type, status),
  CONSTRAINT fk_exam_question_bank_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`);

  const academicExamsTableRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'academic_exams'`
  );
  if (Number(academicExamsTableRows[0]?.total || 0)) {
    const academicExamsTeacherSupplementRows = await query(
      `SELECT COUNT(*) total
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'academic_exams'
         AND COLUMN_NAME = 'teacher_exam_supplement'`
    );
    if (!Number(academicExamsTeacherSupplementRows[0]?.total || 0)) {
      await query(
        `ALTER TABLE academic_exams ADD COLUMN teacher_exam_supplement LONGTEXT NULL AFTER generated_exam_text`
      );
      // eslint-disable-next-line no-console
      console.warn("[IIMS] Added academic_exams.teacher_exam_supplement for learner/teacher exam split.");
    }
    const academicExamsSerialsProcessedRows = await query(
      `SELECT COUNT(*) total
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'academic_exams'
         AND COLUMN_NAME = 'serials_processed_at'`
    );
    if (!Number(academicExamsSerialsProcessedRows[0]?.total || 0)) {
      await query(
        `ALTER TABLE academic_exams ADD COLUMN serials_processed_at DATETIME NULL AFTER teacher_exam_supplement`
      );
      // eslint-disable-next-line no-console
      console.warn("[IIMS] Added academic_exams.serials_processed_at for one-time serial/QR processing per exam.");
    }
  }
}

function mapInstitutionLevelFromLegacyFields(row = {}) {
  const raw = String(row.institution_type || row.category || "").trim().toUpperCase();
  if (!raw) return "";
  if (raw === "P" || raw === "CS" || raw === "PJ" || raw === "JS" || raw === "SS") return raw === "PJ" ? "CS" : raw;
  if (raw.includes("PRIMARY") && raw.includes("JUNIOR")) return "CS";
  if (raw.includes("COMPREHENSIVE")) return "CS";
  if (raw.includes("JUNIOR") && raw.includes("SECONDARY")) return "JS";
  if (raw.includes("SENIOR") && raw.includes("SECONDARY")) return "SS";
  if (raw.includes("PRIMARY") || raw.includes("PRE")) return "P";
  if (raw.includes("JUNIOR")) return "JS";
  if (raw.includes("SENIOR")) return "SS";
  return raw.length <= 3 ? raw : "";
}

async function ensureInstitutionLevelColumn() {
  const columnRows = await query(
    `SELECT COUNT(*) AS total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'institution_level'`
  );
  if (!Number(columnRows[0]?.total || 0)) {
    await query(
      "ALTER TABLE institutions ADD COLUMN institution_level VARCHAR(32) NULL DEFAULT NULL"
    );
    // eslint-disable-next-line no-console
    console.warn("[IIMS] Added institutions.institution_level for portal scoping.");
  }

  const typeColumnRows = await query(
    `SELECT COUNT(*) AS total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'institutions'
       AND COLUMN_NAME = 'institution_type'`
  );
  const hasInstitutionType = Number(typeColumnRows[0]?.total || 0) > 0;
  const selectCols = hasInstitutionType
    ? "id, institution_type, category, institution_level"
    : "id, category, institution_level";
  const rows = await query(
    `SELECT ${selectCols}
     FROM institutions
     WHERE institution_level IS NULL OR TRIM(institution_level) = ''`
  );
  for (const row of rows) {
    const mapped = mapInstitutionLevelFromLegacyFields(row);
    if (!mapped) continue;
    // eslint-disable-next-line no-await-in-loop
    await query("UPDATE institutions SET institution_level = ? WHERE id = ? LIMIT 1", [
      mapped,
      row.id
    ]);
  }
}

async function ensureRev46FinalizeTables() {
  // rev46 (item 27): missing tables for AI logs, admission notifications,
  // admission comments, admission applicant accounts, parent directory cache,
  // institution templates and document upload.
  await query(`
CREATE TABLE IF NOT EXISTS ai_generation_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  requested_by_user_id BIGINT NULL,
  service VARCHAR(80) NOT NULL,
  model VARCHAR(120) NULL,
  endpoint VARCHAR(255) NULL,
  prompt_tokens INT NULL,
  completion_tokens INT NULL,
  total_tokens INT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'OK',
  error_message TEXT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ai_logs_inst_created (institution_id, created_at),
  INDEX idx_ai_logs_status (status, created_at)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS admission_notifications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  request_id BIGINT NULL,
  channel VARCHAR(40) NOT NULL,
  destination VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NULL,
  body TEXT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'QUEUED',
  error_message TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  INDEX idx_admission_notify_request (request_id, channel),
  INDEX idx_admission_notify_inst (institution_id, status)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS admission_comments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  request_id BIGINT NOT NULL,
  institution_id BIGINT NULL,
  author_user_id BIGINT NULL,
  comment_type VARCHAR(40) NOT NULL DEFAULT 'INSTITUTION',
  body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_admission_comments_request (request_id, created_at),
  INDEX idx_admission_comments_inst (institution_id, created_at)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS admission_documents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  request_id BIGINT NULL,
  institution_id BIGINT NULL,
  applicant_user_id BIGINT NULL,
  document_type VARCHAR(80) NOT NULL,
  original_filename VARCHAR(255) NULL,
  stored_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NULL,
  size_bytes INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_admission_docs_request (request_id),
  INDEX idx_admission_docs_applicant (applicant_user_id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS upload_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  token VARCHAR(64) NOT NULL,
  admission_request_id BIGINT NOT NULL,
  institution_id BIGINT NOT NULL,
  expires_at DATETIME NOT NULL,
  used TINYINT(1) NOT NULL DEFAULT 0,
  used_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_upload_token (token),
  INDEX idx_upload_token_lookup (token, used, expires_at),
  INDEX idx_upload_token_request (admission_request_id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS uploads (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  stored_path VARCHAR(500) NOT NULL,
  institution_id BIGINT NULL,
  uploaded_by_user_id BIGINT NULL,
  uploaded_by_ip VARCHAR(45) NULL,
  mime_type VARCHAR(120) NULL,
  original_filename VARCHAR(255) NULL,
  size_bytes INT NULL,
  review_status ENUM('pending','approved','flagged','removed') NOT NULL DEFAULT 'pending',
  source_table VARCHAR(80) NULL,
  source_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME NULL,
  reviewed_by_user_id BIGINT NULL,
  INDEX idx_uploads_path (stored_path(191)),
  INDEX idx_uploads_inst_review (institution_id, review_status),
  INDEX idx_uploads_uploader (uploaded_by_user_id)
)`);

  const { ensureColumn } = require("./db/schemaGuards");
  await ensureColumn("admission_documents", "review_status", "ENUM('pending','approved','flagged','removed') NOT NULL DEFAULT 'pending'");
  await ensureColumn("admission_documents", "uploaded_by_ip", "VARCHAR(45) NULL");
  await ensureColumn("admission_documents", "uploaded_by_user_id", "BIGINT NULL");
  await ensureColumn("learners", "guardian_consent_given", "TINYINT(1) NOT NULL DEFAULT 0");
  await ensureColumn("learners", "guardian_consent_date", "DATETIME NULL");
  await ensureColumn("learners", "guardian_consent_method", "VARCHAR(50) NULL");

  await query(`
CREATE TABLE IF NOT EXISTS data_subject_requests (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  request_type ENUM('access','correction','deletion','portability','objection') NOT NULL,
  requester_name VARCHAR(255) NOT NULL,
  requester_email VARCHAR(150) NOT NULL,
  requester_relationship ENUM('self','parent_guardian','legal_representative') NOT NULL,
  subject_learner_id BIGINT NULL,
  subject_user_id BIGINT NULL,
  institution_id BIGINT NOT NULL,
  status ENUM('received','in_review','fulfilled','rejected') NOT NULL DEFAULT 'received',
  response_notes TEXT NULL,
  received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  due_by DATE NULL,
  due_by_pending TINYINT(1) NOT NULL DEFAULT 1,
  fulfilled_at DATETIME NULL,
  INDEX idx_dsr_institution (institution_id),
  INDEX idx_dsr_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await query(`
CREATE TABLE IF NOT EXISTS content_reports (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  reported_file_path VARCHAR(500) NOT NULL,
  reported_by_user_id BIGINT NULL,
  reporter_ip VARCHAR(45) NULL,
  reason ENUM('illegal_content','harassment','spam','other') NOT NULL,
  details TEXT NULL,
  status ENUM('new','under_review','escalated','resolved','dismissed') NOT NULL DEFAULT 'new',
  institution_id BIGINT NULL,
  source VARCHAR(40) NULL DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  resolved_by BIGINT NULL,
  INDEX idx_content_reports_status (status),
  INDEX idx_content_reports_inst (institution_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await query(`
CREATE TABLE IF NOT EXISTS compliance_certificates (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  cert_type VARCHAR(50) NOT NULL,
  cert_number VARCHAR(100) NULL,
  issued_date DATE NULL,
  expires_date DATE NULL,
  file_path VARCHAR(500) NULL,
  uploaded_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_compliance_cert_type (cert_type),
  INDEX idx_compliance_cert_expires (expires_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  // rev46 (item 29): applicant authentication accounts (separate from staff users).
  await query(`
CREATE TABLE IF NOT EXISTS admission_applicants (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NULL,
  phone VARCHAR(60) NULL,
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  email_verification_token VARCHAR(120) NULL,
  email_verification_expires_at DATETIME NULL,
  password_reset_token VARCHAR(120) NULL,
  password_reset_expires_at DATETIME NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_applicant_email_token (email, email_verification_token),
  INDEX idx_applicant_reset (password_reset_token),
  INDEX idx_admission_applicants_inst (institution_id),
  UNIQUE KEY uq_admission_applicant_inst_email (institution_id, email)
)`);

  // rev46 (approval gate): every action requires an approved module access grant
  // for non-developer users. Defaults are *empty* until HoI/SuperDev approves.
  await query(`
CREATE TABLE IF NOT EXISTS module_access_grants (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  module_key VARCHAR(120) NOT NULL,
  permission_key VARCHAR(60) NOT NULL DEFAULT 'ACCESS',
  approved TINYINT(1) NOT NULL DEFAULT 0,
  approved_by_user_id BIGINT NULL,
  approved_at DATETIME NULL,
  approval_note VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_module_access_grant (institution_id, user_id, module_key, permission_key),
  INDEX idx_module_access_grant_user (user_id, approved)
)`);

  // rev46 (items 23, 24): persistent serial / QR ledger (separate from on-the-fly
  // serial allocator from rev43) so /api/exam/scan can resolve a QR back to its
  // intended exam + learner.
  await query(`
CREATE TABLE IF NOT EXISTS qr_tracking (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  exam_id BIGINT NULL,
  learner_id BIGINT NULL,
  serial VARCHAR(120) NOT NULL,
  qr_payload_json JSON NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  scanned_at DATETIME NULL,
  UNIQUE KEY uq_qr_serial (serial),
  INDEX idx_qr_inst_exam (institution_id, exam_id, status)
)`);

  // rev46 (item 27): canonical learner-exam record table that other ranking /
  // analytics endpoints can re-use.
  await query(`
CREATE TABLE IF NOT EXISTS learner_exam_records (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  exam_id BIGINT NULL,
  learner_id BIGINT NOT NULL,
  serial VARCHAR(120) NULL,
  marks DECIMAL(8,2) NULL,
  percentage DECIMAL(6,2) NULL,
  cbc_grade_band VARCHAR(20) NULL,
  rank_position INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_lex_records_inst_exam (institution_id, exam_id),
  INDEX idx_lex_records_learner (learner_id),
  UNIQUE KEY uq_lex_records_exam_learner (institution_id, exam_id, learner_id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS exam_versions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  exam_id BIGINT NULL,
  exam_title VARCHAR(255) NULL,
  grade_or_form VARCHAR(120) NULL,
  learning_area VARCHAR(255) NULL,
  term VARCHAR(40) NULL,
  year VARCHAR(20) NULL,
  content_hash CHAR(64) NOT NULL,
  bloom_distribution_json JSON NULL,
  difficulty_distribution_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_exam_version_content (institution_id, content_hash),
  INDEX idx_exam_versions_inst_exam (institution_id, exam_id, created_at)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS social_studies_map_templates (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  title VARCHAR(255) NOT NULL,
  scope VARCHAR(40) NOT NULL DEFAULT 'INSTITUTION',
  level VARCHAR(40) NULL,
  geometry_url VARCHAR(500) NULL,
  features_json JSON NULL,
  notes TEXT NULL,
  uploaded_by_user_id BIGINT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_map_templates_inst (institution_id, scope, is_active)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS social_studies_map_questions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  map_template_id BIGINT NULL,
  institution_id BIGINT NULL,
  topic VARCHAR(120) NOT NULL,
  question_text TEXT NOT NULL,
  expected_answer TEXT NULL,
  marks INT NOT NULL DEFAULT 1,
  difficulty VARCHAR(20) NULL,
  source VARCHAR(40) NOT NULL DEFAULT 'MANUAL',
  approved TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_map_q_topic (institution_id, topic, approved)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS ai_settings (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  setting_key VARCHAR(80) NOT NULL,
  setting_value VARCHAR(255) NULL,
  notes VARCHAR(255) NULL,
  updated_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ai_setting (institution_id, setting_key)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS institution_templates (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  template_kind VARCHAR(80) NOT NULL,
  title VARCHAR(255) NULL,
  format VARCHAR(20) NOT NULL DEFAULT 'PDF',
  storage_path VARCHAR(500) NOT NULL,
  version INT NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  uploaded_by_user_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_inst_templates (institution_id, template_kind, is_active)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS sms_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  recipient VARCHAR(40) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'QUEUED',
  provider VARCHAR(60) NULL,
  provider_response JSON NULL,
  error_message TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  INDEX idx_sms_log_recipient (recipient, created_at),
  INDEX idx_sms_log_status (status, created_at)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS system_config (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  config_key VARCHAR(120) NOT NULL,
  config_value TEXT NULL,
  category VARCHAR(60) NOT NULL DEFAULT 'general',
  updated_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_system_config_key (config_key),
  INDEX idx_system_config_category (category)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS document_templates (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  module_key VARCHAR(120) NOT NULL,
  template_type VARCHAR(120) NOT NULL,
  version INT NOT NULL DEFAULT 1,
  file_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  placeholders_json JSON NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  uploaded_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  archived_at TIMESTAMP NULL,
  INDEX idx_doc_templates_lookup (module_key, template_type, is_active),
  INDEX idx_doc_templates_active (is_active, archived_at)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS document_template_versions (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  template_id BIGINT NOT NULL,
  version INT NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NULL,
  placeholders_json JSON NULL,
  snapshot_note VARCHAR(255) NULL,
  created_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_doc_template_versions (template_id, created_at),
  CONSTRAINT fk_doc_template_versions_template FOREIGN KEY (template_id) REFERENCES document_templates(id)
)`);

  await query(`
CREATE TABLE IF NOT EXISTS template_audit_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  template_id BIGINT NULL,
  institution_id BIGINT NULL,
  action VARCHAR(80) NOT NULL,
  actor_user_id BIGINT NULL,
  details_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_template_audit (template_id, created_at),
  INDEX idx_template_audit_action (action, created_at),
  INDEX idx_template_audit_inst (institution_id, created_at)
)`);
}

async function ensureRev120EnterpriseTables() {
  await query(`
CREATE TABLE IF NOT EXISTS otp_verifications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  phone VARCHAR(32) NOT NULL,
  hashed_otp VARCHAR(255) NOT NULL,
  expiry DATETIME NOT NULL,
  verified TINYINT(1) NOT NULL DEFAULT 0,
  attempt_count INT NOT NULL DEFAULT 0,
  request_count INT NOT NULL DEFAULT 1,
  ip_address VARCHAR(64) NULL,
  purpose VARCHAR(32) NOT NULL DEFAULT 'login',
  context_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  used_at DATETIME NULL,
  INDEX idx_otp_phone_purpose (phone, purpose, verified, expiry),
  INDEX idx_otp_created (created_at),
  INDEX idx_otp_ip (ip_address, created_at)
)`).catch(() => {});

  const indexStatements = [
    "ALTER TABLE document_templates ADD INDEX idx_doc_tpl_module_active (module_key, template_type, is_active, archived_at)",
    "ALTER TABLE sms_log ADD INDEX idx_sms_log_created (created_at, status)"
  ];
  for (const sql of indexStatements) {
    // eslint-disable-next-line no-await-in-loop
    await query(sql).catch(() => {});
  }
}

async function ensurePerformanceIndexes() {
  const indexStatements = [
    "ALTER TABLE activity_logs ADD INDEX idx_activity_inst_created (institution_id, created_at)",
    "ALTER TABLE activity_logs ADD INDEX idx_activity_inst_action_id (institution_id, action, id)",
    "ALTER TABLE activity_logs ADD INDEX idx_activity_created_id (created_at, id)",
    "ALTER TABLE learners ADD INDEX idx_learners_inst (institution_id)",
    "ALTER TABLE learners ADD INDEX idx_learners_inst_grade_stream (institution_id, grade, stream)",
    "ALTER TABLE learners ADD INDEX idx_learners_admission (institution_id, admission_number)",
    "ALTER TABLE learners ADD INDEX idx_learners_upi (upi_number)",
    "ALTER TABLE teacher_profiles ADD INDEX idx_teacher_inst (institution_id)",
    "ALTER TABLE teacher_profiles ADD INDEX idx_teacher_inst_status (institution_id, status)",
    "ALTER TABLE teacher_profiles ADD INDEX idx_teacher_tsc (tsc_number)",
    "ALTER TABLE attendance_records ADD INDEX idx_attendance_inst_date (institution_id, attendance_date)",
    "ALTER TABLE attendance_records ADD INDEX idx_attendance_learner_date (learner_id, attendance_date)",
    "ALTER TABLE attendance_records ADD INDEX idx_att_class_date (institution_id, grade, stream, attendance_date)",
    "ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_inst_batch (institution_id, batch_id)",
    "ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_learner_batch (learner_id, batch_id)",
    "ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_la_batch (institution_id, batch_id, learning_area)",
    "ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_grade_batch (institution_id, batch_id, grade)",
    "ALTER TABLE exam_marks_records ADD INDEX idx_exam_marks_entered_by (entered_by, batch_id)",
    "ALTER TABLE exam_entry_authorizations ADD INDEX idx_exam_ea_inst_batch (institution_id, batch_id)",
    "ALTER TABLE exam_entry_authorizations ADD INDEX idx_exam_ea_user_batch (user_id, batch_id)",
    "ALTER TABLE exam_entry_authorizations ADD INDEX idx_exam_ea_window (institution_id, entry_start, entry_end)",
    "ALTER TABLE exam_candidate_registrations ADD INDEX idx_exam_nom_batch_inst (batch_id, institution_id)",
    "ALTER TABLE exam_candidate_registrations ADD INDEX idx_exam_nom_learner_batch (learner_id, batch_id)",
    "ALTER TABLE exam_candidate_registrations ADD INDEX idx_exam_nom_grade (batch_id, grade, stream)",
    "ALTER TABLE exam_batch_numbers ADD INDEX idx_exam_batch_inst (institution_id)",
    "ALTER TABLE exam_batch_numbers ADD INDEX idx_exam_batch_inst_status (institution_id, status)",
    "ALTER TABLE exam_moderation_batches ADD INDEX idx_exam_mod_inst_batch (institution_id, batch_id)",
    "ALTER TABLE users ADD INDEX idx_users_inst_role (institution_id, role)",
    "ALTER TABLE users ADD INDEX idx_users_username (username)",
    "ALTER TABLE finance_fee_payments ADD INDEX idx_fee_payments_inst_date (institution_id, payment_date)",
    "ALTER TABLE finance_fee_payments ADD INDEX idx_fee_payments_learner (learner_id, institution_id)",
    "ALTER TABLE communication_messages ADD INDEX idx_comm_inst_status (institution_id, status)",
    "ALTER TABLE online_admission_requests ADD INDEX idx_admission_inst_status (institution_id, status)",
    "ALTER TABLE otp_verifications ADD INDEX idx_otp_user_expiry (user_id, expiry)",
    "ALTER TABLE exam_candidate_registrations ADD INDEX idx_exam_reg_inst_batch_status (institution_id, batch_id, status)"
  ];
  for (const sql of indexStatements) {
    // eslint-disable-next-line no-await-in-loop
    await query(sql).catch(() => {});
  }
}

async function ensureRev132Indexes() {
  await query(`
CREATE TABLE IF NOT EXISTS curriculum_content (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  grade VARCHAR(40) NOT NULL,
  subject VARCHAR(120) NOT NULL,
  strand VARCHAR(200) NULL,
  sub_strand VARCHAR(200) NULL,
  term VARCHAR(40) NULL,
  file_path VARCHAR(500) NULL,
  file_name VARCHAR(255) NULL,
  version INT NOT NULL DEFAULT 1,
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  created_by BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_curriculum_content_scope (institution_id, grade, subject, status),
  INDEX idx_curriculum_content_status (status, updated_at)
)`).catch(() => {});

  const indexStatements = [
    "ALTER TABLE online_admission_requests ADD INDEX idx_admission_pending (status, institution_id)",
    "ALTER TABLE learners ADD INDEX idx_learners_inst_status (institution_id, status)",
    "ALTER TABLE finance_fee_payments ADD INDEX idx_fee_payments_inst_date (institution_id, payment_date)",
    "ALTER TABLE attendance_records ADD INDEX idx_attendance_inst_date (institution_id, attendance_date)"
  ];
  for (const sql of indexStatements) {
    // eslint-disable-next-line no-await-in-loop
    await query(sql).catch(() => {});
  }
}

const DEFAULT_MISCONDUCT_OFFENCES = [
  { code: "physical-fights", name: "Physical fights", severity: "major", sort: 1 },
  { code: "bullying", name: "Bullying of other learners", severity: "major", sort: 2 },
  { code: "stealing", name: "Stealing", severity: "major", sort: 3 },
  { code: "truancy", name: "Playing truancy", severity: "moderate", sort: 4 },
  { code: "exam-cheating", name: "Cheating in examinations", severity: "major", sort: 5 },
  { code: "abuse-authority", name: "Abusing teachers or other persons in authority", severity: "critical", sort: 6 },
  { code: "defiance", name: "Defiance of lawful instructions", severity: "moderate", sort: 7 },
  { code: "drugs-substance", name: "Drug trafficking or substance abuse", severity: "critical", sort: 8 },
  { code: "bom-indiscipline", name: "Conduct categorized as indiscipline by the Board of Management", severity: "major", sort: 9 },
  { code: "unlawful-demo", name: "Unlawful demonstration", severity: "major", sort: 10 },
  { code: "boycott-classes", name: "Boycott of classes", severity: "moderate", sort: 11 },
  { code: "boycott-meals", name: "Boycott of meals", severity: "moderate", sort: 12 },
  { code: "property-destruction", name: "Destruction of school property", severity: "major", sort: 13 },
  { code: "invasion", name: "Invasion of other institutions, shopping centres or homesteads", severity: "critical", sort: 14 },
  { code: "verbal-abuse", name: "Verbal abuse", severity: "moderate", sort: 15 },
  { code: "prohibited-items", name: "Possession of prohibited items", severity: "moderate", sort: 16 }
];

async function seedDefaultMisconductOffences() {
  for (const item of DEFAULT_MISCONDUCT_OFFENCES) {
    // eslint-disable-next-line no-await-in-loop
    const existing = await query(
      `SELECT id FROM misconduct_offences WHERE institution_id IS NULL AND offence_code = ? LIMIT 1`,
      [item.code]
    );
    if (existing.length) continue;
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO misconduct_offences (institution_id, offence_code, offence_name, severity, sort_order)
       VALUES (NULL, ?, ?, ?, ?)`,
      [item.code, item.name, item.severity, item.sort]
    );
  }
}

const { ensureAuditLogsTable, ensureExamWorkflowTables, ensureExamEnterpriseDepthTables } = require("./db/schemaGuards");

async function ensureExaminationSerialColumn() {
  const columnRows = await query(
    `SELECT COUNT(*) AS total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'academic_exams'
       AND COLUMN_NAME = 'examination_serial'`
  );
  if (!Number(columnRows[0]?.total || 0)) {
    await query(
      "ALTER TABLE academic_exams ADD COLUMN examination_serial VARCHAR(80) NULL AFTER year"
    ).catch(() => {});
    // eslint-disable-next-line no-console
    console.warn("[IIMS] Added academic_exams.examination_serial column.");
  }
}

async function backfillExaminationSerials() {
  const { buildExaminationSerial } = require("./utils/examinationSerial");
  const rows = await query(
    `SELECT e.id, e.institution_id, e.title, e.term, e.year, i.institution_code
     FROM academic_exams e
     INNER JOIN institutions i ON i.id = e.institution_id
     WHERE e.examination_serial IS NULL OR TRIM(e.examination_serial) = ''
     ORDER BY e.id ASC
     LIMIT 5000`
  ).catch(() => []);
  if (!rows.length) return 0;
  let updated = 0;
  for (const row of rows) {
    const title = String(row.title || "").trim();
    const examSession = title.includes(" - ") ? title.split(" - ")[0].trim() : title || "EXM";
    const serial = buildExaminationSerial({
      institutionCode: row.institution_code,
      year: row.year,
      examSession,
      term: row.term
    });
    // eslint-disable-next-line no-await-in-loop
    const result = await query(
      "UPDATE academic_exams SET examination_serial = ? WHERE id = ? AND (examination_serial IS NULL OR TRIM(examination_serial) = '')",
      [serial, row.id]
    ).catch(() => ({ affectedRows: 0 }));
    if (result.affectedRows) updated += 1;
  }
  if (updated) {
    // eslint-disable-next-line no-console
    console.log(`[IIMS] Backfilled examination_serial on ${updated} exam(s).`);
  }
  return updated;
}

async function ensureDemoDataRegistryTable() {
  await query(`
CREATE TABLE IF NOT EXISTS demo_data_registry (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT NOT NULL,
  label VARCHAR(160) NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_demo_entity (entity_type, entity_id),
  INDEX idx_demo_institution (institution_id)
)`).catch(() => {});
}

async function ensureMisconductTrackTables() {
  await query(`
CREATE TABLE IF NOT EXISTS misconduct_offences (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NULL,
  offence_code VARCHAR(80) NOT NULL,
  offence_name VARCHAR(255) NOT NULL,
  severity VARCHAR(40) NOT NULL DEFAULT 'moderate',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_misconduct_offence_inst (institution_id, is_active),
  UNIQUE KEY uq_misconduct_offence_code (institution_id, offence_code)
)`).catch(() => {});

  await query(`
CREATE TABLE IF NOT EXISTS misconduct_incidents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  learner_id BIGINT NULL,
  learner_name VARCHAR(255) NULL,
  grade VARCHAR(60) NULL,
  stream VARCHAR(60) NULL,
  offence_id BIGINT NULL,
  offence_name VARCHAR(255) NOT NULL,
  incident_date DATE NOT NULL,
  incident_time TIME NULL,
  location VARCHAR(255) NULL,
  report_method VARCHAR(160) NULL,
  reported_to VARCHAR(255) NULL,
  investigated TINYINT(1) NOT NULL DEFAULT 0,
  investigation_outcome TEXT NULL,
  action_taken TEXT NULL,
  action_taken_by VARCHAR(255) NULL,
  severity VARCHAR(40) NOT NULL DEFAULT 'moderate',
  status VARCHAR(40) NOT NULL DEFAULT 'open',
  recorded_by_user_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_misconduct_incident_inst_grade (institution_id, grade, stream),
  INDEX idx_misconduct_incident_learner (institution_id, learner_id),
  INDEX idx_misconduct_incident_date (institution_id, incident_date),
  CONSTRAINT fk_misconduct_incident_institution FOREIGN KEY (institution_id) REFERENCES institutions(id)
)`).catch(() => {});

  await seedDefaultMisconductOffences();
}

async function ensureRev121Indexes() {
  const indexStatements = [
    "ALTER TABLE document_templates ADD INDEX idx_doc_tpl_preview (id, version, updated_at)",
    "ALTER TABLE otp_verifications ADD INDEX idx_otp_expiry_verified (expiry, verified)",
    "ALTER TABLE activity_logs ADD INDEX idx_activity_created (created_at)",
    "ALTER TABLE sms_log ADD INDEX idx_sms_log_status_created (status, created_at)"
  ];
  for (const sql of indexStatements) {
    // eslint-disable-next-line no-await-in-loop
    await query(sql).catch(() => {});
  }
}

async function ensureRev119ProductionIndexes() {
  const indexStatements = [
    "ALTER TABLE activity_logs ADD INDEX idx_activity_action_created (action, created_at)",
    "ALTER TABLE activity_logs ADD INDEX idx_activity_user_inst (institution_id, actor_user_id, created_at)",
    "ALTER TABLE activity_logs ADD INDEX idx_activity_inst_id (institution_id, id)",
    "ALTER TABLE users ADD INDEX idx_users_inst_active (institution_id, is_active, role)"
  ];
  for (const sql of indexStatements) {
    // eslint-disable-next-line no-await-in-loop
    await query(sql).catch(() => {});
  }

  await query(`
CREATE TABLE IF NOT EXISTS security_incidents (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  institution_id BIGINT NOT NULL,
  incident_code VARCHAR(60) NOT NULL,
  incident_type VARCHAR(120) NOT NULL DEFAULT 'GENERAL',
  severity VARCHAR(30) NOT NULL DEFAULT 'MEDIUM',
  status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  source_channel VARCHAR(80) NULL,
  details_json JSON NULL,
  detected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  acknowledged_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_security_incidents_status (status, severity, detected_at)
)`).catch(() => {});
}

function applySmsEnvAliases() {
  if (!String(process.env.AT_API_KEY || "").trim() && String(process.env.AFRICASTALKING_API_KEY || "").trim()) {
    process.env.AT_API_KEY = String(process.env.AFRICASTALKING_API_KEY).trim();
  }
  if (!String(process.env.AT_USERNAME || "").trim() && String(process.env.AFRICASTALKING_USERNAME || "").trim()) {
    process.env.AT_USERNAME = String(process.env.AFRICASTALKING_USERNAME).trim();
  }
  if (truthyEnv(process.env.AFRICASTALKING_SANDBOX, false)) {
    process.env.AT_USERNAME = "sandbox";
  }
}

function ensureSmsProviderConfig() {
  const { applySmsEnvNormalization } = require("./services/smsEnvConfig");
  applySmsEnvAliases();
  applySmsEnvNormalization();
  const { validateStartupCredentials, refreshSmsStartupState } = require("./services/smsService");
  refreshSmsStartupState();
  const status = validateStartupCredentials();
  for (const err of status.errors || []) {
    // eslint-disable-next-line no-console
    console.error(`[IIMS] SMS startup error: ${err}`);
  }
  for (const warning of status.warnings || []) {
    if (!(status.errors || []).includes(warning)) {
      // eslint-disable-next-line no-console
      console.warn(`[IIMS] ${warning}`);
    }
  }
  if (status.ready) {
    // eslint-disable-next-line no-console
    console.log(
      `[IIMS] SMS provider ready (${status.sandbox ? "sandbox" : "live"}): Africa's Talking via ${status.provider}`
    );
  } else if (!status.initialized) {
    // eslint-disable-next-line no-console
    console.error("[IIMS] SMS service NOT initialized — fix AT_USERNAME, AT_API_KEY, AT_SENDER_ID in .env");
  }
  return status;
}

function ensureEmailProviderConfig() {
  const { smtpReady, sendgridReady, emailChannelReady, resolveEmailFromConfig } = require("./services/otpService");
  if (emailChannelReady()) {
    const fromCfg = resolveEmailFromConfig();
    const via = smtpReady() ? "SMTP" : "SendGrid";
    // eslint-disable-next-line no-console
    console.log(`[IIMS] Email provider ready (${via}); From=${fromCfg.address}`);
    return { ready: true, via };
  }
  // eslint-disable-next-line no-console
  console.warn(
    "[IIMS] Email OTP disabled: set SMTP_HOST + SMTP_USER + SMTP_PASS (support@theimis.com on Hostinger) or SENDGRID_* in .env"
  );
  return { ready: false };
}

async function start() {
  ensureJwtSecretConfig();
  ensureSmsProviderConfig();
  ensureEmailProviderConfig();
  const redisService = require("./services/redisService");
  const smsService = require("./services/smsService");
  await redisService.initRedis();
  await query("SELECT 1");
  await ensureUserPasswordPolicyColumns();
  await ensureInstitutionLevelColumn();
  const defaultInstitutionId = await ensureDefaultInstitutionAndAdmin();
  await ensureSystemDeveloperAccount(defaultInstitutionId);
  const institutions = await query("SELECT id FROM institutions ORDER BY id ASC");
  for (const row of institutions) {
    // eslint-disable-next-line no-await-in-loop
    const seedResult = await seedJssCoreCurriculumForInstitution(row.id);
    if (!seedResult.skipped && seedResult.insertedMappings) {
      // eslint-disable-next-line no-console
      console.log(
        `[IIMS] JSS curriculum seed: institution ${row.id} — ${seedResult.insertedMappings} mappings, ${seedResult.insertedCurriculumEntries} entries.`
      );
    }
  }
  seedPretechKjseaBankForAllInstitutions()
    .then((count) => {
      if (count > 0) {
        // eslint-disable-next-line no-console
        console.log(`[IIMS] KJSEA Pre-Technical question bank: ${count} new item(s) seeded across institutions.`);
      }
    })
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[IIMS] KJSEA Pre-Technical bank seed skipped:", err.message);
    });
  await purgeLegacyAdministratorAccounts();
  await normalizePrincipalHoi2UserRoles();
  await seedLegacyAdministratorModuleRightsIfRequested();
  try {
    const { seedExistingLeadershipModuleGrants } = require("./services/leadershipModuleGrantService");
    const leadershipSeed = await seedExistingLeadershipModuleGrants();
    if (leadershipSeed.grants_inserted > 0) {
      // eslint-disable-next-line no-console
      console.log(
        `[IIMS] Leadership default module grants: ${leadershipSeed.grants_inserted} row(s) for ${leadershipSeed.users} user(s).`
      );
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] Leadership module grant seed skipped:", err.message);
  }
  await seedInstitutionExaminationStackIfRequested();
  await seedTeacherExaminationStackIfRequested();
  try {
    const { ensureModuleAccessOverrideUniqueIndex } = require("./services/moduleAccessBulkService");
    await ensureModuleAccessOverrideUniqueIndex();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] module access index migration skipped:", err.message);
  }
  if (typeof app.runStartupMaintenance === "function") {
    await app.runStartupMaintenance();
  }
  await ensureRev46FinalizeTables();
  await ensureRev119ProductionIndexes();
  await ensureRev120EnterpriseTables();
  await ensureRev121Indexes();
  await ensureRev132Indexes();
  try {
    const { applyTenantIsolationSchema } = require("../scripts/apply-tenant-isolation-schema");
    await applyTenantIsolationSchema(query);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] tenant isolation schema migration skipped:", err.message);
  }
  await ensurePerformanceIndexes();
  await ensureAuditLogsTable();
  await ensureExamWorkflowTables();
  await ensureExamEnterpriseDepthTables();
  await ensureExaminationSerialColumn();
  await backfillExaminationSerials();
  await ensureDemoDataRegistryTable();
  await ensureMisconductTrackTables();

  const { ensureLoginAttemptsTable } = require("./services/loginAttemptLogger");
  await ensureLoginAttemptsTable().catch((err) => {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] login_attempts schema migration skipped:", err.message);
  });

  const { ensureLeaveRecoveryTables } = require("./services/leaveRecoveryService");
  await ensureLeaveRecoveryTables().catch((err) => {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] leave recovery schema migration skipped:", err.message);
  });

  const { ensureLatcTables } = require("./services/lessonAttendanceComplianceService");
  await ensureLatcTables(query).catch((err) => {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] lesson attendance compliance schema migration skipped:", err.message);
  });

  const { seedDefaultsIfEmpty: seedSystemConfigDefaults } = require("./services/systemConfigService");
  const { seedAllTemplateSamples, refreshExamLayoutTemplateFiles } = require("./services/documentTemplateService");
  await seedSystemConfigDefaults().catch((err) => {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] system_config seed skipped:", err.message);
  });
  const sampleSeed = await seedAllTemplateSamples().catch((err) => {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] template catalog seed skipped:", err.message);
    return { seeded: 0 };
  });
  try {
    const { writeStaticTemplates } = require("./services/examPaperDesignService");
    writeStaticTemplates();
    const refreshed = await refreshExamLayoutTemplateFiles().catch(() => 0);
    if (refreshed) {
      // eslint-disable-next-line no-console
      console.log(`[IIMS] Refreshed ${refreshed} exam layout template file(s).`);
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[IIMS] exam design static templates skipped:", err.message);
  }
  if (sampleSeed?.seeded) {
    // eslint-disable-next-line no-console
    console.log(`[IIMS] Seeded ${sampleSeed.seeded} template sample(s) (exam: ${sampleSeed.exam_layouts || 0}, catalog: ${sampleSeed.catalog || 0}).`);
  }

  let boundPort = PORT;
  let server = null;
  for (let attempt = 0; attempt < MAX_PORT_FALLBACK_ATTEMPTS; attempt++) {
    const candidatePort = PORT + attempt;
    // eslint-disable-next-line no-await-in-loop
    const listenResult = await new Promise((resolve) => {
      const instance = app.listen(candidatePort, HOST);
      instance.once("listening", () => resolve({ ok: true, server: instance, port: candidatePort }));
      instance.once("error", (error) => {
        const retryable = error && ["EADDRINUSE", "EACCES", "EADDRNOTAVAIL"].includes(error.code);
        if (retryable) {
          return resolve({ ok: false, retry: true, port: candidatePort, error });
        }
        return resolve({ ok: false, retry: false, error });
      });
    });

    if (listenResult.ok) {
      server = listenResult.server;
      boundPort = listenResult.port;
      break;
    }
    if (listenResult.retry) {
      if (!IIMS_ALLOW_PORT_FALLBACK) {
        const holderPids = getPortHolderPids(listenResult.port);
        const pidLine = holderPids.length
          ? `  Holding PID(s): ${holderPids.join(", ")}  →  taskkill /F /PID ${holderPids[0]}`
          : `  Find PID: netstat -ano | findstr :${listenResult.port}`;
        const isAccessDenied = listenResult.error?.code === "EACCES";
        const blockedLine = isAccessDenied
          ? `
  Windows blocked binding to :${listenResult.port} (EACCES — often Hyper-V / WSL reserved ports).
  In .env set:  PORT=5080
                IIMS_PORT_FALLBACK=1
  Then run: npm start
  Check reserved ranges (Admin PowerShell): netsh interface ipv4 show excludedportrange protocol=tcp
`
          : "";
        const msg = `
================================================================================
  IIMS: STOP — CANNOT LISTEN ON PORT ${listenResult.port}${isAccessDenied ? " (PERMISSION DENIED)" : " (IN USE)"}
================================================================================
${blockedLine}
${pidLine}

  Quick fix (kills listener on :${listenResult.port}, then starts once):

    npm run restart

  Or enable next free port in .env:  IIMS_PORT_FALLBACK=1

  Manual — free the port then start ONCE:

    Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force
    npm start

  Open ONLY http://localhost:${listenResult.port}/ after a successful start.
  Check: http://localhost:${listenResult.port}/api/build-info

================================================================================
`;
        // eslint-disable-next-line no-console
        console.error(msg);
        process.exit(1);
      }
      const reason =
        listenResult.error?.code === "EACCES"
          ? "blocked by Windows (EACCES)"
          : "in use";
      // eslint-disable-next-line no-console
      console.warn(`[IIMS] Port ${listenResult.port} ${reason}. Trying next port (IIMS_PORT_FALLBACK enabled)...`);
      continue;
    }
    throw listenResult.error;
  }

  if (!server) {
    throw new Error(
      `Unable to bind server. Ports ${PORT}-${PORT + MAX_PORT_FALLBACK_ATTEMPTS - 1} are unavailable.`
    );
  }

  const cwd = process.cwd();
  const idxFp = readPublicIndexFingerprint();
  const dashFp = readPublicDashboardFingerprint();
  const lanUrls = (() => {
    try {
      const nets = require("os").networkInterfaces();
      const urls = [];
      Object.values(nets).forEach((ifaces) => {
        (ifaces || []).forEach((iface) => {
          if (iface && iface.family === "IPv4" && !iface.internal) {
            urls.push(`http://${iface.address}:${boundPort}`);
          }
        });
      });
      return urls;
    } catch (_e) {
      return [];
    }
  })();
  const lanLine = lanUrls.length
    ? `
  On phone/tablet (same Wi-Fi): ${lanUrls.join("  |  ")}
      (Use this LAN address on the phone — NOT "localhost". Allow Node.js through Windows Firewall if blocked.)`
    : "";
  const portShiftNote =
    boundPort !== PORT
      ? `
  [!] Port ${PORT} is in use — this server bound to :${boundPort}.
      Use the URL above. If you still open :${PORT}, you may be hitting a *different* OLD Node process with stale files. Run: Get-Process node | Stop-Process -Force then npm start again.
`
      : "";

  const banner = `
================================================================================
  IIMS SERVER STARTED
  Folder (cwd): ${cwd}
  URL:          http://localhost:${boundPort}${lanLine}
  Release:      ${IIMS_BUILD_STAMP}
  Index UX:     STEP1_IDX_REV=${idxFp.step1_index_rev ?? "?"}, styles.css?v=${idxFp.styles_css_query_v ?? "?"}
  Dashboard UX: ${dashFp.dash_bundle_id ?? "?"} • dashboard.js?v=${dashFp.dashboard_js_query_v ?? "?"} • styles?v=${dashFp.dashboard_styles_css_query_v ?? "?"}
  Check API:    http://localhost:${boundPort}/api/build-info
  Static test:  http://localhost:${boundPort}/build-check.txt
  If Release or the Index UX line looks stale after git pull, stop every Node process and npm start once.
${portShiftNote}================================================================================`;
  // eslint-disable-next-line no-console
  console.log(banner);
  startBackupScheduler();
  const { startSelfHealingScheduler } = require("./services/selfHealingService");
  startSelfHealingScheduler();
  try {
    const { ensureSoftDeleteColumns } = require("./services/softDeleteService");
    ensureSoftDeleteColumns().catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[soft-delete] column ensure skipped:", err?.message || err);
    });
  } catch (softDeleteErr) {
    // eslint-disable-next-line no-console
    console.warn("[soft-delete] service unavailable:", softDeleteErr.message);
  }
  try {
    const { startSecurityScanScheduler } = require("./services/securityScanService");
    const forensicService = require("./services/securityForensicService");
    forensicService.ensureForensicTable().catch(() => {});
    startSecurityScanScheduler(app);
  } catch (scanErr) {
    // eslint-disable-next-line no-console
    console.warn("[security-scan] scheduler not started:", scanErr.message);
  }
  const { startEnterpriseCleanupScheduler } = require("./services/enterpriseCleanupService");
  startEnterpriseCleanupScheduler();
  startLearnerAutoPromotionScheduler();
  try {
    const { startLessonReminderScheduler } = require("./services/lessonReminderService");
    startLessonReminderScheduler(query);
  } catch (lessonReminderSchedulerErr) {
    // eslint-disable-next-line no-console
    console.warn("[lesson-reminder] scheduler not started:", lessonReminderSchedulerErr.message);
  }
  try {
    const { startMarksEntryDeadlineReminderScheduler } = require("./services/examWorkflowPipelineService");
    startMarksEntryDeadlineReminderScheduler(query);
  } catch (marksDeadlineSchedulerErr) {
    // eslint-disable-next-line no-console
    console.warn("[marks-entry-deadline] scheduler not started:", marksDeadlineSchedulerErr.message);
  }
  smsService.startRedisSmsWorker();
  try {
    const { startCommsWorker } = require("./services/comms/commsWorker");
    startCommsWorker(query, Number(process.env.COMMS_WORKER_INTERVAL_MS || 3000));
  } catch (commsWorkerErr) {
    // eslint-disable-next-line no-console
    console.warn("[comms_worker] not started:", commsWorkerErr.message);
  }
  try {
    const { startCsgWorker } = require("./services/csg/csgWorker");
    startCsgWorker(query, Number(process.env.CSG_WORKER_INTERVAL_MS || 2500));
  } catch (csgWorkerErr) {
    // eslint-disable-next-line no-console
    console.warn("[csg_worker] not started:", csgWorkerErr.message);
  }
  try {
    const { startCsgDeviceSync } = require("./services/csg/csgDeviceSyncService");
    startCsgDeviceSync(query, Number(process.env.CSG_DEVICE_SYNC_MS || 30000));
  } catch (csgSyncErr) {
    // eslint-disable-next-line no-console
    console.warn("[csg_device_sync] not started:", csgSyncErr.message);
  }
  const { startThreatMonitorScheduler } = require("./services/threatMonitorService");
  startThreatMonitorScheduler();
  setupGracefulShutdown(server, redisService, smsService);
  keepProcessAlive();
}

function keepProcessAlive() {
  process.on("uncaughtException", (err) => {
    // eslint-disable-next-line no-console
    console.error("[IIMS] uncaughtException (server kept running):", err?.stack || err);
  });
  process.on("unhandledRejection", (reason) => {
    // eslint-disable-next-line no-console
    console.error("[IIMS] unhandledRejection (server kept running):", reason);
  });
  if (process.stdin && typeof process.stdin.resume === "function") {
    process.stdin.resume();
  }
}

function setupGracefulShutdown(httpServer, redisService, smsService) {
  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    // eslint-disable-next-line no-console
    console.log(`[IIMS] ${signal} received — shutting down gracefully…`);
    try {
      const { stopBackupScheduler } = require("./services/backupService");
      stopBackupScheduler();
    } catch (_) {
      /* ignore */
    }
    if (typeof smsService?.stopRedisSmsWorker === "function") {
      smsService.stopRedisSmsWorker();
    }
    try {
      const { stopCommsWorker } = require("./services/comms/commsWorker");
      stopCommsWorker();
    } catch (_) {
      /* ignore */
    }
    try {
      const { stopCsgWorker } = require("./services/csg/csgWorker");
      stopCsgWorker();
    } catch (_) {
      /* ignore */
    }
    try {
      const { stopCsgDeviceSync } = require("./services/csg/csgDeviceSyncService");
      stopCsgDeviceSync();
    } catch (_) {
      /* ignore */
    }
    const forceExitTimer = setTimeout(() => {
      // eslint-disable-next-line no-console
      console.error("[IIMS] Forced shutdown after timeout — active handles may still be open.");
      process.exit(1);
    }, 30000);
    forceExitTimer.unref();
    httpServer.close(async () => {
      try {
        await redisService.close();
      } catch (_) {
        /* ignore */
      }
      try {
        const { pool } = require("./config/db");
        if (pool && typeof pool.end === "function") await pool.end();
      } catch (_) {
        /* ignore */
      }
      clearTimeout(forceExitTimer);
      // eslint-disable-next-line no-console
      console.log("[IIMS] Server closed.");
      process.exit(0);
    });
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server:", error);
  process.exit(1);
});
