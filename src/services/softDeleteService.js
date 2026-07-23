"use strict";

const { query } = require("../config/db");

const SOFT_DELETE_TABLES = [
  { table: "assignments", entityType: "assignments" },
  { table: "assignment_notes", entityType: "assignment_notes" },
  { table: "finance_procurement_records", entityType: "finance_procurement_records" },
  { table: "learners", entityType: "parent_guardian" },
  { table: "users", entityType: "users" },
  { table: "teacher_profiles", entityType: "teacher_profiles" },
  { table: "staff_profiles", entityType: "staff_profiles" },
  { table: "exam_question_bank", entityType: "exam_question_bank" },
  { table: "finance_fee_invoices", entityType: "finance_fee_invoices" },
  { table: "academic_terms", entityType: "academic_terms" }
];

async function columnExists(table, column) {
  const rows = await query(
    `SELECT COUNT(*) AS total FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  ).catch(() => [{ total: 0 }]);
  return Number(rows[0]?.total || 0) > 0;
}

async function ensureSoftDeleteColumns() {
  for (const { table } of SOFT_DELETE_TABLES) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await columnExists(table, "deleted_at"))) {
      // eslint-disable-next-line no-await-in-loop
      await query(`ALTER TABLE \`${table}\` ADD COLUMN deleted_at DATETIME NULL`).catch(() => {});
    }
    // eslint-disable-next-line no-await-in-loop
    if (!(await columnExists(table, "deleted_by"))) {
      // eslint-disable-next-line no-await-in-loop
      await query(`ALTER TABLE \`${table}\` ADD COLUMN deleted_by BIGINT UNSIGNED NULL`).catch(() => {});
    }
    // eslint-disable-next-line no-await-in-loop
    if (!(await columnExists(table, "is_deleted"))) {
      // eslint-disable-next-line no-await-in-loop
      await query(`ALTER TABLE \`${table}\` ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0`).catch(() => {});
    }
  }
  await query(`
    CREATE TABLE IF NOT EXISTS recycle_bin_items (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      entity_name VARCHAR(120) NOT NULL,
      entity_id BIGINT UNSIGNED NULL,
      archived_payload_json JSON NOT NULL,
      deleted_by_user_id BIGINT UNSIGNED NULL,
      status VARCHAR(40) DEFAULT 'TRASHED',
      hidden_for_roles_json JSON NULL,
      deleted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      restored_at DATETIME NULL,
      restored_by_user_id BIGINT UNSIGNED NULL,
      permanently_deleted_at DATETIME NULL,
      permanently_deleted_by_user_id BIGINT UNSIGNED NULL,
      KEY idx_recycle_bin_lookup (institution_id, entity_name, status, deleted_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
}

const SSD_ARCHIVE_ROLES = new Set(["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"]);

function resolveRecycleInstitutionId(institutionId, deletedByRole = null) {
  const role = String(deletedByRole || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (SSD_ARCHIVE_ROLES.has(role)) {
    return 0;
  }
  return Number(institutionId) || 0;
}

async function archiveToRecycleBin({
  institutionId,
  entityType,
  entityId,
  snapshot,
  userId,
  deletedByRole = null
}) {
  const payload = snapshot && typeof snapshot === "object" ? { ...snapshot } : {};
  const archiveInstitutionId = resolveRecycleInstitutionId(institutionId, deletedByRole);
  payload.__recycle_meta = {
    deleted_by_user_id: Number(userId) || null,
    deleted_by_role: deletedByRole,
    deleted_at: new Date().toISOString(),
    soft_delete: true,
    archive_scope: archiveInstitutionId === 0 ? "ssd_enterprise" : "institution"
  };
  const result = await query(
    `INSERT INTO recycle_bin_items
      (institution_id, entity_name, entity_id, archived_payload_json, deleted_by_user_id, status)
     VALUES (?, ?, ?, ?, ?, 'TRASHED')`,
    [
      archiveInstitutionId,
      String(entityType),
      Number(entityId) || null,
      JSON.stringify(payload),
      Number(userId) || null
    ]
  );
  return result.insertId;
}

async function softDeleteRecord({
  table,
  id,
  userId,
  institutionId,
  entityType = null,
  snapshot = null,
  deletedByRole = null,
  hardPurgeChildren = null
}) {
  await ensureSoftDeleteColumns();
  const safeTable = String(table || "").replace(/[^a-z0-9_]/gi, "");
  const recordId = Number(id);
  if (!safeTable || !recordId) return { ok: false, error: "Invalid table or id." };

  let row = snapshot;
  if (!row) {
    const [fetched] = await query(`SELECT * FROM \`${safeTable}\` WHERE id = ? LIMIT 1`, [recordId]).catch(() => []);
    row = fetched || null;
  }
  if (!row) return { ok: false, error: "Record not found." };

  const recycleEntity = entityType || safeTable;
  const recycleId = await archiveToRecycleBin({
    institutionId: institutionId || row.institution_id,
    entityType: recycleEntity,
    entityId: recordId,
    snapshot: row,
    userId,
    deletedByRole: deletedByRole || null
  });

  if (typeof hardPurgeChildren === "function") {
    await hardPurgeChildren(recordId, institutionId || row.institution_id);
  }

  const hasSoftCols = await columnExists(safeTable, "is_deleted");
  if (hasSoftCols) {
    await query(
      `UPDATE \`${safeTable}\`
       SET is_deleted = 1, deleted_at = NOW(), deleted_by = ?
       WHERE id = ?`,
      [Number(userId) || null, recordId]
    );
  }

  return { ok: true, recycle_bin_id: recycleId, soft_deleted: true, table: safeTable, id: recordId };
}

async function restoreSoftDeleted(recycleBinId, { restoreHandler = null } = {}) {
  const recycleId = Number(recycleBinId);
  if (!recycleId) return { ok: false, error: "Invalid recycle bin id." };
  const [item] = await query(
    `SELECT id, institution_id, entity_name, entity_id, archived_payload_json, status
     FROM recycle_bin_items WHERE id = ? LIMIT 1`,
    [recycleId]
  ).catch(() => []);
  if (!item) return { ok: false, error: "Recycle bin item not found." };
  if (item.status === "RESTORED") return { ok: false, error: "Already restored." };

  let payload = {};
  try {
    payload = JSON.parse(item.archived_payload_json || "{}");
  } catch (_) {
    payload = {};
  }
  delete payload.__recycle_meta;

  if (typeof restoreHandler === "function") {
    await restoreHandler(item, payload);
  } else {
    const table = String(item.entity_name || "").replace(/[^a-z0-9_]/gi, "");
    const entityId = Number(item.entity_id || payload.id || 0);
    if (table && entityId && (await columnExists(table, "is_deleted"))) {
      await query(
        `UPDATE \`${table}\` SET is_deleted = 0, deleted_at = NULL, deleted_by = NULL WHERE id = ?`,
        [entityId]
      );
    }
  }

  await query(
    `UPDATE recycle_bin_items SET status = 'RESTORED', restored_at = NOW() WHERE id = ?`,
    [recycleId]
  );
  return { ok: true, recycle_bin_id: recycleId, entity_name: item.entity_name, entity_id: item.entity_id };
}

function notDeletedClause(alias = "") {
  const p = alias ? `${alias}.` : "";
  return ` AND (${p}is_deleted IS NULL OR ${p}is_deleted = 0)`;
}

module.exports = {
  ensureSoftDeleteColumns,
  softDeleteRecord,
  restoreSoftDeleted,
  archiveToRecycleBin,
  notDeletedClause,
  SOFT_DELETE_TABLES
};
