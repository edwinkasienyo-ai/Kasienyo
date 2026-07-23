"use strict";

const dayjs = require("dayjs");
const {
  INSTITUTION_RECYCLE_RETENTION_YEARS,
  ENTERPRISE_RECYCLE_RETENTION_YEARS,
  ALLOW_RECYCLE_PHYSICAL_PURGE
} = require("../config/dataRetentionPolicy");
const { ROLES } = require("../config/constants");

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

function parseJson(value) {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return {};
  }
}

function parseHiddenRoles(value) {
  const parsed = parseJson(value);
  return Array.isArray(parsed) ? parsed.map((item) => cleanValue(item).toUpperCase().replace(/[\s-]+/g, "_")) : [];
}

function isDeveloperRole(role = "") {
  const normalized = cleanValue(role).toUpperCase().replace(/[\s-]+/g, "_");
  return normalized === ROLES.SUPER_SYSTEM_DEVELOPER || normalized === ROLES.SYSTEM_DEVELOPER;
}

function recycleRowWithinInstitutionRetention(row) {
  const deletedAt = row?.deleted_at ? dayjs(row.deleted_at) : null;
  if (!deletedAt || !deletedAt.isValid()) return true;
  return dayjs().diff(deletedAt, "year", true) <= INSTITUTION_RECYCLE_RETENTION_YEARS;
}

function recycleRowWithinEnterpriseRetention(row) {
  const deletedAt = row?.deleted_at ? dayjs(row.deleted_at) : null;
  if (!deletedAt || !deletedAt.isValid()) return true;
  return dayjs().diff(deletedAt, "year", true) <= ENTERPRISE_RECYCLE_RETENTION_YEARS;
}

async function applyRecycleRetentionPolicy(query) {
  if (ALLOW_RECYCLE_PHYSICAL_PURGE) return { mode: "legacy_physical_purge_enabled" };
  await query(
    `UPDATE recycle_bin_items
     SET hidden_for_roles_json = JSON_ARRAY('ADMIN', 'HEAD_OF_INSTITUTION', 'ICT_MANAGER', 'DEPUTY_HEAD_OF_INSTITUTION', 'SYSTEM_ADMINISTRATOR')
     WHERE status = 'TRASHED'
       AND deleted_at <= DATE_SUB(NOW(), INTERVAL ? YEAR)
       AND (hidden_for_roles_json IS NULL OR JSON_LENGTH(hidden_for_roles_json) = 0)`,
    [INSTITUTION_RECYCLE_RETENTION_YEARS]
  ).catch(() => {});
  await query(
    `UPDATE recycle_bin_items
     SET status = 'ARCHIVED_RETAINED'
     WHERE deleted_at <= DATE_SUB(NOW(), INTERVAL ? YEAR)
       AND status IN ('TRASHED', 'DELETED')`,
    [ENTERPRISE_RECYCLE_RETENTION_YEARS]
  ).catch(() => {});
  return {
    mode: "retain_only",
    institution_retention_years: INSTITUTION_RECYCLE_RETENTION_YEARS,
    enterprise_retention_years: ENTERPRISE_RECYCLE_RETENTION_YEARS
  };
}

const RECYCLE_BACKFILL_DELETE_ACTIONS = new Set([
  "DELETE",
  "DELETE_USER",
  "DELETE_INSTITUTION",
  "DELETE_STREAM",
  "DELETE_AGREEMENT_TEMPLATE",
  "DELETE_INSTITUTION_DOCUMENT",
  "DELETE_CBC_CURRICULUM_ENTRY",
  "DELETE_CBC_CBE_MATERIAL",
  "DELETE_EXAM_TEMPLATE",
  "DELETE_LESSON_ALLOCATION",
  "DELETE_SYSTEM_DEVELOPER_INSTITUTION_ASSIGNMENT",
  "ARCHIVE_EXAM_ITEM"
]);

function isRecycleBackfillDeleteAction(action = "") {
  const normalized = cleanValue(action).toUpperCase();
  if (!normalized) return false;
  if (normalized.includes("PASSWORD_MISMATCH")) return false;
  if (RECYCLE_BACKFILL_DELETE_ACTIONS.has(normalized)) return true;
  if (normalized.startsWith("DELETE_")) return true;
  if (normalized.startsWith("ARCHIVE_")) return true;
  return normalized.includes("DELETE");
}

function resolveBackfillInstitutionId(log, fallbackInstitutionId = 0) {
  const direct = Number(log?.institution_id || 0);
  if (direct) return direct;
  const details = parseJson(log?.details_json);
  const fromDetails = Number(details?.institution_id || details?.target_institution_id || 0);
  if (fromDetails) return fromDetails;
  return Number(fallbackInstitutionId || 0) || null;
}

async function backfillRecycleBinFromDeleteLogs(query, archiveRecycleBinItem, options = {}) {
  const institutionId = Number(options.institutionId || 0);
  if (!institutionId) return { inserted: 0 };

  const logs = await query(
    `SELECT a.id, a.institution_id, a.actor_user_id, a.actor_role, a.action, a.entity_name, a.entity_id,
            a.details_json, a.created_at,
            u.username AS actor_username, u.full_name AS actor_full_name
     FROM activity_logs a
     LEFT JOIN users u ON u.id = a.actor_user_id
     WHERE a.institution_id = ?
       AND a.entity_name IS NOT NULL
       AND a.entity_name <> ''
       AND (
         a.action = 'DELETE'
         OR a.action LIKE 'DELETE\\_%' ESCAPE '\\\\'
         OR a.action LIKE 'ARCHIVE\\_%' ESCAPE '\\\\'
         OR a.action LIKE '%DELETE%'
       )
       AND a.action NOT LIKE '%PASSWORD_MISMATCH%'
     ORDER BY a.id DESC
     LIMIT 500`,
    [institutionId]
  );

  let inserted = 0;
  for (const log of logs) {
    if (!isRecycleBackfillDeleteAction(log.action)) continue;
    const entityName = cleanValue(log.entity_name);
    const entityId = Number(log.entity_id || 0) || null;
    const scopedInstitutionId = resolveBackfillInstitutionId(log, institutionId);
    if (!entityName || Number(scopedInstitutionId || 0) !== institutionId) continue;
    // eslint-disable-next-line no-await-in-loop
    const existing = await query(
      `SELECT id FROM recycle_bin_items
       WHERE institution_id = ? AND entity_name = ? AND (entity_id <=> ?)
       LIMIT 1`,
      [institutionId, entityName, entityId]
    );
    if (existing.length) continue;

    const details = parseJson(log.details_json);
    const payload = {
      ...(details && typeof details === "object" ? details : {}),
      __recycle_meta: {
        backfilled_from_activity_log_id: log.id,
        deleted_by_user_id: Number(log.actor_user_id || 0) || null,
        deleted_by_username: cleanValue(log.actor_username) || null,
        deleted_by_full_name: cleanValue(log.actor_full_name) || null,
        deleted_by_role: cleanValue(log.actor_role) || null,
        deleted_at: log.created_at,
        description: `${entityName} record${entityId ? ` #${entityId}` : ""} deleted (recovered from audit log)`,
        backfilled: true
      }
    };

    // eslint-disable-next-line no-await-in-loop
    await archiveRecycleBinItem({
      institutionId: scopedInstitutionId,
      entityName,
      entityId,
      payload,
      deletedByUserId: log.actor_user_id,
      deletedByRole: log.actor_role,
      recycleContext: payload.__recycle_meta
    });
    inserted += 1;
  }
  return { inserted };
}

async function backfillAllInstitutionsRecycleBin(query, archiveRecycleBinItem, options = {}) {
  const limit = Math.max(Number(options.limit || 0) || 500, 1);
  const institutions = await query(
    `SELECT id FROM institutions ORDER BY id ASC LIMIT ${limit}`
  );
  let inserted = 0;
  let institutionsTouched = 0;
  for (const row of institutions) {
    const institutionId = Number(row.id || 0);
    if (!institutionId) continue;
    // eslint-disable-next-line no-await-in-loop
    const result = await backfillRecycleBinFromDeleteLogs(query, archiveRecycleBinItem, {
      institutionId
    });
    if (result.inserted > 0) institutionsTouched += 1;
    inserted += Number(result.inserted || 0);
  }
  return { inserted, institutionsTouched, institutions: institutions.length };
}

function normalizeRecycleListRow(row, parseArchivedRecycleMeta) {
  const payload = parseJson(row.archived_payload_json) || {};
  const recycleMeta = typeof parseArchivedRecycleMeta === "function" ? parseArchivedRecycleMeta(row.archived_payload_json) : parseJson(payload.__recycle_meta);
  return {
    ...row,
    deleted_by_name:
      cleanValue(recycleMeta.deleted_by_full_name) ||
      cleanValue(payload.deleted_by_name) ||
      null,
    deleted_by_username:
      cleanValue(recycleMeta.deleted_by_username) ||
      cleanValue(payload.deleted_by_username) ||
      null,
    deleted_ip_address:
      cleanValue(recycleMeta.deleted_ip_address) ||
      cleanValue(payload.deleted_ip_address) ||
      null,
    deleted_machine_name:
      cleanValue(recycleMeta.deleted_machine_name) ||
      cleanValue(payload.deleted_machine_name) ||
      null,
    delete_description:
      cleanValue(recycleMeta.description) ||
      cleanValue(payload.description) ||
      cleanValue(payload.entity_description) ||
      null
  };
}

function filterRecycleRowsForActor(actorRole, rows, helpers = {}) {
  const {
    roleHiddenFromItem,
    shouldRecycleBinEntryExposeDeleterViewer,
    isAnySystemDeveloperRole
  } = helpers;
  const developer = isAnySystemDeveloperRole(actorRole);
  return rows
    .filter((row) => {
      if (developer) return recycleRowWithinEnterpriseRetention(row);
      if (typeof roleHiddenFromItem === "function" && roleHiddenFromItem(actorRole, row)) return false;
      if (typeof shouldRecycleBinEntryExposeDeleterViewer === "function" && !shouldRecycleBinEntryExposeDeleterViewer(actorRole, row)) {
        return false;
      }
      return recycleRowWithinInstitutionRetention(row);
    })
    .filter((row) => ["TRASHED", "DELETED", "ARCHIVED_RETAINED"].includes(cleanValue(row.status).toUpperCase()) || developer);
}

module.exports = {
  INSTITUTION_RECYCLE_RETENTION_YEARS,
  ENTERPRISE_RECYCLE_RETENTION_YEARS,
  applyRecycleRetentionPolicy,
  backfillRecycleBinFromDeleteLogs,
  backfillAllInstitutionsRecycleBin,
  normalizeRecycleListRow,
  filterRecycleRowsForActor,
  recycleRowWithinInstitutionRetention,
  recycleRowWithinEnterpriseRetention,
  parseHiddenRoles,
  isDeveloperRole,
  isRecycleBackfillDeleteAction
};
