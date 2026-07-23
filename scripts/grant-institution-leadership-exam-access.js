"use strict";
/**
 * Grant full examination & academic module keys to institution leadership.
 * Usage:
 *   node scripts/grant-institution-leadership-exam-access.js
 *   node scripts/grant-institution-leadership-exam-access.js --institution 3 --user 46
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");
const { MODULE_KEYS, EXAM_MODULE_ACCESS_KEYS } = require("../src/config/moduleKeys");
const { MANIFEST } = require("../config/exam-academic-module-manifest");
const { isInstitutionForbiddenModuleKey } = require("../src/config/institutionModulePolicy");

const LEADERSHIP_ROLES = new Set([
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ADMIN",
  "SYSTEM_ADMINISTRATOR",
  "ICT_MANAGER"
]);

function parseArgs(argv = []) {
  const out = { institutionId: 0, userId: 0 };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--institution" && argv[i + 1]) out.institutionId = Number(argv[i + 1]);
    if (argv[i] === "--user" && argv[i + 1]) out.userId = Number(argv[i + 1]);
  }
  return out;
}

function buildModuleKeySet() {
  return [
    ...new Set([
      MODULE_KEYS.DASHBOARD,
      MODULE_KEYS.ADMISSION,
      MODULE_KEYS.RECYCLE_BIN,
      "arch-recycle-institution",
      MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY,
      MODULE_KEYS.ATTENDANCE,
      MODULE_KEYS.LAWS,
      MODULE_KEYS.SEARCH,
      MODULE_KEYS.COMMUNICATION_ANNOUNCEMENTS,
      MODULE_KEYS.COMMUNICATION_MESSAGES,
      MODULE_KEYS.FINANCE_FEE_STRUCTURE,
      MODULE_KEYS.FINANCE_FEE_PAYMENTS,
      MODULE_KEYS.MANAGEMENT_TEACHERS,
      MODULE_KEYS.MANAGEMENT_NON_TEACHING,
      ...EXAM_MODULE_ACCESS_KEYS,
      ...(MANIFEST?.examTabs || []),
      ...(MANIFEST?.academicTabs || []),
      "moderation",
      "verification",
      "merit-list",
      "exam-results-hub",
      "result-database",
      "exam-planning-curriculum",
      "exam-planning-curriculum-database",
      "curriculum-management",
      "content-management"
    ])
  ].filter((key) => key && !isInstitutionForbiddenModuleKey(key));
}

async function revokeForbiddenSecurityGrants(c, userId, institutionId) {
  const forbidden = ["access-control", "security-audit", "security-login-audit"];
  for (const moduleKey of forbidden) {
    await c.query(
      `DELETE FROM module_access_grants
       WHERE user_id = ? AND institution_id = ? AND module_key = ?`,
      [userId, institutionId, moduleKey]
    );
    await c.query(
      `UPDATE user_module_access_overrides
       SET can_access = 0
       WHERE user_id = ? AND institution_id = ? AND module_key = ?
         AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')`,
      [userId, institutionId, moduleKey]
    ).catch(() => {});
  }
}

async function grantRow(c, { institutionId, userId, moduleKey }) {
  await c.query(
    `INSERT INTO module_access_grants
      (institution_id, user_id, module_key, permission_key, approved, approved_at, approval_note)
     VALUES (?, ?, ?, 'ACCESS', 1, NOW(), 'Leadership full exam/academic access')
     ON DUPLICATE KEY UPDATE approved = 1, approved_at = NOW()`,
    [institutionId, userId, moduleKey]
  );
  const [existing] = await c.query(
    `SELECT id FROM user_module_access_overrides
     WHERE user_id = ? AND institution_id = ? AND module_key = ?
       AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
     LIMIT 1`,
    [userId, institutionId, moduleKey]
  );
  if (!existing.length) {
    await c.query(
      `INSERT INTO user_module_access_overrides
        (institution_id, user_id, module_key, permission_key, can_access, created_by_user_id)
       VALUES (?, ?, ?, 'ACCESS', 1, NULL)`,
      [institutionId, userId, moduleKey]
    );
  } else {
    await c.query(`UPDATE user_module_access_overrides SET can_access = 1 WHERE id = ?`, [existing[0].id]);
  }
}

(async () => {
  const args = parseArgs(process.argv.slice(2));
  const moduleKeys = buildModuleKeySet();
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  let userSql = `SELECT id, institution_id, role, username, full_name
     FROM users
     WHERE institution_id IS NOT NULL`;
  const userParams = [];
  if (args.institutionId) {
    userSql += ` AND institution_id = ?`;
    userParams.push(args.institutionId);
  }
  if (args.userId) {
    userSql += ` AND id = ?`;
    userParams.push(args.userId);
  } else {
    userSql += ` AND role IN (?,?,?,?,?,?)`;
    userParams.push(...LEADERSHIP_ROLES);
  }

  const [users] = await c.query(userSql, userParams);
  let grantOps = 0;
  for (const user of users) {
    const role = String(user.role || "").toUpperCase().replace(/[\s-]+/g, "_");
    if (!args.userId && !LEADERSHIP_ROLES.has(role)) continue;
    await revokeForbiddenSecurityGrants(c, user.id, user.institution_id);
    for (const moduleKey of moduleKeys) {
      await grantRow(c, {
        institutionId: user.institution_id,
        userId: user.id,
        moduleKey
      });
      grantOps += 1;
    }
  }

  const targetUser = users.find((u) => Number(u.id) === 46) || users[0];
  let johnModules = [];
  if (targetUser) {
    const [rows] = await c.query(
      `SELECT DISTINCT module_key FROM module_access_grants
       WHERE user_id = ? AND institution_id = ? AND approved = 1
       ORDER BY module_key`,
      [targetUser.id, targetUser.institution_id]
    );
    johnModules = rows.map((r) => r.module_key);
  }

  console.log(
    JSON.stringify(
      {
        usersUpdated: users.length,
        moduleKeys: moduleKeys.length,
        grantOps,
        sampleUser: targetUser
          ? {
              id: targetUser.id,
              username: targetUser.username,
              role: targetUser.role,
              institution_id: targetUser.institution_id,
              granted_modules: johnModules
            }
          : null
      },
      null,
      2
    )
  );
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
