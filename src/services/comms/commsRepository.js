"use strict";

const { encryptConfigSecrets, decryptConfigSecrets, redactConfigForApi } = require("./commsEncryption");

const STAFF_ROLES = [
  "TEACHER",
  "NON_TEACHING_STAFF",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ADMIN",
  "SYSTEM_ADMINISTRATOR",
  "ICT_MANAGER",
  "DIRECTOR_OF_STUDIES",
  "BOM",
  "BOARD_MEMBER",
  "PERSONAL_ASSISTANT"
];

let tablesReady = false;

async function ensureCommsTables(query) {
  if (tablesReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS comms_providers (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      channel ENUM('sms','whatsapp','email','push') NOT NULL DEFAULT 'sms',
      provider_type VARCHAR(64) NOT NULL DEFAULT 'android_sms_gateway_relay',
      name VARCHAR(255) NOT NULL,
      config_json MEDIUMTEXT NULL,
      status ENUM('online','offline','unknown') NOT NULL DEFAULT 'unknown',
      last_seen_at DATETIME NULL,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_comms_providers_inst (institution_id, channel, is_enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
  await query(`
    CREATE TABLE IF NOT EXISTS comms_messages (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      channel ENUM('sms','whatsapp','email','push') NOT NULL DEFAULT 'sms',
      provider_id BIGINT UNSIGNED NULL,
      recipient_type ENUM('staff','parent','teacher','principal','bom','tsc','student') NOT NULL DEFAULT 'staff',
      recipient_id BIGINT UNSIGNED NULL,
      recipient_phone VARCHAR(32) NULL,
      recipient_email VARCHAR(255) NULL,
      template_id BIGINT UNSIGNED NULL,
      rendered_body TEXT NOT NULL,
      media_url VARCHAR(500) NULL,
      status ENUM('pending','queued','processing','sent','delivered','failed','retry','expired','cancelled') NOT NULL DEFAULT 'pending',
      priority ENUM('low','medium','high','emergency') NOT NULL DEFAULT 'medium',
      attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
      max_attempts INT UNSIGNED NOT NULL DEFAULT 3,
      last_error TEXT NULL,
      scheduled_for DATETIME NULL,
      sent_at DATETIME NULL,
      delivered_at DATETIME NULL,
      created_by_user_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_comms_msg_inst_status (institution_id, status, priority, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
  await query(`
    CREATE TABLE IF NOT EXISTS comms_delivery_log (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      message_id BIGINT UNSIGNED NOT NULL,
      event ENUM('submitted','accepted','sent','delivered','read','failed','rejected','retrying') NOT NULL,
      provider_response_raw MEDIUMTEXT NULL,
      occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_comms_delivery_msg (message_id, occurred_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
  await query(`
    CREATE TABLE IF NOT EXISTS comms_audit_log (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      action VARCHAR(64) NOT NULL,
      actor_user_id BIGINT UNSIGNED NULL,
      device_info VARCHAR(255) NULL,
      ip_address VARCHAR(64) NULL,
      channel VARCHAR(32) NULL,
      template_id BIGINT UNSIGNED NULL,
      recipient_id BIGINT UNSIGNED NULL,
      message_id BIGINT UNSIGNED NULL,
      status VARCHAR(64) NULL,
      detail_json JSON NULL,
      occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_comms_audit_inst (institution_id, occurred_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
  tablesReady = true;
}

function mergeEnvIntoProviderConfig(config = {}) {
  const env = defaultProviderConfig();
  const pick = (key) => {
    const v = config[key];
    if (v != null && String(v).trim() !== "") return v;
    return env[key];
  };
  return {
    ...config,
    relay_base_url: pick("relay_base_url"),
    device_id: pick("device_id"),
    api_username: pick("api_username"),
    api_password: pick("api_password"),
    sim_slot: config.sim_slot != null ? config.sim_slot : env.sim_slot,
    phone_number: pick("phone_number"),
    daily_limit: config.daily_limit != null ? config.daily_limit : env.daily_limit,
    timeout_ms: config.timeout_ms != null ? config.timeout_ms : env.timeout_ms,
    max_retries: config.max_retries != null ? config.max_retries : env.max_retries,
    send_path: pick("send_path"),
    health_path: pick("health_path"),
    rate_per_minute: config.rate_per_minute != null ? config.rate_per_minute : env.rate_per_minute,
    payload_style: pick("payload_style")
  };
}

function parseConfig(providerRow) {
  let raw = {};
  try {
    raw = typeof providerRow?.config_json === "string"
      ? JSON.parse(providerRow.config_json || "{}")
      : (providerRow?.config_json || {});
  } catch (_) {
    raw = {};
  }
  return mergeEnvIntoProviderConfig(decryptConfigSecrets(raw));
}

function defaultProviderConfig() {
  return {
    relay_base_url: String(process.env.COMMS_SMS_RELAY_URL || "http://127.0.0.1:8081").replace(/\/+$/, ""),
    device_id: String(process.env.COMMS_SMS_DEVICE_ID || "").trim(),
    api_username: String(process.env.COMMS_SMS_API_USER || "").trim(),
    api_password: String(process.env.COMMS_SMS_API_PASSWORD || "").trim(),
    sim_slot: Number(process.env.COMMS_SMS_SIM_SLOT || 0),
    phone_number: String(process.env.COMMS_SMS_PHONE || "+254725757767").trim(),
    daily_limit: Number(process.env.COMMS_SMS_DAILY_LIMIT || 0),
    timeout_ms: Number(process.env.COMMS_SMS_TIMEOUT_MS || 15000),
    max_retries: Number(process.env.COMMS_SMS_MAX_RETRIES || 3),
    send_path: String(process.env.COMMS_SMS_SEND_PATH || "/3rdparty/v1/messages"),
    health_path: String(process.env.COMMS_SMS_HEALTH_PATH || "/3rdparty/v1/devices"),
    rate_per_minute: Number(process.env.COMMS_SMS_RATE_PER_MINUTE || 6),
    payload_style: String(process.env.COMMS_SMS_PAYLOAD_STYLE || "legacy").trim(),
    message_prefix: String(process.env.COMMS_SMS_MESSAGE_PREFIX || "IMIS SYSTEM").trim()
  };
}

async function seedDefaultProvider(query, institutionId) {
  const rows = await query(
    `SELECT id FROM comms_providers WHERE institution_id = ? AND channel = 'sms' LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  if (rows?.length) return rows[0].id;
  const cfg = encryptConfigSecrets(defaultProviderConfig());
  const result = await query(
    `INSERT INTO comms_providers
      (institution_id, channel, provider_type, name, config_json, status, is_enabled, is_default)
     VALUES (?, 'sms', 'android_sms_gateway_relay', 'Staff SMS (Safaricom)', ?, 'unknown', 1, 1)`,
    [institutionId, JSON.stringify(cfg)]
  );
  return result?.insertId;
}

async function getDefaultSmsProvider(query, institutionId) {
  const rows = await query(
    `SELECT * FROM comms_providers
     WHERE institution_id = ? AND channel = 'sms' AND is_enabled = 1
     ORDER BY is_default DESC, id ASC LIMIT 1`,
    [institutionId]
  ).catch(() => []);
  return rows?.[0] || null;
}

async function listProviders(query, institutionId) {
  return query(
    `SELECT * FROM comms_providers WHERE institution_id = ? ORDER BY channel, is_default DESC, name`,
    [institutionId]
  ).catch(() => []);
}

async function getProviderById(query, institutionId, providerId) {
  const rows = await query(
    `SELECT * FROM comms_providers WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, providerId]
  ).catch(() => []);
  return rows?.[0] || null;
}

async function updateProvider(query, institutionId, providerId, patch = {}) {
  const row = await getProviderById(query, institutionId, providerId);
  if (!row) throw new Error("Provider not found.");
  const current = parseConfig(row);
  const merged = { ...current, ...(patch.config || {}) };
  const encrypted = encryptConfigSecrets(merged);
  const fields = [];
  const params = [];
  if (patch.name != null) {
    fields.push("name = ?");
    params.push(String(patch.name).trim());
  }
  if (patch.is_enabled != null) {
    fields.push("is_enabled = ?");
    params.push(patch.is_enabled ? 1 : 0);
  }
  if (patch.config) {
    fields.push("config_json = ?");
    params.push(JSON.stringify(encrypted));
  }
  if (!fields.length) return row;
  params.push(providerId, institutionId);
  await query(
    `UPDATE comms_providers SET ${fields.join(", ")}, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
    params
  );
  return getProviderById(query, institutionId, providerId);
}

async function updateProviderStatus(query, providerId, status, lastSeen = null) {
  await query(
    `UPDATE comms_providers SET status = ?, last_seen_at = ?, updated_at = NOW() WHERE id = ?`,
    [status, lastSeen || new Date(), providerId]
  ).catch(() => {});
}

function providerToApi(row) {
  if (!row) return null;
  const cfg = parseConfig(row);
  return {
    id: row.id,
    institution_id: row.institution_id,
    channel: row.channel,
    provider_type: row.provider_type,
    name: row.name,
    status: row.status,
    last_seen_at: row.last_seen_at,
    is_enabled: Boolean(row.is_enabled),
    is_default: Boolean(row.is_default),
    config: redactConfigForApi(cfg),
    phone_number: cfg.phone_number || null,
    daily_limit: Number(cfg.daily_limit || 0)
  };
}

async function insertMessage(query, data) {
  const result = await query(
    `INSERT INTO comms_messages
      (institution_id, channel, provider_id, recipient_type, recipient_id, recipient_phone,
       rendered_body, status, priority, max_attempts, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.institution_id,
      data.channel || "sms",
      data.provider_id || null,
      data.recipient_type || "staff",
      data.recipient_id || null,
      data.recipient_phone || null,
      data.rendered_body,
      data.status || "pending",
      data.priority || "medium",
      data.max_attempts || 3,
      data.created_by_user_id || null
    ]
  );
  return result?.insertId;
}

async function findRecentDuplicate(query, institutionId, phone, body) {
  const rows = await query(
    `SELECT id FROM comms_messages
     WHERE institution_id = ? AND recipient_phone = ? AND rendered_body = ?
       AND status IN ('pending','queued','processing')
       AND created_at >= DATE_SUB(NOW(), INTERVAL 60 SECOND)
     LIMIT 1`,
    [institutionId, phone, body]
  ).catch(() => []);
  return rows?.[0]?.id || null;
}

async function countSentToday(query, institutionId, providerId) {
  const rows = await query(
    `SELECT COUNT(*) AS c FROM comms_messages
     WHERE institution_id = ? AND provider_id = ?
       AND status IN ('sent','delivered','processing')
       AND DATE(COALESCE(sent_at, created_at)) = CURDATE()`,
    [institutionId, providerId]
  ).catch(() => [{ c: 0 }]);
  return Number(rows?.[0]?.c || 0);
}

async function listMessages(query, institutionId, filters = {}) {
  const limit = Math.min(Math.max(Number(filters.limit) || 100, 1), 500);
  const params = [institutionId];
  let sql = `SELECT * FROM comms_messages WHERE institution_id = ?`;
  if (filters.status) {
    sql += ` AND status = ?`;
    params.push(filters.status);
  }
  if (filters.channel) {
    sql += ` AND channel = ?`;
    params.push(filters.channel);
  }
  if (filters.failedOnly) {
    sql += ` AND status IN ('failed','expired','cancelled')`;
  }
  sql += ` ORDER BY created_at DESC LIMIT ${limit}`;
  const rows = await query(sql, params).catch(() => []);
  return Array.isArray(rows) ? rows : [];
}

async function getMessageById(query, institutionId, messageId) {
  const rows = await query(
    `SELECT * FROM comms_messages WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, messageId]
  ).catch(() => []);
  return rows?.[0] || null;
}

async function updateMessageStatus(query, messageId, patch = {}) {
  const fields = [];
  const params = [];
  const map = {
    status: patch.status,
    attempt_count: patch.attempt_count,
    last_error: patch.last_error,
    sent_at: patch.sent_at,
    delivered_at: patch.delivered_at,
    provider_id: patch.provider_id
  };
  Object.entries(map).forEach(([key, val]) => {
    if (val === undefined) return;
    fields.push(`${key} = ?`);
    params.push(val);
  });
  if (!fields.length) return;
  params.push(messageId);
  await query(`UPDATE comms_messages SET ${fields.join(", ")}, updated_at = NOW() WHERE id = ?`, params);
}

async function insertDeliveryLog(query, messageId, event, raw = null) {
  await query(
    `INSERT INTO comms_delivery_log (message_id, event, provider_response_raw) VALUES (?, ?, ?)`,
    [messageId, event, raw ? String(raw).slice(0, 65000) : null]
  ).catch(() => {});
}

async function insertAuditLog(query, data) {
  await query(
    `INSERT INTO comms_audit_log
      (institution_id, action, actor_user_id, device_info, ip_address, channel,
       template_id, recipient_id, message_id, status, detail_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.institution_id,
      data.action,
      data.actor_user_id || null,
      data.device_info || null,
      data.ip_address || null,
      data.channel || null,
      data.template_id || null,
      data.recipient_id || null,
      data.message_id || null,
      data.status || null,
      data.detail_json ? JSON.stringify(data.detail_json) : null
    ]
  ).catch(() => {});
}

async function listStaffRecipients(query, institutionId, search = "") {
  const placeholders = STAFF_ROLES.map(() => "?").join(", ");
  const params = [institutionId, ...STAFF_ROLES];
  let sql = `
    SELECT id, full_name, phone, email, role
    FROM users
    WHERE institution_id = ? AND is_active = 1 AND (is_suspended IS NULL OR is_suspended = 0)
      AND UPPER(REPLACE(role,' ','_')) IN (${placeholders})`;
  if (search && String(search).trim()) {
    sql += ` AND (full_name LIKE ? OR phone LIKE ? OR email LIKE ? OR username LIKE ?)`;
    const q = `%${String(search).trim()}%`;
    params.push(q, q, q, q);
  }
  sql += ` ORDER BY full_name ASC LIMIT 500`;
  return query(sql, params).catch(() => []);
}

async function listParentRecipients(query, institutionId, search = "") {
  const params = [institutionId];
  let sql = `
    SELECT MIN(id) AS id, parent_full_name AS full_name, parent_phone AS phone, parent_email AS email,
           'Parent/Guardian' AS role
    FROM learners
    WHERE institution_id = ? AND COALESCE(parent_phone, '') <> ''`;
  if (search && String(search).trim()) {
    sql += ` AND (parent_full_name LIKE ? OR parent_phone LIKE ? OR parent_email LIKE ?)`;
    const q = `%${String(search).trim()}%`;
    params.push(q, q, q);
  }
  sql += ` GROUP BY parent_phone, parent_full_name, parent_email ORDER BY parent_full_name ASC LIMIT 500`;
  return query(sql, params).catch(() => []);
}

async function getRecipientsByIds(query, institutionId, ids = []) {
  const clean = [...new Set((ids || []).map((n) => Number(n)).filter((n) => n > 0))];
  if (!clean.length) return [];
  const placeholders = clean.map(() => "?").join(", ");
  return query(
    `SELECT id, full_name, phone, email, role
     FROM users
     WHERE institution_id = ? AND is_active = 1 AND (is_suspended IS NULL OR is_suspended = 0)
       AND id IN (${placeholders})`,
    [institutionId, ...clean]
  ).catch(() => []);
}

async function listStaffByAudienceRole(query, institutionId, audienceRole = "ALL") {
  const role = String(audienceRole || "ALL").trim().toUpperCase();
  const rows = await listStaffRecipients(query, institutionId, "");
  if (!role || role === "ALL") return rows;
  return rows.filter((r) => String(r.role || "").toUpperCase().replace(/\s+/g, "_") === role
    || String(r.role || "").toUpperCase().includes(role));
}

async function ensureCommsEventsTable(query) {
  await query(`
    CREATE TABLE IF NOT EXISTS comms_events (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      institution_id BIGINT UNSIGNED NOT NULL,
      event_type VARCHAR(64) NOT NULL DEFAULT 'meeting',
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      venue VARCHAR(255) NULL,
      starts_at DATETIME NULL,
      ends_at DATETIME NULL,
      audience VARCHAR(64) NOT NULL DEFAULT 'staff',
      status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
      created_by_user_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_comms_events_inst (institution_id, starts_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
}

async function listCommsEvents(query, institutionId, limit = 50) {
  await ensureCommsEventsTable(query);
  const cap = Math.min(Math.max(Number(limit) || 50, 1), 200);
  return query(
    `SELECT * FROM comms_events WHERE institution_id = ? ORDER BY starts_at DESC, id DESC LIMIT ${cap}`,
    [institutionId]
  ).catch(() => []);
}

async function createCommsEvent(query, institutionId, data = {}) {
  await ensureCommsEventsTable(query);
  const title = String(data.title || "").trim();
  if (!title) throw new Error("Event title is required.");
  const result = await query(
    `INSERT INTO comms_events
      (institution_id, event_type, title, description, venue, starts_at, ends_at, audience, status, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      String(data.event_type || "meeting").slice(0, 64),
      title,
      data.description || null,
      data.venue || null,
      data.starts_at || null,
      data.ends_at || null,
      String(data.audience || "staff").slice(0, 64),
      String(data.status || "scheduled").slice(0, 32),
      data.created_by_user_id || null
    ]
  );
  const rows = await query(`SELECT * FROM comms_events WHERE id = ? LIMIT 1`, [result?.insertId]).catch(() => []);
  return rows?.[0] || null;
}

async function getCommsEventById(query, institutionId, eventId) {
  await ensureCommsEventsTable(query);
  const rows = await query(
    `SELECT * FROM comms_events WHERE institution_id = ? AND id = ? LIMIT 1`,
    [institutionId, eventId]
  ).catch(() => []);
  return rows?.[0] || null;
}

async function listCommsRecipients(query, institutionId, type = "staff", search = "") {
  const t = String(type || "staff").toLowerCase();
  if (t === "parents" || t === "parent" || t === "guardians") {
    return listParentRecipients(query, institutionId, search);
  }
  if (t === "bom" || t === "board") {
    const rows = await listStaffRecipients(query, institutionId, search);
    return rows.filter((r) => /bom|board/i.test(String(r.role || "")));
  }
  if (t === "support" || t === "support_staff") {
    const rows = await listStaffRecipients(query, institutionId, search);
    return rows.filter((r) => /non_teaching|support|non teaching/i.test(String(r.role || "")));
  }
  if (t === "all") {
    const [staff, parents] = await Promise.all([
      listStaffRecipients(query, institutionId, search),
      listParentRecipients(query, institutionId, search)
    ]);
    const seen = new Set();
    return [...staff, ...parents].filter((r) => {
      const key = String(r.phone || r.full_name || "").trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return listStaffRecipients(query, institutionId, search);
}

async function claimPendingMessages(query, limit = 10) {
  const cap = Math.min(Math.max(Number(limit) || 10, 1), 50);
  await query(
    `UPDATE comms_messages SET status = 'pending', updated_at = NOW()
     WHERE status = 'processing' AND updated_at < DATE_SUB(NOW(), INTERVAL 5 MINUTE)`
  ).catch(() => {});
  const rows = await query(
    `SELECT m.*, p.provider_type, p.config_json AS provider_config, p.is_enabled AS provider_enabled
     FROM comms_messages m
     LEFT JOIN comms_providers p ON p.id = m.provider_id
     WHERE m.status IN ('pending','retry')
       AND (m.scheduled_for IS NULL OR m.scheduled_for <= NOW())
     ORDER BY FIELD(m.priority,'emergency','high','medium','low'), m.created_at ASC
     LIMIT ${cap}`
  ).catch(() => []);
  return rows || [];
}

async function cancelMessage(query, institutionId, messageId) {
  const msg = await getMessageById(query, institutionId, messageId);
  if (!msg) throw new Error("Message not found.");
  if (!["pending", "retry", "failed"].includes(msg.status)) {
    throw new Error("Only pending, retry, or failed messages can be cancelled.");
  }
  await updateMessageStatus(query, messageId, { status: "cancelled", last_error: "Cancelled by user." });
  return getMessageById(query, institutionId, messageId);
}

async function updatePendingMessage(query, institutionId, messageId, patch = {}) {
  const msg = await getMessageById(query, institutionId, messageId);
  if (!msg) throw new Error("Message not found.");
  if (!["pending", "retry", "failed"].includes(msg.status)) {
    throw new Error("Only pending, retry, or failed messages can be edited.");
  }
  const body = String(patch.rendered_body || patch.body || "").trim();
  let phone = null;
  if (patch.recipient_phone) {
    const digits = String(patch.recipient_phone).replace(/\D/g, "");
    if (digits.startsWith("254")) phone = `+${digits}`;
    else if (digits.startsWith("0")) phone = `+254${digits.slice(1)}`;
    else if (digits.length === 9) phone = `+254${digits}`;
    else phone = String(patch.recipient_phone).trim();
  }
  if (!body && !phone) throw new Error("Nothing to update.");
  const fields = [];
  const params = [];
  if (body) {
    fields.push("rendered_body = ?");
    params.push(body);
  }
  if (phone) {
    fields.push("recipient_phone = ?");
    params.push(phone);
  }
  fields.push("status = 'pending'", "last_error = NULL", "attempt_count = 0");
  params.push(messageId, institutionId);
  await query(
    `UPDATE comms_messages SET ${fields.join(", ")}, updated_at = NOW() WHERE id = ? AND institution_id = ?`,
    params
  );
  return getMessageById(query, institutionId, messageId);
}

async function dashboardSummary(query, institutionId) {
  const [today, pending, failed, delivered] = await Promise.all([
    query(
      `SELECT COUNT(*) AS c FROM comms_messages
       WHERE institution_id = ? AND DATE(created_at) = CURDATE()`,
      [institutionId]
    ).catch(() => [{ c: 0 }]),
    query(
      `SELECT COUNT(*) AS c FROM comms_messages
       WHERE institution_id = ? AND status IN ('pending','queued','processing','retry')`,
      [institutionId]
    ).catch(() => [{ c: 0 }]),
    query(
      `SELECT COUNT(*) AS c FROM comms_messages
       WHERE institution_id = ? AND status IN ('failed','expired','cancelled')`,
      [institutionId]
    ).catch(() => [{ c: 0 }]),
    query(
      `SELECT COUNT(*) AS c FROM comms_messages
       WHERE institution_id = ? AND status IN ('sent','delivered') AND DATE(COALESCE(delivered_at, sent_at, created_at)) = CURDATE()`,
      [institutionId]
    ).catch(() => [{ c: 0 }])
  ]);
  const provider = await getDefaultSmsProvider(query, institutionId);
  return {
    messages_today: Number(today?.[0]?.c || 0),
    pending: Number(pending?.[0]?.c || 0),
    failed: Number(failed?.[0]?.c || 0),
    delivered_today: Number(delivered?.[0]?.c || 0),
    provider: providerToApi(provider)
  };
}

module.exports = {
  ensureCommsTables,
  seedDefaultProvider,
  getDefaultSmsProvider,
  listProviders,
  getProviderById,
  updateProvider,
  updateProviderStatus,
  providerToApi,
  parseConfig,
  defaultProviderConfig,
  insertMessage,
  findRecentDuplicate,
  countSentToday,
  listMessages,
  getMessageById,
  updateMessageStatus,
  insertDeliveryLog,
  insertAuditLog,
  listStaffRecipients,
  listParentRecipients,
  listCommsRecipients,
  getRecipientsByIds,
  listStaffByAudienceRole,
  listCommsEvents,
  createCommsEvent,
  getCommsEventById,
  claimPendingMessages,
  cancelMessage,
  updatePendingMessage,
  dashboardSummary
};
