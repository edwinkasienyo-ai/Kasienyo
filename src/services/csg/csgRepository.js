"use strict";

let tablesReady = false;

async function ensureCsgTables(query) {
  if (tablesReady) return;
  const rows = await query(
    "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'csg_providers' LIMIT 1"
  ).catch(() => []);
  if (!rows?.length) {
    console.warn("[csg] csg_providers missing — run: node scripts/run-csg-migration.js");
  }
  tablesReady = true;
}

function parseJson(value, fallback = null) {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}

function relayConfigFromEnv() {
  return {
    relay_base_url: String(process.env.COMMS_SMS_RELAY_URL || "http://127.0.0.1:8081").replace(/\/+$/, ""),
    device_id: String(process.env.COMMS_SMS_DEVICE_ID || "").trim(),
    api_username: String(process.env.COMMS_SMS_API_USER || "").trim(),
    api_password: String(process.env.COMMS_SMS_API_PASSWORD || "").trim(),
    sim_slot: Number(process.env.COMMS_SMS_SIM_SLOT || 0),
    phone_number: String(process.env.COMMS_SMS_PHONE || "+254725757767").trim(),
    daily_limit: Number(process.env.COMMS_SMS_DAILY_LIMIT || 500),
    send_path: String(process.env.COMMS_SMS_SEND_PATH || "/3rdparty/v1/messages"),
    health_path: String(process.env.COMMS_SMS_HEALTH_PATH || "/3rdparty/v1/devices"),
    payload_style: String(process.env.COMMS_SMS_PAYLOAD_STYLE || "legacy").trim(),
    message_prefix: String(process.env.COMMS_SMS_MESSAGE_PREFIX || "IMIS SYSTEM").trim()
  };
}

async function seedDefaultProviders(query) {
  await ensureCsgTables(query);
  const providers = [
    {
      key: "imis-central-sms-gateway",
      name: "IMIS Central SMS Gateway (Android Relay)",
      type: "android_gateway",
      priority: 50,
      daily_limit: Number(process.env.COMMS_SMS_DAILY_LIMIT || 500),
      config: relayConfigFromEnv(),
      capabilities: { bulk: true, otp: true, transactional: true, androidRelay: true }
    },
    {
      key: "africas-talking",
      name: "Africa's Talking SMS",
      type: "api_gateway",
      priority: 10,
      daily_limit: 0,
      config: {},
      capabilities: { bulk: true, otp: true, transactional: true, apiGateway: true }
    },
    {
      key: "twilio",
      name: "Twilio SMS",
      type: "api_gateway",
      priority: 20,
      daily_limit: 0,
      config: {},
      capabilities: { bulk: false, otp: true, transactional: true, apiGateway: true }
    }
  ];
  for (const p of providers) {
    // eslint-disable-next-line no-await-in-loop
    const existing = await query(
      "SELECT id FROM csg_providers WHERE provider_key = ? LIMIT 1",
      [p.key]
    );
    if (existing?.length) continue;
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO csg_providers
        (provider_key, display_name, provider_type, enabled, priority, daily_limit, config_json, capabilities_json)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        p.key,
        p.name,
        p.type,
        p.priority,
        p.daily_limit,
        JSON.stringify(p.config),
        JSON.stringify(p.capabilities)
      ]
    );
  }
  await seedDefaultDevice(query);
}

async function seedDefaultDevice(query) {
  const deviceKey = String(process.env.COMMS_SMS_DEVICE_ID || "primary-relay").trim() || "primary-relay";
  const existing = await query(
    "SELECT id FROM csg_gateway_devices WHERE device_key = ? LIMIT 1",
    [deviceKey]
  );
  if (existing?.length) return;
  const providerRows = await query(
    "SELECT id FROM csg_providers WHERE provider_key = 'imis-central-sms-gateway' LIMIT 1"
  );
  const providerId = providerRows?.[0]?.id || null;
  const cfg = relayConfigFromEnv();
  await query(
    `INSERT INTO csg_gateway_devices
      (device_key, display_name, phone_number, provider_id, sim_slot, daily_limit, priority, status, config_json)
     VALUES (?, ?, ?, ?, ?, ?, 50, 'unknown', ?)`,
    [
      deviceKey,
      "Primary Android Gateway",
      cfg.phone_number,
      providerId,
      cfg.sim_slot,
      cfg.daily_limit || 500,
      JSON.stringify(cfg)
    ]
  );
}

async function listProviders(query) {
  await ensureCsgTables(query);
  return query(
    "SELECT * FROM csg_providers ORDER BY priority ASC, id ASC"
  );
}

async function getProviderByKey(query, providerKey) {
  const rows = await query(
    "SELECT * FROM csg_providers WHERE provider_key = ? LIMIT 1",
    [providerKey]
  );
  return rows?.[0] || null;
}

async function listDevices(query, institutionId = null) {
  await ensureCsgTables(query);
  const rows = await query(
    "SELECT d.*, p.provider_key, p.display_name AS provider_name FROM csg_gateway_devices d LEFT JOIN csg_providers p ON p.id = d.provider_id ORDER BY d.priority ASC, d.id ASC"
  );
  if (!institutionId) return rows;
  return rows.filter((d) => {
    const scope = parseJson(d.institution_scope, null);
    return !scope || (Array.isArray(scope) && scope.includes(Number(institutionId)));
  });
}

async function getDeviceByKey(query, deviceKey) {
  const rows = await query(
    "SELECT * FROM csg_gateway_devices WHERE device_key = ? LIMIT 1",
    [deviceKey]
  );
  return rows?.[0] || null;
}

async function upsertDeviceHeartbeat(query, deviceKey, payload = {}) {
  const device = await getDeviceByKey(query, deviceKey);
  if (!device) return null;
  await query(
    `UPDATE csg_gateway_devices SET
      status = ?, battery_pct = ?, signal_strength = ?,
      android_version = COALESCE(?, android_version),
      app_version = COALESCE(?, app_version),
      model = COALESCE(?, model),
      last_heartbeat_at = NOW(),
      updated_at = NOW()
     WHERE id = ?`,
    [
      payload.status || "online",
      payload.battery_pct ?? null,
      payload.signal_strength ?? null,
      payload.android_version || null,
      payload.app_version || null,
      payload.model || null,
      device.id
    ]
  );
  return device.id;
}

async function getCapacityToday(query, deviceId) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = await query(
    "SELECT * FROM csg_gateway_capacity WHERE device_id = ? AND capacity_date = ? LIMIT 1",
    [deviceId, today]
  );
  return rows?.[0] || null;
}

async function incrementCapacity(query, deviceId, { sent = 0, failed = 0 } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const deviceRows = await query("SELECT daily_limit FROM csg_gateway_devices WHERE id = ? LIMIT 1", [deviceId]);
  const dailyLimit = Number(deviceRows?.[0]?.daily_limit || 0);
  await query(
    `INSERT INTO csg_gateway_capacity (device_id, capacity_date, sent_count, failed_count, daily_limit)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       sent_count = sent_count + VALUES(sent_count),
       failed_count = failed_count + VALUES(failed_count),
       daily_limit = VALUES(daily_limit),
       updated_at = NOW()`,
    [deviceId, today, sent, failed, dailyLimit]
  );
}

async function pickHealthyDevice(query, institutionId = null) {
  const devices = await listDevices(query, institutionId);
  const today = new Date().toISOString().slice(0, 10);
  const candidates = [];
  for (const d of devices) {
    if (d.status === "disabled") continue;
    // eslint-disable-next-line no-await-in-loop
    const cap = await query(
      "SELECT sent_count, daily_limit FROM csg_gateway_capacity WHERE device_id = ? AND capacity_date = ? LIMIT 1",
      [d.id, today]
    );
    const sent = Number(cap?.[0]?.sent_count || 0);
    const limit = Number(d.daily_limit || 0);
    if (limit > 0 && sent >= limit) continue;
    candidates.push({ ...d, sent_today: sent, remaining: limit > 0 ? limit - sent : null });
  }
  candidates.sort((a, b) => {
    const pri = Number(a.priority || 100) - Number(b.priority || 100);
    if (pri !== 0) return pri;
    return Number(b.remaining ?? 999999) - Number(a.remaining ?? 999999);
  });
  return candidates[0] || null;
}

async function ensureInstitutionQuota(query, institutionId) {
  const rows = await query(
    "SELECT * FROM csg_institution_quota WHERE institution_id = ? LIMIT 1",
    [institutionId]
  );
  if (rows?.length) return rows[0];
  await query(
    `INSERT INTO csg_institution_quota (institution_id, daily_sms_limit, monthly_sms_limit, quota_date, quota_month)
     VALUES (?, 200, 5000, CURDATE(), DATE_FORMAT(CURDATE(), '%Y-%m'))`,
    [institutionId]
  );
  const created = await query(
    "SELECT * FROM csg_institution_quota WHERE institution_id = ? LIMIT 1",
    [institutionId]
  );
  return created?.[0] || null;
}

async function checkInstitutionQuota(query, institutionId) {
  const quota = await ensureInstitutionQuota(query, institutionId);
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  let sentToday = Number(quota.sent_today || 0);
  let sentMonth = Number(quota.sent_month || 0);
  if (String(quota.quota_date || "") !== today) sentToday = 0;
  if (String(quota.quota_month || "") !== month) sentMonth = 0;
  const dailyOk = sentToday < Number(quota.daily_sms_limit || 200);
  const monthlyOk = sentMonth < Number(quota.monthly_sms_limit || 5000);
  return { quota, sentToday, sentMonth, dailyOk, monthlyOk, allowed: dailyOk && monthlyOk };
}

async function incrementInstitutionQuota(query, institutionId) {
  await ensureInstitutionQuota(query, institutionId);
  await query(
    `UPDATE csg_institution_quota SET
      sent_today = IF(quota_date = CURDATE(), sent_today + 1, 1),
      sent_month = IF(quota_month = DATE_FORMAT(CURDATE(), '%Y-%m'), sent_month + 1, 1),
      quota_date = CURDATE(),
      quota_month = DATE_FORMAT(CURDATE(), '%Y-%m'),
      updated_at = NOW()
     WHERE institution_id = ?`,
    [institutionId]
  );
}

async function insertMessage(query, row) {
  const result = await query(
    `INSERT INTO csg_messages
      (institution_id, provider_key, device_id, message_type, priority, recipient_phone,
       rendered_body, idempotency_key, status, max_attempts, comms_message_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      row.institution_id,
      row.provider_key || null,
      row.device_id || null,
      row.message_type || "manual",
      row.priority || "normal",
      row.recipient_phone,
      row.rendered_body,
      row.idempotency_key || null,
      row.status || "pending",
      row.max_attempts || 3,
      row.comms_message_id || null
    ]
  );
  return result?.insertId || result?.[0]?.insertId;
}

async function findDuplicate(query, idempotencyKey) {
  if (!idempotencyKey) return null;
  const rows = await query(
    `SELECT id, status FROM csg_messages
     WHERE idempotency_key = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)
     ORDER BY id DESC LIMIT 1`,
    [idempotencyKey]
  );
  return rows?.[0] || null;
}

async function claimPendingMessages(query, limit = 10, criticalOnly = false) {
  const cap = Math.max(1, Math.min(50, Number(limit) || 10));
  const priorityFilter = criticalOnly
    ? "AND priority = 'critical'"
    : "AND priority != 'critical'";
  const rows = await query(
    `SELECT * FROM csg_messages
     WHERE status IN ('pending','queued','retrying')
     ${priorityFilter}
     ORDER BY FIELD(priority,'critical','high','normal','low'), created_at ASC
     LIMIT ${cap}`
  );
  if (!rows?.length) return [];
  const ids = rows.map((r) => r.id);
  await query(
    `UPDATE csg_messages SET status = 'processing', updated_at = NOW()
     WHERE id IN (${ids.map(() => "?").join(",")}) AND status IN ('pending','queued','retrying')`,
    ids
  );
  return rows;
}

async function updateMessageStatus(query, id, patch) {
  const fields = [];
  const vals = [];
  for (const [k, v] of Object.entries(patch)) {
    fields.push(`${k} = ?`);
    vals.push(v);
  }
  if (!fields.length) return;
  vals.push(id);
  await query(`UPDATE csg_messages SET ${fields.join(", ")}, updated_at = NOW() WHERE id = ?`, vals);
}

async function listMessages(query, institutionId, { status, limit = 50, offset = 0 } = {}) {
  const params = [institutionId];
  const cap = Math.min(200, Math.max(1, Number(limit) || 50));
  const off = Math.max(0, Number(offset) || 0);
  let sql = "SELECT * FROM csg_messages WHERE institution_id = ?";
  if (status) {
    sql += " AND status = ?";
    params.push(status);
  }
  sql += ` ORDER BY created_at DESC LIMIT ${cap} OFFSET ${off}`;
  return query(sql, params);
}

async function getMessageById(query, institutionId, id) {
  const rows = await query(
    "SELECT * FROM csg_messages WHERE id = ? AND institution_id = ? LIMIT 1",
    [id, institutionId]
  );
  return rows?.[0] || null;
}

async function insertAudit(query, row) {
  await query(
    `INSERT INTO csg_audit_log (institution_id, action, actor_user_id, entity_type, entity_id, ip_address, detail_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      row.institution_id ?? null,
      row.action,
      row.actor_user_id ?? null,
      row.entity_type ?? null,
      row.entity_id ?? null,
      row.ip_address ?? null,
      row.detail_json ? JSON.stringify(row.detail_json) : null
    ]
  );
}

async function insertOtpAudit(query, row) {
  await query(
    `INSERT INTO csg_otp_audit (institution_id, phone_masked, event, provider_key, detail_json)
     VALUES (?, ?, ?, ?, ?)`,
    [
      row.institution_id ?? null,
      row.phone_masked ?? null,
      row.event,
      row.provider_key ?? null,
      row.detail_json ? JSON.stringify(row.detail_json) : null
    ]
  );
}

async function listTemplates(query, institutionId) {
  return query(
    "SELECT * FROM csg_templates WHERE institution_id = ? AND is_active = 1 ORDER BY category, name",
    [institutionId]
  );
}

async function upsertTemplate(query, institutionId, payload) {
  const existing = await query(
    "SELECT id, version FROM csg_templates WHERE institution_id = ? AND template_key = ? AND is_active = 1 LIMIT 1",
    [institutionId, payload.template_key]
  );
  if (existing?.length) {
    await query(
      `UPDATE csg_templates SET name = ?, category = ?, body_template = ?, variables_json = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        payload.name,
        payload.category || "general",
        payload.body_template,
        payload.variables_json ? JSON.stringify(payload.variables_json) : null,
        existing[0].id
      ]
    );
    return existing[0].id;
  }
  const result = await query(
    `INSERT INTO csg_templates
      (institution_id, template_key, category, name, body_template, variables_json, created_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      institutionId,
      payload.template_key,
      payload.category || "general",
      payload.name,
      payload.body_template,
      payload.variables_json ? JSON.stringify(payload.variables_json) : null,
      payload.created_by_user_id || null
    ]
  );
  return result?.insertId;
}

async function analyticsSummary(query, institutionId) {
  const rows = await query(
    `SELECT
       COUNT(*) AS total,
       SUM(status IN ('delivered','sent')) AS delivered,
       SUM(status = 'failed') AS failed,
       SUM(message_type = 'otp') AS otp_count,
       SUM(priority = 'critical') AS critical_count
     FROM csg_messages
     WHERE institution_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY)`,
    [institutionId]
  );
  return rows?.[0] || {};
}

async function queueStats(query, institutionId = null) {
  const params = [];
  let sql = `SELECT
    SUM(status IN ('pending','queued','retrying')) AS pending,
    SUM(status IN ('processing','sending')) AS processing,
    SUM(status IN ('delivered','sent')) AS sent,
    SUM(status = 'failed') AS failed,
    SUM(DATE(created_at) = CURDATE()) AS today
    FROM csg_messages`;
  if (institutionId) {
    sql += " WHERE institution_id = ?";
    params.push(institutionId);
  }
  const rows = await query(sql, params);
  return rows?.[0] || {};
}

async function seedDefaultTemplates(query, institutionId) {
  if (!institutionId) return;
  const templates = [
    {
      template_key: "staff_notice",
      category: "general",
      name: "Staff Notice",
      body_template: "IMIS SYSTEM:\nDear {{name}}, {{message}}",
      variables_json: { name: "Recipient name", message: "Notice text" }
    },
    {
      template_key: "meeting_invite",
      category: "events",
      name: "Meeting Invite",
      body_template: "IMIS SYSTEM:\nYou are invited: {{title}} on {{date}} at {{venue}}.",
      variables_json: { title: "Event title", date: "Date/time", venue: "Location" }
    },
    {
      template_key: "otp_notice",
      category: "otp",
      name: "OTP Notice",
      body_template: "THE-IMIS verification code: {{code}}. Expires in 5 minutes. Do not share.",
      variables_json: { code: "6-digit code" }
    }
  ];
  for (const t of templates) {
    // eslint-disable-next-line no-await-in-loop
    const existing = await query(
      "SELECT id FROM csg_templates WHERE institution_id = ? AND template_key = ? AND is_active = 1 LIMIT 1",
      [institutionId, t.template_key]
    );
    if (existing?.length) continue;
    // eslint-disable-next-line no-await-in-loop
    await query(
      `INSERT INTO csg_templates
        (institution_id, template_key, category, name, body_template, variables_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [institutionId, t.template_key, t.category, t.name, t.body_template, JSON.stringify(t.variables_json)]
    );
  }
}

module.exports = {
  ensureCsgTables,
  seedDefaultProviders,
  parseJson,
  relayConfigFromEnv,
  listProviders,
  getProviderByKey,
  listDevices,
  getDeviceByKey,
  upsertDeviceHeartbeat,
  getCapacityToday,
  incrementCapacity,
  pickHealthyDevice,
  ensureInstitutionQuota,
  checkInstitutionQuota,
  incrementInstitutionQuota,
  insertMessage,
  findDuplicate,
  claimPendingMessages,
  updateMessageStatus,
  listMessages,
  getMessageById,
  insertAudit,
  insertOtpAudit,
  listTemplates,
  upsertTemplate,
  analyticsSummary,
  queueStats,
  seedDefaultTemplates
};
