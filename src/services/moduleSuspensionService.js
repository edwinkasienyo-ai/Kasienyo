"use strict";

const { query } = require("../config/db");

const SETTINGS_KEY = "module_suspension_v1";

function parseJson(raw, fallback = {}) {
  if (!raw) return fallback;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return fallback;
  }
}

function emptyConfig() {
  return {
    institution: { suspended: [], hidden: [] },
    users: {}
  };
}

async function ensureExamModuleSettingsTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS exam_module_settings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      institution_id INT UNSIGNED NOT NULL,
      settings_json JSON NULL,
      updated_by_user_id VARCHAR(64) NULL,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_exam_mod_settings_inst (institution_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
}

async function readConfig(institutionId) {
  await ensureExamModuleSettingsTable();
  const rows = await query(
    `SELECT settings_json FROM exam_module_settings WHERE institution_id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const stored = parseJson(rows[0]?.settings_json, {});
  const base = emptyConfig();
  const ms = stored[SETTINGS_KEY] || stored.module_suspension || {};
  return {
    institution: {
      suspended: Array.isArray(ms.institution?.suspended) ? ms.institution.suspended : (Array.isArray(ms.suspended) ? ms.suspended : []),
      hidden: Array.isArray(ms.institution?.hidden) ? ms.institution.hidden : (Array.isArray(ms.hidden) ? ms.hidden : [])
    },
    users: ms.users && typeof ms.users === "object" ? ms.users : {}
  };
}

async function writeConfig(institutionId, config, actorUserId = null) {
  await ensureExamModuleSettingsTable();
  const rows = await query(
    `SELECT id, settings_json FROM exam_module_settings WHERE institution_id = ? LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  const stored = parseJson(rows[0]?.settings_json, {});
  stored[SETTINGS_KEY] = {
    institution: {
      suspended: [...new Set((config.institution?.suspended || []).map(String))],
      hidden: [...new Set((config.institution?.hidden || []).map(String))]
    },
    users: config.users || {}
  };
  const payload = JSON.stringify(stored);
  if (rows.length) {
    await query(
      `UPDATE exam_module_settings SET settings_json = ?, updated_by_user_id = ?, updated_at = NOW() WHERE institution_id = ?`,
      [payload, String(actorUserId || ""), institutionId]
    );
  } else {
    await query(
      `INSERT INTO exam_module_settings (institution_id, settings_json, updated_by_user_id) VALUES (?, ?, ?)`,
      [institutionId, payload, String(actorUserId || "")]
    );
  }
  return stored[SETTINGS_KEY];
}

function mergeEffective(config, userId = null) {
  const uid = userId ? String(userId) : "";
  const inst = config.institution || { suspended: [], hidden: [] };
  const userCfg = uid && config.users?.[uid] ? config.users[uid] : { suspended: [], hidden: [] };
  const suspended = [...new Set([...(inst.suspended || []), ...(userCfg.suspended || [])].map((s) => String(s).trim().toLowerCase()))];
  const hidden = [...new Set([...(inst.hidden || []), ...(userCfg.hidden || [])].map((s) => String(s).trim().toLowerCase()))];
  return { suspended, hidden };
}

async function getEffectiveSuspension(institutionId, userId = null) {
  const config = await readConfig(institutionId);
  return mergeEffective(config, userId);
}

async function saveSuspension(institutionId, payload = {}, actorUserId = null) {
  const config = await readConfig(institutionId);
  if (payload.scope === "user" && payload.user_id) {
    const uid = String(payload.user_id);
    config.users[uid] = {
      suspended: Array.isArray(payload.suspended) ? payload.suspended.map(String) : [],
      hidden: Array.isArray(payload.hidden) ? payload.hidden.map(String) : []
    };
  } else {
    config.institution = {
      suspended: Array.isArray(payload.suspended) ? payload.suspended.map(String) : [],
      hidden: Array.isArray(payload.hidden) ? payload.hidden.map(String) : []
    };
  }
  await writeConfig(institutionId, config, actorUserId);
  return config;
}

async function listInstitutionUsers(institutionId) {
  const rows = await query(
    `SELECT id, username, full_name, role, is_active, is_suspended
     FROM users
     WHERE institution_id = ? AND COALESCE(is_deleted, 0) = 0
     ORDER BY full_name, username`,
    [institutionId]
  ).catch(() => []);
  return rows;
}

async function listAllInstitutions() {
  const rows = await query(
    `SELECT id, institution_name, institution_code, county
     FROM institutions
     WHERE COALESCE(is_active, 1) = 1
     ORDER BY institution_name ASC`
  ).catch(() => []);
  return rows.map((r) => ({
    id: r.id,
    institution_name: r.institution_name || r.institution_code || String(r.id),
    institution_code: r.institution_code || "",
    county: r.county || ""
  }));
}

module.exports = {
  SETTINGS_KEY,
  readConfig,
  writeConfig,
  mergeEffective,
  getEffectiveSuspension,
  saveSuspension,
  listInstitutionUsers,
  listAllInstitutions
};
