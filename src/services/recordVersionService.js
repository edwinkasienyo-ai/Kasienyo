"use strict";

const { query } = require("../config/db");

const VERSION_ENTITY_TYPES = new Set([
  "learner",
  "learners",
  "staff",
  "teacher_profiles",
  "non_teaching_staff_profiles",
  "user",
  "users",
  "finance_fee_structures",
  "finance_fee_payments",
  "finance_payroll_records",
  "finance_salary_advances",
  "finance_procurement_records"
]);

async function ensureVersionTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS record_version_history (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NULL,
      entity_type VARCHAR(80) NOT NULL,
      entity_id BIGINT UNSIGNED NOT NULL,
      version_no INT NOT NULL DEFAULT 1,
      snapshot_json JSON NOT NULL,
      changed_by BIGINT UNSIGNED NULL,
      change_reason VARCHAR(255) NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_record_versions_entity (entity_type, entity_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function normalizeEntityType(entityType) {
  const t = String(entityType || "").trim().toLowerCase();
  if (t === "learners") return "learner";
  if (t === "users") return "user";
  if (t.startsWith("finance_")) return t;
  if (t.endsWith("_profiles")) return t;
  return t;
}

async function captureVersionBeforeUpdate({
  entityType,
  entityId,
  institutionId = null,
  snapshot,
  changedBy = null,
  changeReason = null
}) {
  if (!entityType || !entityId || !snapshot) return null;
  await ensureVersionTable();
  const normalized = normalizeEntityType(entityType);
  const [countRow] = await query(
    `SELECT COALESCE(MAX(version_no), 0) AS max_v FROM record_version_history WHERE entity_type = ? AND entity_id = ?`,
    [normalized, Number(entityId)]
  ).catch(() => [{ max_v: 0 }]);
  const versionNo = Number(countRow?.max_v || 0) + 1;
  const result = await query(
    `INSERT INTO record_version_history
      (institution_id, entity_type, entity_id, version_no, snapshot_json, changed_by, change_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(institutionId) || null,
      normalized,
      Number(entityId),
      versionNo,
      JSON.stringify(snapshot),
      Number(changedBy) || null,
      changeReason ? String(changeReason).slice(0, 255) : null
    ]
  );
  return { version_id: result.insertId, version_no: versionNo, entity_type: normalized };
}

async function getVersionHistory(entityType, entityId, limit = 20) {
  await ensureVersionTable();
  const normalized = normalizeEntityType(entityType);
  const lim = Math.min(Math.max(Number(limit) || 20, 1), 200);
  const rows = await query(
    `SELECT id, institution_id, entity_type, entity_id, version_no, snapshot_json,
            changed_by, change_reason, created_at
     FROM record_version_history
     WHERE entity_type = ? AND entity_id = ?
     ORDER BY version_no DESC
     LIMIT ${lim}`,
    [normalized, Number(entityId)]
  ).catch(() => []);
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    ...row,
    snapshot_json:
      row.snapshot_json && typeof row.snapshot_json === "string"
        ? JSON.parse(row.snapshot_json)
        : row.snapshot_json
  }));
}

async function restoreVersion(versionId) {
  await ensureVersionTable();
  const [row] = await query(
    `SELECT id, entity_type, entity_id, institution_id, snapshot_json FROM record_version_history WHERE id = ? LIMIT 1`,
    [Number(versionId)]
  ).catch(() => []);
  if (!row) return { ok: false, error: "Version not found." };
  let snapshot = row.snapshot_json;
  if (typeof snapshot === "string") {
    try {
      snapshot = JSON.parse(snapshot);
    } catch (_) {
      return { ok: false, error: "Invalid snapshot JSON." };
    }
  }
  return {
    ok: true,
    version_id: row.id,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    institution_id: row.institution_id,
    snapshot,
    note: "Snapshot returned for manual or route-level restore. Apply via entity PUT."
  };
}

function shouldCaptureVersion(tableOrType) {
  const t = String(tableOrType || "").toLowerCase();
  return VERSION_ENTITY_TYPES.has(t) || t === "learner" || t === "user";
}

function versionHistoryMiddleware(entityType, getEntityId, fetchSnapshot) {
  return async (req, res, next) => {
    try {
      const entityId = typeof getEntityId === "function" ? getEntityId(req) : req.params?.id;
      const snapshot =
        typeof fetchSnapshot === "function" ? await fetchSnapshot(req, entityId) : req._versionSnapshot;
      if (snapshot && entityId) {
        await captureVersionBeforeUpdate({
          entityType,
          entityId,
          institutionId: req.user?.institution_id,
          snapshot,
          changedBy: req.user?.id,
          changeReason: req.body?.change_reason || req.headers["x-change-reason"] || null
        });
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[record-version] capture failed:", err.message);
    }
    return next();
  };
}

module.exports = {
  ensureVersionTable,
  captureVersionBeforeUpdate,
  getVersionHistory,
  restoreVersion,
  versionHistoryMiddleware,
  shouldCaptureVersion,
  VERSION_ENTITY_TYPES
};
