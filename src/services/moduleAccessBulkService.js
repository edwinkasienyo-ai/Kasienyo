"use strict";

const { query } = require("../config/db");
const { isInstitutionForbiddenRightsKey } = require("../config/institutionModulePolicy");

const CHUNK_SIZE = 250;

function cleanValue(value) {
  return value == null ? "" : String(value).trim();
}

function parseTruthy(value) {
  if (typeof value === "boolean") return value;
  const normalized = cleanValue(value).toLowerCase();
  return ["1", "true", "yes", "y", "on"].includes(normalized);
}

function normalizePermissionKey(value = "") {
  const key = cleanValue(value).toUpperCase() || "ACCESS";
  return key === "ACCESS" ? "ACCESS" : key;
}

async function ensureModuleAccessOverrideUniqueIndex() {
  const indexRows = await query(
    `SELECT COUNT(*) total
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'user_module_access_overrides'
       AND INDEX_NAME = 'uq_user_module_permission'`
  );
  if (Number(indexRows[0]?.total || 0) > 0) return;

  await query(
    `UPDATE user_module_access_overrides
     SET permission_key = 'ACCESS'
     WHERE permission_key IS NULL OR permission_key = ''`
  );

  await query(
    `DELETE t1
     FROM user_module_access_overrides t1
     INNER JOIN user_module_access_overrides t2
       ON t1.user_id = t2.user_id
      AND t1.module_key = t2.module_key
      AND t1.permission_key = t2.permission_key
      AND t1.id < t2.id`
  );

  await query(
    `ALTER TABLE user_module_access_overrides
     ADD UNIQUE KEY uq_user_module_permission (user_id, module_key, permission_key)`
  ).catch(() => {});
}

function normalizeBulkEntries(entries = [], targetUser = {}) {
  return entries
    .map((item) => ({
      module_key: cleanValue(item?.module_key),
      permission_key: normalizePermissionKey(item?.action_key || item?.permission_key || "ACCESS"),
      can_access: parseTruthy(item?.can_access) ? 1 : 0
    }))
    .filter((item) => item.module_key)
    .filter((item) => {
      if (!item.can_access) return true;
      if (!Number(targetUser?.institution_id || 0)) return true;
      const role = cleanValue(targetUser?.role || "").toUpperCase().replace(/[\s-]+/g, "_");
      const institutionScoped = role && !["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "MOD", "TSC"].includes(role);
      if (!institutionScoped) return true;
      return !isInstitutionForbiddenRightsKey(item.module_key);
    });
}

async function upsertOverrideChunk(connection, chunk, context) {
  if (!chunk.length) return;
  const placeholders = chunk.map(() => "(?,?,?,?,?,?)").join(",");
  const values = [];
  chunk.forEach((entry) => {
    values.push(
      context.institutionId,
      context.userId,
      entry.module_key,
      entry.permission_key,
      entry.can_access,
      context.actorUserId
    );
  });
  await connection.execute(
    `INSERT INTO user_module_access_overrides
      (institution_id, user_id, module_key, permission_key, can_access, created_by_user_id)
     VALUES ${placeholders}
     ON DUPLICATE KEY UPDATE
       can_access = VALUES(can_access),
       created_by_user_id = VALUES(created_by_user_id)`,
    values
  );
}

async function upsertGrantChunk(connection, chunk, context) {
  if (!chunk.length) return;
  const placeholders = chunk.map(() => "(?,?,?,?,1,?,NOW(),?)").join(",");
  const values = [];
  chunk.forEach((entry) => {
    values.push(
      context.institutionId,
      context.userId,
      entry.module_key,
      entry.permission_key,
      context.actorUserId,
      "Bulk authorization save"
    );
  });
  try {
    await connection.execute(
      `INSERT INTO module_access_grants
        (institution_id, user_id, module_key, permission_key, approved, approved_by_user_id, approved_at, approval_note)
       VALUES ${placeholders}
       ON DUPLICATE KEY UPDATE
         approved = VALUES(approved),
         approved_by_user_id = VALUES(approved_by_user_id),
         approved_at = VALUES(approved_at),
         approval_note = VALUES(approval_note)`,
      values
    );
  } catch (_) {
    /* grants table optional on older schemas */
  }
}

async function saveBulkModuleAccessOverrides({ targetUser, actorUserId, entries = [] }) {
  await ensureModuleAccessOverrideUniqueIndex();
  const normalizedEntries = normalizeBulkEntries(entries, targetUser);
  if (!normalizedEntries.length) {
    return { saved: 0 };
  }

  const db = require("../config/db");

  await db.query("SELECT 1");
  const connection = await db.pool.getConnection();
  const context = {
    institutionId: Number(targetUser.institution_id || 0),
    userId: Number(targetUser.id || 0),
    actorUserId: Number(actorUserId || 0) || null
  };

  try {
    await connection.beginTransaction();
    for (let i = 0; i < normalizedEntries.length; i += CHUNK_SIZE) {
      const chunk = normalizedEntries.slice(i, i + CHUNK_SIZE);
      // eslint-disable-next-line no-await-in-loop
      await upsertOverrideChunk(connection, chunk, context);
    }
    const approved = normalizedEntries.filter((entry) => entry.can_access === 1);
    for (let i = 0; i < approved.length; i += CHUNK_SIZE) {
      const chunk = approved.slice(i, i + CHUNK_SIZE);
      // eslint-disable-next-line no-await-in-loop
      await upsertGrantChunk(connection, chunk, context);
    }
    await connection.commit();
    return { saved: normalizedEntries.length };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  ensureModuleAccessOverrideUniqueIndex,
  saveBulkModuleAccessOverrides
};
