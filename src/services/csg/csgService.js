"use strict";

const {
  ensureCsgTables,
  seedDefaultProviders,
  checkInstitutionQuota,
  incrementInstitutionQuota,
  insertMessage,
  findDuplicate,
  insertOtpAudit,
  pickHealthyDevice,
  incrementCapacity
} = require("./csgRepository");
const { isCsgEnabled, resolveProviderChain, sendViaChain } = require("./providerRegistry");

function maskPhone(phone) {
  const p = String(phone || "");
  if (p.length < 6) return "***";
  return `${p.slice(0, 4)}***${p.slice(-2)}`;
}

function buildIdempotencyKey({ institutionId, templateKey, recipient, body }) {
  const crypto = require("crypto");
  const raw = [institutionId, templateKey || "", recipient, body].join("|");
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 48);
}

async function ensureReady(query) {
  await ensureCsgTables(query);
  await seedDefaultProviders(query);
}

async function enqueueMessage(query, {
  institutionId,
  recipientPhone,
  body,
  messageType = "manual",
  priority = "normal",
  idempotencyKey = null,
  commsMessageId = null
}) {
  await ensureReady(query);
  const quota = await checkInstitutionQuota(query, institutionId);
  if (!quota.allowed) {
    throw new Error("Institution SMS quota exceeded for today or this month.");
  }
  const idem = idempotencyKey || buildIdempotencyKey({
    institutionId,
    recipient: recipientPhone,
    body
  });
  const dup = await findDuplicate(query, idem);
  if (dup && !["failed", "cancelled", "expired"].includes(dup.status)) {
    return { id: dup.id, duplicate: true };
  }
  const device = messageType !== "otp" ? await pickHealthyDevice(query, institutionId) : null;
  const id = await insertMessage(query, {
    institution_id: institutionId,
    device_id: device?.id || null,
    message_type: messageType,
    priority,
    recipient_phone: recipientPhone,
    rendered_body: body,
    idempotency_key: idem,
    status: priority === "critical" ? "queued" : "pending",
    comms_message_id: commsMessageId
  });
  return { id, duplicate: false };
}

async function sendCriticalSync(query, {
  institutionId = 0,
  to,
  body,
  messageType = "otp"
}) {
  if (!isCsgEnabled()) {
    const smsService = require("../smsService");
    await smsService.sendTransactionalSms({ to, text: body, skipQueue: true });
    return { success: true, providerKey: "legacy-smsService" };
  }
  await ensureReady(query);
  const chain = await resolveProviderChain(query, { messageType, institutionId });
  const result = await sendViaChain(chain, { to, body, meta: { critical: true } });
  if (institutionId) {
    await incrementInstitutionQuota(query, institutionId).catch(() => {});
  }
  await insertOtpAudit(query, {
    institution_id: institutionId || null,
    phone_masked: maskPhone(to),
    event: "sent",
    provider_key: result.providerKey,
    detail_json: { messageType }
  }).catch(() => {});
  return result;
}

async function processMessageRow(query, row) {
  const chain = await resolveProviderChain(query, {
    messageType: row.message_type,
    institutionId: row.institution_id
  });
  const attempt = Number(row.attempt_count || 0) + 1;
  const { updateMessageStatus } = require("./csgRepository");
  await updateMessageStatus(query, row.id, { attempt_count: attempt, status: "sending" });
  try {
    const result = await sendViaChain(chain, {
      to: row.recipient_phone,
      body: row.rendered_body,
      meta: { messageId: row.id }
    });
    const now = new Date();
    await updateMessageStatus(query, row.id, {
      status: "delivered",
      provider_key: result.providerKey,
      sent_at: now,
      delivered_at: now,
      last_error: null
    });
    if (row.device_id) {
      await incrementCapacity(query, row.device_id, { sent: 1 });
    }
    if (row.institution_id) {
      await incrementInstitutionQuota(query, row.institution_id).catch(() => {});
    }
    return result;
  } catch (err) {
    const maxAttempts = Number(row.max_attempts || 3);
    const status = attempt >= maxAttempts ? "failed" : "retrying";
    await updateMessageStatus(query, row.id, {
      status,
      last_error: String(err.message || err).slice(0, 500)
    });
    if (row.device_id && status === "failed") {
      await incrementCapacity(query, row.device_id, { failed: 1 });
    }
    throw err;
  }
}

async function getHealthSummary(query) {
  await ensureReady(query);
  const { listProviders, listDevices } = require("./csgRepository");
  const { getCapacityDashboard } = require("./csgCapacityService");
  const { getProviderInstance } = require("./providerRegistry");
  const providers = await listProviders(query);
  const providerHealth = [];
  for (const p of providers) {
    const inst = getProviderInstance(p.provider_key, require("./csgRepository").parseJson(p.config_json, {}));
    let health = { online: false };
    if (inst?.healthCheck) {
      // eslint-disable-next-line no-await-in-loop
      health = await inst.healthCheck().catch(() => ({ online: false }));
    }
    providerHealth.push({
      provider_key: p.provider_key,
      display_name: p.display_name,
      enabled: Boolean(p.enabled),
      online: Boolean(health.online),
      detail: health.detail || null
    });
  }
  const deviceRows = await listDevices(query);
  const capacity = await getCapacityDashboard(query);
  const cfg = require("./csgRepository").relayConfigFromEnv();
  const gatewayOnline = deviceRows.some((d) => d.status === "online")
    || providerHealth.some((p) => p.provider_key === "imis-central-sms-gateway" && p.online);
  return {
    enabled: isCsgEnabled(),
    gateway_online: gatewayOnline,
    line_number: cfg.phone_number,
    message_branding: cfg.message_prefix || "IMIS SYSTEM",
    providers: providerHealth,
    devices: capacity.length ? capacity : deviceRows.map((d) => ({
      device_key: d.device_key,
      display_name: d.display_name,
      phone_number: d.phone_number,
      status: d.status,
      daily_limit: d.daily_limit,
      sent_today: 0,
      remaining_today: d.daily_limit,
      last_heartbeat_at: d.last_heartbeat_at,
      battery_pct: d.battery_pct,
      signal_strength: d.signal_strength,
      model: d.model,
      app_version: d.app_version
    }))
  };
}

async function getFullDashboard(query, institutionId) {
  const { runDeviceSyncTick } = require("./csgDeviceSyncService");
  const { getCapacityForecast } = require("./csgCapacityService");
  const {
    analyticsSummary,
    queueStats,
    listTemplates,
    seedDefaultTemplates,
    ensureInstitutionQuota
  } = require("./csgRepository");
  await ensureReady(query);
  if (institutionId) {
    await seedDefaultTemplates(query, institutionId).catch(() => {});
    await ensureInstitutionQuota(query, institutionId).catch(() => {});
  }
  const sync = await runDeviceSyncTick(query);
  const health = await getHealthSummary(query);
  const forecast = await getCapacityForecast(query);
  return {
    health,
    forecast,
    sync,
    analytics: institutionId ? await analyticsSummary(query, institutionId) : {},
    queue: await queueStats(query, institutionId || null),
    templates: institutionId ? await listTemplates(query, institutionId) : [],
    how_it_works: {
      line: health.line_number,
      sender_on_phone: health.line_number,
      text_prefix: `${health.message_branding}:`,
      staff_sms: "Communication Center → SMS tab → queue → Android phone → Safaricom SIM",
      otp_path: "Login OTP → CSG critical lane → Africa's Talking first, then phone fallback",
      note: "Recipients see the phone number as sender; IMIS SYSTEM appears inside the message body."
    }
  };
}

module.exports = {
  isEnabled: isCsgEnabled,
  ensureReady,
  enqueueMessage,
  sendCriticalSync,
  processMessageRow,
  getHealthSummary,
  getFullDashboard,
  buildIdempotencyKey,
  maskPhone
};
