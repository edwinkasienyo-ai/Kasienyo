"use strict";

const { query } = require("../config/db");
const { ROLES, MODULE_KEYS } = require("../config/constants");
const {
  isInstitutionAccessManagementRole,
  isInstitutionLeadershipRole
} = require("../config/institutionModulePolicy");

/** Server-side defaults for institution leaders — replaces removed client inflation. */
const LEADERSHIP_DEFAULT_MODULE_KEYS = [
  MODULE_KEYS.ACCESS_CONTROL,
  MODULE_KEYS.SECURITY_AUDIT,
  "security-login-audit",
  MODULE_KEYS.CONTROL_REQUESTS,
  MODULE_KEYS.REGISTRATION,
  MODULE_KEYS.DASHBOARD
];

const LEADERSHIP_ROLES = [
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.DEPUTY_HEAD_OF_INSTITUTION,
  ROLES.ICT_MANAGER,
  ROLES.ADMIN
];

async function grantDefaultModulesForUser(userId, institutionId, role, { createdBy = null } = {}) {
  const uid = Number(userId || 0);
  const iid = Number(institutionId || 0);
  const normalized = String(role || "").trim();
  if (!uid || !iid) return { inserted: 0 };
  if (!isInstitutionLeadershipRole(normalized) && !isInstitutionAccessManagementRole(normalized)) {
    return { inserted: 0, skipped: true };
  }
  let inserted = 0;
  for (const moduleKey of LEADERSHIP_DEFAULT_MODULE_KEYS) {
    // eslint-disable-next-line no-await-in-loop
    const exists = await query(
      `SELECT id FROM module_access_grants
       WHERE user_id = ? AND institution_id = ? AND module_key = ?
         AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
       LIMIT 1`,
      [uid, iid, moduleKey]
    );
    if (exists.length) continue;
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO module_access_grants
        (institution_id, user_id, module_key, permission_key, approved, approval_note)
       VALUES (?, ?, ?, 'ACCESS', 1, 'Leadership default module grant (server-side)')`,
      [iid, uid, moduleKey]
    );
    inserted += 1;
  }
  return { inserted, userId: uid, institutionId: iid, role: normalized };
}

async function seedExistingLeadershipModuleGrants() {
  const rows = await query(
    `SELECT id, institution_id, role FROM users
     WHERE is_active = 1 AND role IN (?, ?, ?, ?, ?)`,
    LEADERSHIP_ROLES
  );
  let total = 0;
  for (const row of rows || []) {
    // eslint-disable-next-line no-await-in-loop
    const result = await grantDefaultModulesForUser(row.id, row.institution_id, row.role);
    total += result.inserted || 0;
  }
  return { users: (rows || []).length, grants_inserted: total };
}

module.exports = {
  LEADERSHIP_DEFAULT_MODULE_KEYS,
  grantDefaultModulesForUser,
  seedExistingLeadershipModuleGrants
};
