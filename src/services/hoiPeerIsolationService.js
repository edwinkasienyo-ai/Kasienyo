"use strict";

/**
 * Dual Principal / HOI peer isolation policy:
 * - User search & directory lists: HOI slot 1 and slot 2 never see each other.
 * - Security audit logs: peer HOI activity hidden from each other (SSD sees all).
 * - Recycle bin: each HOI sees own deletes + non-peer deletes, not peer HOI deletes.
 * - Operational data changes by either HOI remain visible to all institution users via normal records.
 */

const { ROLES } = require("../config/constants");

const HOI_SLOT_1_ROLES = new Set([ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN]);
const HOI_SLOT_2_ROLES = new Set([ROLES.HEAD_OF_INSTITUTION_2]);

function normalizeRoleKey(role = "") {
  let base = String(role || "")
    .trim()
    .toUpperCase()
    .replace(/[\s/]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  const aliases = {
    HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL_HOI_2: ROLES.HEAD_OF_INSTITUTION_2,
    PRINCIPAL: ROLES.HEAD_OF_INSTITUTION,
    HOI: ROLES.HEAD_OF_INSTITUTION,
    D_PRINCIPAL: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    D_PRINCIPAL_HOI: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    DEPUTY_PRINCIPAL: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    DEPUTY_PRINCIPAL_HOI: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    DEPUTY_HOI: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    D_HOI: ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    ADMINISTRATOR: ROLES.ADMIN
  };
  if (aliases[base]) return aliases[base];
  return base;
}

function isHoiSlot1Role(role = "") {
  return HOI_SLOT_1_ROLES.has(normalizeRoleKey(role));
}

function isHoiSlot2Role(role = "") {
  return HOI_SLOT_2_ROLES.has(normalizeRoleKey(role));
}

function isAnyPrincipalHoiRole(role = "") {
  return isHoiSlot1Role(role) || isHoiSlot2Role(role);
}

function getPeerHoiRoleKeysForActor(actorRole = "") {
  if (isHoiSlot1Role(actorRole)) return [ROLES.HEAD_OF_INSTITUTION_2];
  if (isHoiSlot2Role(actorRole)) return [ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN];
  return [];
}

function roleMatchesEnforcement(userRole, allowedRoles = []) {
  const normalized = normalizeRoleKey(userRole);
  if (!normalized || !Array.isArray(allowedRoles) || !allowedRoles.length) return false;
  if (allowedRoles.some((role) => normalizeRoleKey(role) === normalized)) return true;
  if (
    normalized === ROLES.HEAD_OF_INSTITUTION_2 &&
    allowedRoles.some((role) => [ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN].includes(normalizeRoleKey(role)))
  ) {
    return true;
  }
  if (
    [ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN].includes(normalized) &&
    allowedRoles.some((role) => normalizeRoleKey(role) === ROLES.HEAD_OF_INSTITUTION_2)
  ) {
    return true;
  }
  return false;
}

async function getPeerHoiUserIds(query, institutionId, currentUserId, actorRole) {
  const peerRoles = getPeerHoiRoleKeysForActor(actorRole);
  if (!peerRoles.length || !institutionId || typeof query !== "function") return [];
  const placeholders = peerRoles.map(() => "?").join(", ");
  const rows = await query(
    `SELECT id
     FROM users
     WHERE institution_id = ?
       AND is_active = 1
       AND role IN (${placeholders})
       AND id <> ?`,
    [Number(institutionId), ...peerRoles, Number(currentUserId || 0)]
  );
  return rows.map((row) => Number(row.id)).filter(Boolean);
}

function excludePeerHoiUsers(rows = [], peerIds = []) {
  if (!peerIds.length) return rows;
  const hidden = new Set(peerIds);
  return (Array.isArray(rows) ? rows : []).filter((row) => !hidden.has(Number(row.id || row.user_id || 0)));
}

function excludePeerHoiActivityLogs(rows = [], peerIds = []) {
  if (!peerIds.length) return rows;
  const hidden = new Set(peerIds);
  return (Array.isArray(rows) ? rows : []).filter((row) => !hidden.has(Number(row.actor_user_id || 0)));
}

function buildPeerHoiHiddenRolesForDeleter(deletedByRole = "") {
  if (isHoiSlot1Role(deletedByRole)) {
    return [ROLES.HEAD_OF_INSTITUTION_2];
  }
  if (isHoiSlot2Role(deletedByRole)) {
    return [ROLES.HEAD_OF_INSTITUTION, ROLES.ADMIN];
  }
  return [];
}

function excludePeerHoiRecycleItems(rows = [], peerIds = [], currentUserId = 0) {
  if (!peerIds.length) return rows;
  const hiddenDeleters = new Set(peerIds);
  const selfId = Number(currentUserId || 0);
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const deleterId = Number(row.deleted_by_user_id || 0);
    if (selfId && deleterId === selfId) return true;
    return !hiddenDeleters.has(deleterId);
  });
}

function isSuperSystemDeveloperActor(role = "") {
  return normalizeRoleKey(role) === ROLES.SUPER_SYSTEM_DEVELOPER;
}

module.exports = {
  HOI_SLOT_1_ROLES,
  HOI_SLOT_2_ROLES,
  isHoiSlot1Role,
  isHoiSlot2Role,
  isAnyPrincipalHoiRole,
  getPeerHoiRoleKeysForActor,
  roleMatchesEnforcement,
  getPeerHoiUserIds,
  excludePeerHoiUsers,
  excludePeerHoiActivityLogs,
  buildPeerHoiHiddenRolesForDeleter,
  excludePeerHoiRecycleItems,
  isSuperSystemDeveloperActor
};
