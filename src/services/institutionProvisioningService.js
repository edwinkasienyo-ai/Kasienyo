"use strict";

const { MODULE_KEYS, EXAM_MODULE_ACCESS_KEYS } = require("../config/moduleKeys");
const { ROLES } = require("../config/constants");
const { isInstitutionForbiddenModuleKey } = require("../config/institutionModulePolicy");
const { MANIFEST } = require("../../config/exam-academic-module-manifest");

const EXAM_ACADEMIC_TAB_KEYS = [
  ...new Set([
    ...(MANIFEST?.examTabs || []),
    ...(MANIFEST?.academicTabs || []),
    ...EXAM_MODULE_ACCESS_KEYS,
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
];

const NEW_INSTITUTION_PORTAL_MODULES = [
  MODULE_KEYS.DASHBOARD,
  MODULE_KEYS.ADMISSION,
  MODULE_KEYS.RECYCLE_BIN,
  "arch-recycle-institution",
  MODULE_KEYS.INSTITUTIONS_USERS_REGISTRY,
  MODULE_KEYS.ATTENDANCE,
  MODULE_KEYS.ACADEMIC_EXAMS,
  MODULE_KEYS.ACADEMIC_MARKS,
  MODULE_KEYS.CBC_CURRICULUM_EDITOR,
  ...EXAM_ACADEMIC_TAB_KEYS,
  MODULE_KEYS.MANAGEMENT_TEACHERS,
  MODULE_KEYS.MANAGEMENT_NON_TEACHING,
  MODULE_KEYS.FINANCE_FEE_STRUCTURE,
  MODULE_KEYS.FINANCE_FEE_PAYMENTS,
  MODULE_KEYS.COMMUNICATION_ANNOUNCEMENTS,
  MODULE_KEYS.COMMUNICATION_MESSAGES,
  MODULE_KEYS.LAWS,
  MODULE_KEYS.SEARCH,
  MODULE_KEYS.INSTITUTION_LETTERHEAD_UPLOAD,
  MODULE_KEYS.INSTITUTION_PROFILE_SETTINGS,
  MODULE_KEYS.DOCUMENT_TEMPLATES,
  MODULE_KEYS.ADMISSION_REGISTER,
  MODULE_KEYS.ADMISSION_FORM,
  MODULE_KEYS.ADMISSION_LETTER
];

const INSTITUTION_PROFILE_MODULE_KEYS = [
  MODULE_KEYS.INSTITUTION_PROFILE_SETTINGS,
  MODULE_KEYS.INSTITUTION_LETTERHEAD_UPLOAD,
  MODULE_KEYS.DOCUMENT_TEMPLATES,
  MODULE_KEYS.LAWS
];

const LEADERSHIP_GRANT_ROLES = new Set([
  ROLES.ADMIN,
  ROLES.HEAD_OF_INSTITUTION,
  ROLES.HEAD_OF_INSTITUTION_2,
  ROLES.DEPUTY_HEAD_OF_INSTITUTION,
  ROLES.SYSTEM_ADMINISTRATOR,
  ROLES.ICT_MANAGER
]);

function cleanValue(value) {
  return value == null ? "" : String(value).trim();
}

function normalizeRole(role = "") {
  return cleanValue(role).toUpperCase().replace(/[\s-]+/g, "_");
}

function portalModulesForRole(role = "") {
  const normalized = normalizeRole(role);
  if (![
    ROLES.ADMIN,
    ROLES.HEAD_OF_INSTITUTION,
    ROLES.HEAD_OF_INSTITUTION_2,
    ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    ROLES.SYSTEM_ADMINISTRATOR,
    ROLES.ICT_MANAGER
  ].includes(normalized)) {
    return [];
  }
  return NEW_INSTITUTION_PORTAL_MODULES.filter((moduleKey) => !isInstitutionForbiddenModuleKey(moduleKey));
}

async function grantModuleAccessRow(query, { institutionId, userId, moduleKey, createdByUserId = null }) {
  const existing = await query(
    `SELECT id FROM user_module_access_overrides
     WHERE user_id = ? AND institution_id = ? AND module_key = ?
       AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
     LIMIT 1`,
    [userId, institutionId, moduleKey]
  );
  if (!existing.length) {
    await query(
      `INSERT INTO user_module_access_overrides
        (institution_id, user_id, module_key, permission_key, can_access, created_by_user_id)
       VALUES (?, ?, ?, 'ACCESS', 1, ?)`,
      [institutionId, userId, moduleKey, createdByUserId]
    );
  } else {
    await query(
      `UPDATE user_module_access_overrides
       SET can_access = 1
       WHERE id = ?`,
      [existing[0].id]
    );
  }

  try {
    const grantExists = await query(
      `SELECT id FROM module_access_grants
       WHERE user_id = ? AND institution_id = ? AND module_key = ?
         AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')
       LIMIT 1`,
      [userId, institutionId, moduleKey]
    );
    if (!grantExists.length) {
      await query(
        `INSERT INTO module_access_grants
          (institution_id, user_id, module_key, permission_key, approved, approved_by_user_id, approved_at, approval_note)
         VALUES (?, ?, ?, 'ACCESS', 1, ?, NOW(), ?)`,
        [
          institutionId,
          userId,
          moduleKey,
          createdByUserId,
          "Auto-provisioned on institution registration"
        ]
      );
    } else {
      await query(
        `UPDATE module_access_grants
         SET approved = 1, approved_at = NOW()
         WHERE id = ?`,
        [grantExists[0].id]
      );
    }
  } catch (_) {
    /* module_access_grants may not exist on older schemas */
  }
}

async function provisionInstitutionPortalDefaults(query, options = {}) {
  const institutionId = Number(options.institutionId || 0);
  const userId = Number(options.userId || 0);
  const role = normalizeRole(options.role || "");
  const createdByUserId = Number(options.createdByUserId || 0) || null;
  if (!institutionId || !userId) {
    return { granted: 0, modules: [] };
  }

  const modules = portalModulesForRole(role);
  if (!modules.length) {
    return { granted: 0, modules: [] };
  }

  let granted = 0;
  for (const moduleKey of modules) {
    // eslint-disable-next-line no-await-in-loop
    await grantModuleAccessRow(query, { institutionId, userId, moduleKey, createdByUserId });
    granted += 1;
  }
  return { granted, modules };
}

async function ensureInstitutionProfileModuleGrants(query, options = {}) {
  const institutionId = Number(options.institutionId || 0);
  if (!institutionId) return { granted: 0, users: 0, modules: [] };
  const createdByUserId = Number(options.createdByUserId || 0) || null;
  const moduleKeys = INSTITUTION_PROFILE_MODULE_KEYS.filter((key) => !isInstitutionForbiddenModuleKey(key));
  let users = Array.isArray(options.users) ? options.users : [];
  if (!users.length) {
    users = await query(
      `SELECT id, role FROM users
       WHERE institution_id = ?
         AND is_active = 1
         AND (is_suspended = 0 OR is_suspended IS NULL)`,
      [institutionId]
    );
  }
  let granted = 0;
  let matchedUsers = 0;
  for (const user of users) {
    const role = normalizeRole(user.role);
    if (!LEADERSHIP_GRANT_ROLES.has(role)) continue;
    matchedUsers += 1;
    for (const moduleKey of moduleKeys) {
      // eslint-disable-next-line no-await-in-loop
      await grantModuleAccessRow(query, {
        institutionId,
        userId: Number(user.id),
        moduleKey,
        createdByUserId
      });
      granted += 1;
    }
  }
  return { granted, users: matchedUsers, modules: moduleKeys };
}

async function ensureInstitutionRecycleBinAccess(query, options = {}) {
  const institutionId = Number(options.institutionId || 0);
  if (!institutionId) return { updated: 0 };
  const admins = await query(
    `SELECT id, role
     FROM users
     WHERE institution_id = ?
       AND is_active = 1
       AND role IN (?, ?, ?, ?, ?)`,
    [
      institutionId,
      ROLES.ADMIN,
      ROLES.HEAD_OF_INSTITUTION,
      ROLES.HEAD_OF_INSTITUTION_2,
      ROLES.SYSTEM_ADMINISTRATOR,
      ROLES.ICT_MANAGER
    ]
  );
  let updated = 0;
  for (const admin of admins) {
    // eslint-disable-next-line no-await-in-loop
    const result = await provisionInstitutionPortalDefaults(query, {
      institutionId,
      userId: admin.id,
      role: admin.role,
      createdByUserId: options.createdByUserId || null
    });
    updated += result.granted;
  }
  return { updated };
}

module.exports = {
  NEW_INSTITUTION_PORTAL_MODULES,
  INSTITUTION_PROFILE_MODULE_KEYS,
  provisionInstitutionPortalDefaults,
  ensureInstitutionProfileModuleGrants,
  ensureInstitutionRecycleBinAccess,
  portalModulesForRole,
  grantModuleAccessRow
};
