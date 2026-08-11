"use strict";

const {
  ensureCommsTables,
  seedDefaultProvider,
  getDefaultSmsProvider,
  listProviders,
  getProviderById,
  updateProvider,
  updateProviderStatus,
  providerToApi,
  parseConfig,
  insertMessage,
  findRecentDuplicate,
  countSentToday,
  listMessages,
  getMessageById,
  updateMessageStatus,
  insertDeliveryLog,
  insertAuditLog,
  listStaffRecipients,
  listCommsRecipients,
  cancelMessage,
  updatePendingMessage,
  dashboardSummary,
  getRecipientsByIds,
  listStaffByAudienceRole,
  listCommsEvents,
  createCommsEvent,
  getCommsEventById
} = require("./commsRepository");
const { AndroidSmsGatewayRelayAdapter } = require("./adapters/androidSmsGatewayRelayAdapter");

function normalizePhoneKenya(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("254") && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith("0") && digits.length >= 10) return `+254${digits.slice(1)}`;
  if (digits.length === 9) return `+254${digits}`;
  if (String(raw || "").trim().startsWith("+")) return String(raw).trim();
  return digits ? `+${digits}` : "";
}

function smsSegments(text) {
  const len = String(text || "").length;
  if (!len) return { chars: 0, segments: 0 };
  const single = 160;
  const multi = 153;
  if (len <= single) return { chars: len, segments: 1 };
  return { chars: len, segments: Math.ceil(len / multi) };
}

function buildAdapter(providerRow) {
  const type = String(providerRow?.provider_type || "").toLowerCase();
  if (type === "android_sms_gateway_relay") {
    try {
      const { isCsgEnabled, getProviderInstance } = require("../csg/providerRegistry");
      if (isCsgEnabled()) {
        const csg = getProviderInstance("imis-central-sms-gateway");
        if (csg) return csg;
      }
    } catch (_) { /* fall through to direct adapter */ }
    return new AndroidSmsGatewayRelayAdapter(providerRow);
  }
  throw new Error(`Unsupported provider type: ${providerRow?.provider_type}`);
}

function applySmsMessageBranding(body, cfg = {}) {
  const text = String(body || "").trim();
  if (!text) return text;
  const prefix = String(cfg.message_prefix || process.env.COMMS_SMS_MESSAGE_PREFIX || "IMIS SYSTEM").trim();
  if (!prefix) return text;
  const tag = prefix.endsWith(":") ? prefix : `${prefix}:`;
  const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`^${esc}`, "i").test(text)) return text;
  return `${tag}\n${text}`;
}

async function ensureInstitutionComms(query, institutionId) {
  await ensureCommsTables(query);
  await seedDefaultProvider(query, institutionId);
}

async function flushMessageQueue(query) {
  try {
    const { runCommsWorkerTick } = require("./commsWorker");
    await runCommsWorkerTick(query);
  } catch (err) {
    console.warn("[comms_flush]", err.message || err);
  }
}

function scheduleFlushMessageQueue(query) {
  setImmediate(() => {
    flushMessageQueue(query).catch((err) => {
      console.warn("[comms_flush_schedule]", err.message || err);
    });
  });
}

async function queueStaffSms(query, {
  institutionId,
  userId,
  staffRecipients = [],
  recipients = null,
  recipientType = "staff",
  body,
  priority = "medium",
  actorUserId,
  ipAddress
}) {
  await ensureInstitutionComms(query, institutionId);
  const provider = await getDefaultSmsProvider(query, institutionId);
  if (!provider) throw new Error("No enabled SMS provider configured.");

  const cfg = parseConfig(provider);
  const brandedBody = applySmsMessageBranding(body, cfg);
  const dailyLimit = Number(cfg.daily_limit || 0);
  const unlimited = dailyLimit <= 0;
  const sentToday = unlimited ? 0 : await countSentToday(query, institutionId, provider.id);
  const atLimit = !unlimited && sentToday >= dailyLimit;

  const messageIds = [];
  const skipped = [];
  const rows = Array.isArray(recipients) && recipients.length ? recipients : staffRecipients;
  const type = String(recipientType || "staff").toLowerCase();

  for (const recipient of rows) {
    const phone = normalizePhoneKenya(recipient.phone);
    if (!phone || phone.length < 12) {
      skipped.push({ recipient, reason: "Missing or invalid phone number." });
      continue;
    }
    const dupId = await findRecentDuplicate(query, institutionId, phone, brandedBody);
    if (dupId) {
      skipped.push({ recipient, reason: "Duplicate message queued within the last 60 seconds." });
      continue;
    }
    const messageId = await insertMessage(query, {
      institution_id: institutionId,
      channel: "sms",
      provider_id: provider.id,
      recipient_type: type === "parents" ? "parent" : type,
      recipient_id: recipient.id || recipient.learner_id || null,
      recipient_phone: phone,
      rendered_body: brandedBody,
      status: "pending",
      priority,
      max_attempts: Number(cfg.max_retries || 3),
      created_by_user_id: actorUserId
    });
    await insertDeliveryLog(query, messageId, "submitted", null);
    messageIds.push(messageId);
  }

  await insertAuditLog(query, {
    institution_id: institutionId,
    action: "messages.queue",
    actor_user_id: actorUserId,
    ip_address: ipAddress,
    channel: "sms",
    status: atLimit ? "daily_limit_reached" : "queued",
    detail_json: { count: messageIds.length, skipped: skipped.length, dailyLimit, sentToday }
  });

  if (messageIds.length) {
    scheduleFlushMessageQueue(query);
  }

  return {
    messageIds,
    skipped,
    dailyLimitReached: atLimit,
    sentToday,
    dailyLimit
  };
}

async function retryMessage(query, institutionId, messageId, actorUserId, ipAddress) {
  const msg = await getMessageById(query, institutionId, messageId);
  if (!msg) throw new Error("Message not found.");
  if (!["failed", "expired", "cancelled", "pending", "retry"].includes(msg.status)) {
    throw new Error("This message cannot be resent.");
  }
  await updateMessageStatus(query, messageId, {
    status: "pending",
    attempt_count: 0,
    last_error: null
  });
  await insertAuditLog(query, {
    institution_id: institutionId,
    action: "messages.retry",
    actor_user_id: actorUserId,
    ip_address: ipAddress,
    channel: msg.channel,
    message_id: messageId,
    status: "retry"
  });
  scheduleFlushMessageQueue(query);
  return getMessageById(query, institutionId, messageId);
}

async function pingProvider(query, institutionId, providerId) {
  const row = await getProviderById(query, institutionId, providerId);
  if (!row) throw new Error("Provider not found.");
  const adapter = buildAdapter(row);
  const health = typeof adapter.checkHealth === "function"
    ? await adapter.checkHealth().catch(() => ({ online: false, lastSeen: new Date() }))
    : { online: false, lastSeen: new Date() };
  await updateProviderStatus(
    query,
    providerId,
    health.online ? "online" : "offline",
    health.lastSeen || new Date()
  );
  return health;
}

async function dashboardSummaryWithHealth(query, institutionId) {
  const summary = await dashboardSummary(query, institutionId);
  const provider = await getDefaultSmsProvider(query, institutionId);
  if (provider?.id) {
    try {
      const health = await pingProvider(query, institutionId, provider.id);
      summary.provider = { ...summary.provider, status: health.online ? "online" : "offline", last_seen_at: health.lastSeen || new Date().toISOString() };
    } catch (_) { /* keep cached status */ }
  }
  return summary;
}

async function testProviderSms(query, institutionId, providerId, testPhone, actorUserId, ipAddress) {
  const row = await getProviderById(query, institutionId, providerId);
  if (!row) throw new Error("Provider not found.");
  const phone = normalizePhoneKenya(testPhone);
  if (!phone) throw new Error("Valid test phone number required.");

  const result = await queueStaffSms(query, {
    institutionId,
    staffRecipients: [{ id: actorUserId, phone, name: "Test" }],
    body: "IMIS Communication Center — provider test SMS.",
    priority: "emergency",
    actorUserId,
    ipAddress
  });

  await insertAuditLog(query, {
    institution_id: institutionId,
    action: "providers.test_sms",
    actor_user_id: actorUserId,
    ip_address: ipAddress,
    channel: "sms",
    message_id: result.messageIds[0] || null,
    status: "queued"
  });

  return result;
}

async function broadcastInstitutionAnnouncement(query, {
  institutionId,
  title,
  message,
  audienceRole = "ALL",
  deliverySms = false,
  deliveryEmail = false,
  actorUserId,
  ipAddress
}) {
  await ensureInstitutionComms(query, institutionId);
  const subject = String(title || "").trim();
  const body = String(message || "").trim();
  if (!subject || !body) throw new Error("Title and message are required.");

  const insert = await query(
    `INSERT INTO communication_announcements
      (institution_id, title, message, audience, start_date, end_date, created_by_user_id)
     VALUES (?, ?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), ?)`,
    [institutionId, subject, body, String(audienceRole || "ALL"), actorUserId || null]
  ).catch((err) => {
    throw new Error(err.message || "Could not save announcement.");
  });

  const result = {
    announcement_id: insert?.insertId || null,
    sms: null,
    email: null
  };

  if (deliverySms) {
    const staff = await listStaffByAudienceRole(query, institutionId, audienceRole);
    const recipients = staff.filter((s) => normalizePhoneKenya(s.phone));
    if (!recipients.length) {
      throw new Error("No staff with valid phone numbers matched the selected audience.");
    }
    result.sms = await queueStaffSms(query, {
      institutionId,
      staffRecipients: recipients.map((s) => ({ id: s.id, phone: s.phone, name: s.full_name })),
      body: `${subject}\n\n${body}`,
      priority: "high",
      actorUserId,
      ipAddress
    });
  }

  if (deliveryEmail) {
    result.email = { queued: true, note: "Email delivery uses institution SMTP when configured." };
  }

  await insertAuditLog(query, {
    institution_id: institutionId,
    action: "announcements.broadcast",
    actor_user_id: actorUserId,
    ip_address: ipAddress,
    channel: deliverySms && deliveryEmail ? "both" : deliverySms ? "sms" : "dashboard",
    status: "queued",
    detail_json: { announcement_id: result.announcement_id, audience: audienceRole, deliverySms, deliveryEmail }
  });

  return result;
}

async function inviteStaffToEvent(query, institutionId, eventId, actorUserId, ipAddress) {
  const event = await getCommsEventById(query, institutionId, eventId);
  if (!event) throw new Error("Event not found.");
  const when = event.starts_at ? String(event.starts_at).replace("T", " ").slice(0, 16) : "TBC";
  const venue = event.venue ? ` at ${event.venue}` : "";
  const body = `${event.title}${venue}\nDate: ${when}${event.description ? `\n\n${event.description}` : ""}`;
  const staff = await listStaffByAudienceRole(query, institutionId, event.audience || "ALL");
  const recipients = staff.filter((s) => normalizePhoneKenya(s.phone));
  if (!recipients.length) throw new Error("No staff with valid phone numbers for this event audience.");
  const sms = await queueStaffSms(query, {
    institutionId,
    staffRecipients: recipients.map((s) => ({ id: s.id, phone: s.phone, name: s.full_name })),
    body,
    priority: "high",
    actorUserId,
    ipAddress
  });
  await insertAuditLog(query, {
    institution_id: institutionId,
    action: "events.invite_sms",
    actor_user_id: actorUserId,
    ip_address: ipAddress,
    channel: "sms",
    status: "queued",
    detail_json: { event_id: eventId, count: sms.messageIds?.length || 0 }
  });
  return { event, sms };
}

module.exports = {
  ensureInstitutionComms,
  normalizePhoneKenya,
  smsSegments,
  buildAdapter,
  queueStaffSms,
  retryMessage,
  pingProvider,
  testProviderSms,
  listProviders,
  getProviderById,
  updateProvider,
  providerToApi,
  listMessages,
  getMessageById,
  listStaffRecipients,
  listCommsRecipients,
  flushMessageQueue,
  scheduleFlushMessageQueue,
  dashboardSummaryWithHealth,
  cancelMessage,
  updatePendingMessage,
  applySmsMessageBranding,
  broadcastInstitutionAnnouncement,
  inviteStaffToEvent,
  listCommsEvents,
  createCommsEvent,
  getCommsEventById,
  getRecipientsByIds,
  dashboardSummary,
  parseConfig
};
