"use strict";

const { query } = require("../config/db");

const GRANTABLE_MODULES = [
  { key: "laws", label: "Laws / Regulations / Policies", read_only: true },
  { key: "content-management", label: "Circulars & School Rules", read_only: true },
  { key: "assignments-hub", label: "Assignments & Learning Resources", read_only: true },
  { key: "learner-materials", label: "Learning Resources / Digital Library", read_only: true },
  { key: "communication-messages", label: "Messages & Announcements", read_only: true },
  { key: "parents-results", label: "Results (Parent view)", read_only: true }
];

const GRANT_AUTHOR_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "DEPUTY_HEAD_OF_INSTITUTION"
]);

const PORTAL_ROLES = new Set(["PARENT", "GUARDIAN", "LEARNER"]);

async function ensurePortalModuleGrantsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS portal_module_grants (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      user_id BIGINT UNSIGNED NOT NULL,
      module_key VARCHAR(120) NOT NULL,
      read_only TINYINT(1) NOT NULL DEFAULT 1,
      granted_by_user_id BIGINT UNSIGNED NULL,
      granted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      revoked_at DATETIME NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      UNIQUE KEY uq_portal_grant (institution_id, user_id, module_key),
      KEY idx_portal_grant_user (user_id, is_active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function canGrantPortalAccess(role) {
  return GRANT_AUTHOR_ROLES.has(String(role || "").trim().toUpperCase());
}

function isPortalRestrictedRole(role) {
  return PORTAL_ROLES.has(String(role || "").trim().toUpperCase());
}

async function listGrantsForUser(userId, institutionId = null) {
  await ensurePortalModuleGrantsTable();
  const rows = await query(
    `SELECT id, institution_id, user_id, module_key, read_only, granted_at, is_active
     FROM portal_module_grants
     WHERE user_id = ? AND is_active = 1
       ${institutionId ? "AND institution_id = ?" : ""}
     ORDER BY module_key ASC`,
    institutionId ? [userId, institutionId] : [userId]
  );
  return rows;
}

async function listGrantableModules() {
  return GRANTABLE_MODULES.slice();
}

async function grantModuleAccess({ institutionId, userId, moduleKey, readOnly = true, grantedBy }) {
  await ensurePortalModuleGrantsTable();
  const mod = String(moduleKey || "").trim();
  if (!GRANTABLE_MODULES.some((m) => m.key === mod)) {
    throw new Error(`Module "${mod}" cannot be granted to parents/learners.`);
  }
  await query(
    `INSERT INTO portal_module_grants
      (institution_id, user_id, module_key, read_only, granted_by_user_id, is_active, revoked_at)
     VALUES (?, ?, ?, ?, ?, 1, NULL)
     ON DUPLICATE KEY UPDATE
       read_only = VALUES(read_only),
       granted_by_user_id = VALUES(granted_by_user_id),
       granted_at = CURRENT_TIMESTAMP,
       is_active = 1,
       revoked_at = NULL`,
    [institutionId, userId, mod, readOnly ? 1 : 0, grantedBy?.id || null]
  );
  return { module_key: mod, read_only: Boolean(readOnly) };
}

async function revokeModuleAccess({ institutionId, userId, moduleKey }) {
  await ensurePortalModuleGrantsTable();
  await query(
    `UPDATE portal_module_grants SET is_active = 0, revoked_at = NOW()
     WHERE institution_id = ? AND user_id = ? AND module_key = ?`,
    [institutionId, userId, moduleKey]
  );
}

async function userHasModuleGrant(userId, moduleKey, institutionId = null) {
  await ensurePortalModuleGrantsTable();
  const rows = await query(
    `SELECT id, read_only FROM portal_module_grants
     WHERE user_id = ? AND module_key = ? AND is_active = 1
       ${institutionId ? "AND institution_id = ?" : ""}
     LIMIT 1`,
    institutionId ? [userId, moduleKey, institutionId] : [userId, moduleKey]
  );
  return rows[0] || null;
}

module.exports = {
  GRANTABLE_MODULES,
  GRANT_AUTHOR_ROLES,
  PORTAL_ROLES,
  ensurePortalModuleGrantsTable,
  canGrantPortalAccess,
  isPortalRestrictedRole,
  listGrantsForUser,
  listGrantableModules,
  grantModuleAccess,
  revokeModuleAccess,
  userHasModuleGrant
};
