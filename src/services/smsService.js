"use strict";

const { query } = require("../config/db");
const redisService = require("./redisService");
const {
  applySmsEnvNormalization,
  getSmsEnvConfig,
  validateSmsStartupConfig,
  getSmsConfigForApi
} = require("./smsEnvConfig");

const SMS_FETCH_TIMEOUT_MS = Math.max(5000, Number(process.env.SMS_FETCH_TIMEOUT_MS || 25000));
const SMS_MAX_RETRIES = Math.max(1, Number(process.env.SMS_RETRY_ATTEMPTS || process.env.SMS_MAX_RETRIES || 3));
const SMS_RETRY_BASE_MS = Math.max(
  200,
  Number(process.env.SMS_RETRY_DELAY_SECONDS || 10) * 1000 || Number(process.env.SMS_RETRY_BASE_MS || 800)
);
const SMS_QUEUE_KEY = String(process.env.SMS_REDIS_QUEUE_KEY || "imis:sms:queue");
const SMS_DEAD_LETTER_KEY = String(process.env.SMS_REDIS_DEAD_LETTER_KEY || "imis:sms:dead-letter");
const SMS_QUEUE_WORKER_ENABLED = String(process.env.SMS_QUEUE_WORKER_ENABLED || "true").toLowerCase() !== "false";

let smsServiceInitialized = false;
let smsStartupValidation = null;
const rateLimitMinute = new Map();
const rateLimitHour = new Map();

function refreshSmsStartupState() {
  applySmsEnvNormalization();
  smsStartupValidation = validateSmsStartupConfig();
  smsServiceInitialized = Boolean(smsStartupValidation.valid);
  return smsStartupValidation;
}

refreshSmsStartupState();

function isSmsServiceInitialized() {
  return smsServiceInitialized;
}
let systemConfigServiceRef = null;
function getSystemConfigService() {
  if (!systemConfigServiceRef) {
    try {
      // eslint-disable-next-line global-require
      systemConfigServiceRef = require("./systemConfigService");
    } catch (_) {
      systemConfigServiceRef = null;
    }
  }
  return systemConfigServiceRef;
}

async function withRuntimeEnvOverlay(fn) {
  const svc = getSystemConfigService();
  if (!svc?.getEffectiveEnv) return fn();
  const effective = await svc.getEffectiveEnv();
  const backup = {};
  for (const [key, value] of Object.entries(effective)) {
    if (value === undefined) continue;
    if (String(process.env[key] || "") !== String(value)) {
      backup[key] = process.env[key];
      process.env[key] = value;
    }
  }
  try {
    return await fn();
  } finally {
    for (const [key, prev] of Object.entries(backup)) {
      if (prev === undefined) delete process.env[key];
      else process.env[key] = prev;
    }
  }
}

function truthyEnv(value) {
  return ["1", "true", "yes", "on"].includes(String(value ?? "").trim().toLowerCase());
}

/** Resolve AT credentials from env (no hardcoded values). */
function resolveAtCredentials() {
  refreshSmsStartupState();
  const cfg = getSmsEnvConfig();
  return {
    username: cfg.username,
    apiKey: cfg.apiKey,
    from: cfg.senderId || cfg.defaultSender,
    defaultSender: cfg.defaultSender,
    fallbackSender: cfg.fallbackSender,
    isSandbox: cfg.sandbox,
    provider: cfg.provider,
    enabled: cfg.enabled
  };
}

function isAfricasTalkingProvider() {
  return String(getSmsEnvConfig().provider || "africastalking").toLowerCase() === "africastalking";
}

function twilioSmsReady() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
}

function africasTalkingReady() {
  const cfg = getSmsEnvConfig();
  if (!cfg.enabled) return false;
  if (cfg.provider !== "africastalking") return false;
  if (!smsServiceInitialized) return false;
  if (!cfg.username || !cfg.apiKey) return false;
  if (cfg.sandbox) return true;
  return Boolean(cfg.senderId || cfg.defaultSender);
}

function smsChannelReady() {
  if (!getSmsEnvConfig().enabled) return false;
  if (isAfricasTalkingProvider()) return africasTalkingReady();
  return africasTalkingReady() || twilioSmsReady();
}

function normalizeSmsDestination(value) {
  let phone = String(value || "").trim().replace(/[\s\-()]/g, "");
  if (!phone) return null;
  if (phone.startsWith("00")) {
    phone = `+${phone.slice(2)}`;
  } else if (phone.startsWith("0") && phone.length === 10) {
    phone = `+254${phone.slice(1)}`;
  } else if (/^254\d{9}$/.test(phone)) {
    phone = `+${phone}`;
  } else if (/^7\d{8}$/.test(phone)) {
    phone = `+254${phone}`;
  } else if (/^1\d{8}$/.test(phone)) {
    phone = `+254${phone}`;
  } else if (!phone.startsWith("+") && /^\d+$/.test(phone)) {
    phone = `+${phone}`;
  }
  return phone;
}

/** Validate Kenyan mobile numbers (+2547..., +2541...). */
function isValidKenyanPhone(value) {
  const normalized = normalizeSmsDestination(value);
  if (!normalized) return false;
  return /^\+254[17]\d{8}$/.test(normalized);
}

function maskMessageForLog(message) {
  const cfg = getSmsEnvConfig();
  let text = String(message || "");
  if (cfg.maskOtpInLogs) {
    text = text.replace(/\b\d{4,8}\b/g, "******");
    text = text.replace(/code:\s*\S+/gi, "code: ******");
  }
  return text.slice(0, 920);
}

function checkSmsRateLimit() {
  const cfg = getSmsEnvConfig();
  const minuteKey = String(Math.floor(Date.now() / 60000));
  const hourKey = String(Math.floor(Date.now() / 3600000));
  const minuteCount = (rateLimitMinute.get(minuteKey) || 0) + 1;
  const hourCount = (rateLimitHour.get(hourKey) || 0) + 1;
  if (minuteCount > cfg.rateLimitPerMinute) {
    throw new Error(`SMS rate limit exceeded (${cfg.rateLimitPerMinute}/minute).`);
  }
  if (hourCount > cfg.rateLimitPerHour) {
    throw new Error(`SMS rate limit exceeded (${cfg.rateLimitPerHour}/hour).`);
  }
  rateLimitMinute.set(minuteKey, minuteCount);
  rateLimitHour.set(hourKey, hourCount);
}

function isInvalidSenderResponse(json = {}) {
  const msg = String(json?.SMSMessageData?.Message || json?.message || "").trim();
  return /^invalidsenderid$/i.test(msg) || /invalid sender/i.test(msg) || /sender id/i.test(msg.toLowerCase()) && /invalid|not found|unapproved/i.test(msg.toLowerCase());
}

function assertAtSmsAccepted(json) {
  const topMessage = String(json?.SMSMessageData?.Message || "").trim();
  if (isInvalidSenderResponse(json)) {
    const err = new Error(
      `Sender ID not approved yet (${topMessage || "InvalidSenderId"}). Africa's Talking will retry with the platform default sender.`
    );
    err.errorType = "sender_id_error";
    err.senderIdError = true;
    err.providerResponse = json;
    throw err;
  }

  const recipients = json?.SMSMessageData?.Recipients || [];
  if (!recipients.length && topMessage && !/^sent$/i.test(topMessage)) {
    const err = new Error(`Africa's Talking rejected SMS: ${topMessage}`);
    err.errorType = isInvalidSenderResponse(json) ? "sender_id_error" : "provider_error";
    err.senderIdError = isInvalidSenderResponse(json);
    err.providerResponse = json;
    throw err;
  }

  const failed = recipients.filter((r) => {
    const code = Number(r.statusCode || 0);
    const status = String(r.status || "").toLowerCase();
    return code >= 400 || status.includes("fail") || status.includes("invalid") || status.includes("blacklist");
  });
  if (recipients.length && failed.length === recipients.length) {
    const first = failed[0] || {};
    const status = String(first.status || "failed");
    if (/blacklist/i.test(status)) {
      const err = new Error(
        `Phone ${maskPhoneInLog(first.number || "")} is on Africa's Talking blacklist (UserInBlacklist). Remove it in your AT dashboard (SMS → Blacklist) or test with another number.`
      );
      err.errorType = "blacklisted_recipient";
      err.providerResponse = json;
      throw err;
    }
    const err = new Error(
      `AfricasTalking all recipients failed: ${recipients.map((r) => r.status || r.statusCode).join(",")}`
    );
    err.errorType = "provider_error";
    err.providerResponse = json;
    err.senderIdError = failed.some((r) => isSenderIdError(null, { SMSMessageData: { Message: r.status } }));
    throw err;
  }
}

function isSenderIdError(err, json = {}) {
  if (isInvalidSenderResponse(json)) return true;
  const msg = String(err?.message || JSON.stringify(json) || "").toLowerCase();
  return (
    msg.includes("sender") ||
    msg.includes("invalid sender") ||
    msg.includes("not approved") ||
    msg.includes("senderid") ||
    msg.includes("invalidsenderid")
  );
}

function cleanPlainSmsText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 920);
}

function maskPhoneInLog(value = "") {
  const s = String(value || "");
  if (s.length <= 4) return "****";
  return `${s.slice(0, 4)}****${s.slice(-2)}`;
}

function classifySmsError(err, httpStatus = 0) {
  const msg = String(err?.message || err || "").toLowerCase();
  if (msg.includes("abort") || msg.includes("timeout")) return "timeout";
  if (httpStatus === 401 || httpStatus === 403 || msg.includes("invalid") && msg.includes("credential")) {
    return "auth_error";
  }
  if (httpStatus === 402 || msg.includes("insufficient") || msg.includes("balance")) return "insufficient_balance";
  if (httpStatus === 429 || msg.includes("rate limit") || msg.includes("too many")) return "rate_limited";
  if (msg.includes("enotfound") || msg.includes("econnrefused") || msg.includes("network")) return "network_error";
  if (msg.includes("invalid") && msg.includes("phone")) return "invalid_phone";
  return "provider_error";
}

async function logSmsAttempt({
  recipient,
  message,
  status,
  provider,
  providerResponse = null,
  errorMessage = null
}) {
  const cfg = getSmsEnvConfig();
  if (!cfg.loggingEnabled) return;
  try {
    const loggedMessage = maskMessageForLog(message);
    let responsePayload = providerResponse;
    if (cfg.encryptNotificationData && responsePayload) {
      responsePayload = { tracked: true, at: new Date().toISOString() };
    }
    await query(
      `INSERT INTO sms_log (recipient, message, status, provider, provider_response, error_message)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        recipient || "",
        loggedMessage,
        status || "UNKNOWN",
        provider || "unknown",
        responsePayload ? JSON.stringify(responsePayload).slice(0, 4000) : null,
        errorMessage ? String(errorMessage).slice(0, 1000) : null
      ]
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[sms] sms_log insert failed:", err.message);
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = SMS_FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendSmsViaAfricasTalking({ to, text, senderOverride = null, skipSender = false }) {
  const destination = normalizeSmsDestination(to);
  if (!destination) {
    throw new Error("Invalid SMS destination phone number.");
  }
  if (!isValidKenyanPhone(destination)) {
    throw new Error(`Invalid Kenyan phone number: ${maskPhoneInLog(destination)}`);
  }

  const creds = resolveAtCredentials();
  if (!creds.username || !creds.apiKey) {
    throw new Error("Africa's Talking credentials missing (AT_API_KEY / AT_USERNAME).");
  }

  const endpoint = creds.isSandbox
    ? "https://api.sandbox.africastalking.com/version1/messaging"
    : "https://api.africastalking.com/version1/messaging";

  const params = new URLSearchParams();
  params.append("username", creds.username);
  params.append("to", destination);
  params.append("message", text);
  const sender = senderOverride || creds.from || creds.defaultSender;
  if (!creds.isSandbox && sender && !skipSender) {
    params.append("from", sender);
  }

  // eslint-disable-next-line no-console
  console.log(
    `[sms] AT outbound → ${maskPhoneInLog(destination)} sandbox=${creds.isSandbox} sender=${skipSender ? "default" : sender || "none"} len=${text.length}`
  );

  const res = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      apiKey: creds.apiKey
    },
    body: params.toString()
  });

  const json = await res.json().catch(() => ({}));
  // eslint-disable-next-line no-console
  console.log(`[sms] AT response ${res.status}:`, JSON.stringify(json).slice(0, 400));

  if (!res.ok) {
    const errType = classifySmsError(null, res.status);
    let detail = JSON.stringify(json).slice(0, 240);
    if (res.status === 401) {
      detail =
        'Invalid AT_API_KEY or AT_USERNAME. Paste live credentials from your IMIS app at account.africastalking.com.';
    }
    const err = new Error(`AfricasTalking ${res.status} (${errType}): ${detail}`);
    err.errorType = errType;
    err.httpStatus = res.status;
    err.providerResponse = json;
    err.senderIdError = isInvalidSenderResponse(json);
    throw err;
  }

  assertAtSmsAccepted(json);

  const recipients = json?.SMSMessageData?.Recipients || [];

  return {
    provider: creds.isSandbox ? "africas_talking_sandbox" : "africas_talking",
    response: json,
    sender_used: skipSender ? "platform_default" : sender || null,
    delivery_status: recipients[0]?.status || json?.SMSMessageData?.Message || "Submitted"
  };
}

async function sendSmsViaAfricasTalkingWithFallback({ to, text }) {
  const creds = resolveAtCredentials();
  const primarySender = creds.from || creds.defaultSender;

  try {
    return await sendSmsViaAfricasTalking({ to, text });
  } catch (err) {
    const shouldFallback =
      !creds.isSandbox &&
      (err.senderIdError || isInvalidSenderResponse(err.providerResponse) || isSenderIdError(err, err.providerResponse));
    if (!shouldFallback) throw err;

    // eslint-disable-next-line no-console
    console.warn(
      `[sms] Sender ID "${primarySender}" not approved yet — retrying with Africa's Talking platform default sender.`
    );

    if (creds.fallbackSender && String(creds.fallbackSender).toUpperCase() !== String(primarySender).toUpperCase()) {
      try {
        return await sendSmsViaAfricasTalking({ to, text, senderOverride: creds.fallbackSender });
      } catch (fallbackErr) {
        if (!fallbackErr.senderIdError && !isInvalidSenderResponse(fallbackErr.providerResponse)) throw fallbackErr;
      }
    }

    const result = await sendSmsViaAfricasTalking({ to, text, skipSender: true });
    result.sender_fallback = true;
    result.sender_pending_approval = primarySender;
    return result;
  }
}

async function sendSmsViaTwilio({ to, text }) {
  if (!twilioSmsReady()) {
    throw new Error("Twilio SMS is not configured (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM).");
  }
  const destination = normalizeSmsDestination(to);
  if (!destination) {
    throw new Error("Invalid SMS destination phone number.");
  }
  // eslint-disable-next-line global-require
  const twilio = require("twilio");
  const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  // eslint-disable-next-line no-console
  console.log(`[sms] Twilio outbound → ${maskPhoneInLog(destination)} len=${text.length}`);
  const result = await client.messages.create({
    from: process.env.TWILIO_FROM,
    to: destination,
    body: text
  });
  return { provider: "twilio", response: { sid: result?.sid, status: result?.status } };
}

async function dispatchSmsOnce({ to, text }) {
  const bodyText = cleanPlainSmsText(text);
  const destination = normalizeSmsDestination(to);
  if (!destination || !bodyText) {
    throw new Error("Transactional SMS requires destination and body text.");
  }
  if (!smsServiceInitialized) {
    const validation = refreshSmsStartupState();
    throw new Error(validation.errors.join(" ") || "SMS service is not initialized.");
  }

  checkSmsRateLimit();

  if (africasTalkingReady()) {
    return sendSmsViaAfricasTalkingWithFallback({ to: destination, text: bodyText });
  }

  if (isAfricasTalkingProvider()) {
    throw new Error(
      "Africa's Talking SMS is not configured. Set SMS_PROVIDER=africastalking, AT_USERNAME, AT_API_KEY, AT_SENDER_ID in .env."
    );
  }

  if (twilioSmsReady()) {
    return sendSmsViaTwilio({ to: destination, text: bodyText });
  }

  throw new Error("No SMS provider configured.");
}

async function sendTransactionalSms({ to, text, skipQueue = false }) {
  return withRuntimeEnvOverlay(async () => {
    if (skipQueue) {
      return sendTransactionalSmsDirect({ to, text });
    }
    return enqueueSms({ to, text });
  });
}

async function sendTransactionalSmsDirect({ to, text }) {
  const destination = normalizeSmsDestination(to) || String(to || "");
  const bodyText = cleanPlainSmsText(text);
  let lastError = null;

  for (let attempt = 1; attempt <= SMS_MAX_RETRIES; attempt += 1) {
    try {
      const result = await dispatchSmsOnce({ to: destination, text: bodyText });
      await logSmsAttempt({
        recipient: destination,
        message: bodyText,
        status: "SENT",
        provider: result.provider,
        providerResponse: result.response
      });
      return result;
    } catch (err) {
      lastError = err;
      const errType = err.errorType || classifySmsError(err, err.httpStatus || 0);
      // eslint-disable-next-line no-console
      console.warn(`[sms] attempt ${attempt}/${SMS_MAX_RETRIES} failed (${errType}): ${err.message}`);
      if (attempt < SMS_MAX_RETRIES && ["timeout", "network_error", "rate_limited"].includes(errType)) {
        // eslint-disable-next-line no-await-in-loop
        await sleep(SMS_RETRY_BASE_MS * attempt);
        continue;
      }
      break;
    }
  }

  await logSmsAttempt({
    recipient: destination,
    message: bodyText,
    status: "FAILED",
    provider: africasTalkingReady() ? "africas_talking" : twilioSmsReady() ? "twilio" : "none",
    providerResponse: lastError?.providerResponse || null,
    errorMessage: lastError?.message || "SMS dispatch failed"
  });
  throw lastError || new Error("SMS dispatch failed.");
}

/** In-memory async SMS queue — processes one message at a time (fallback when Redis unavailable). */
const smsQueue = [];
let smsQueueProcessing = false;
let redisWorkerStarted = false;
let redisWorkerStopping = false;

function enqueueSms({ to, text }) {
  return new Promise((resolve, reject) => {
    const job = { to, text, resolve, reject, enqueued_at: Date.now() };
    if (redisService.isAvailable()) {
      redisService
        .lpush(SMS_QUEUE_KEY, JSON.stringify({ to, text, enqueued_at: job.enqueued_at }))
        .then(() => resolve({ queued: true, backend: "redis" }))
        .catch(() => {
          smsQueue.push(job);
          setImmediate(() => {
            processSmsQueue().catch(() => {});
          });
        });
      return;
    }
    smsQueue.push(job);
    setImmediate(() => {
      processSmsQueue().catch(() => {});
    });
  });
}

async function processSmsQueue() {
  if (smsQueueProcessing) return;
  smsQueueProcessing = true;
  while (smsQueue.length) {
    const job = smsQueue.shift();
    try {
      // eslint-disable-next-line no-await-in-loop
      const result = await sendTransactionalSmsDirect({ to: job.to, text: job.text });
      if (typeof job.resolve === "function") job.resolve(result);
    } catch (err) {
      if (typeof job.reject === "function") job.reject(err);
    }
  }
  smsQueueProcessing = false;
}

async function processRedisSmsJob(raw) {
  let payload = null;
  try {
    payload = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (_) {
    return;
  }
  if (!payload?.to || !payload?.text) return;
  try {
    await sendTransactionalSmsDirect({ to: payload.to, text: payload.text });
  } catch (err) {
    await redisService.lpush(
      SMS_DEAD_LETTER_KEY,
      JSON.stringify({
        to: payload.to,
        text: payload.text,
        error: String(err?.message || err).slice(0, 500),
        failed_at: new Date().toISOString()
      })
    );
  }
}

function startRedisSmsWorker() {
  if (redisWorkerStarted || !SMS_QUEUE_WORKER_ENABLED) return;
  redisWorkerStarted = true;
  redisWorkerStopping = false;

  const loop = async () => {
    if (redisWorkerStopping) {
      redisWorkerStarted = false;
      return;
    }
    if (!redisService.isAvailable()) {
      setTimeout(loop, 3000);
      return;
    }
    try {
      const item = await redisService.brpop(SMS_QUEUE_KEY, 5);
      if (item) {
        await processRedisSmsJob(item);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[sms] redis worker error:", err?.message);
    }
    setImmediate(loop);
  };
  loop();
}

function stopRedisSmsWorker() {
  redisWorkerStopping = true;
}

async function reprocessDeadLetterQueue(limit = 50) {
  let moved = 0;
  for (let i = 0; i < limit; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const raw = await redisService.brpop(SMS_DEAD_LETTER_KEY, 1);
    if (!raw) break;
    let payload = null;
    try {
      payload = JSON.parse(raw);
    } catch (_) {
      // eslint-disable-next-line no-continue
      continue;
    }
    if (!payload?.to || !payload?.text) {
      // eslint-disable-next-line no-continue
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    await redisService.lpush(SMS_QUEUE_KEY, JSON.stringify({ to: payload.to, text: payload.text }));
    moved += 1;
  }
  return { requeued: moved };
}

async function getQueueDepth() {
  if (redisService.isAvailable()) {
    const main = await redisService.llen(SMS_QUEUE_KEY).catch(() => 0);
    const dead = await redisService.llen(SMS_DEAD_LETTER_KEY).catch(() => 0);
    return { queue_depth: main, dead_letter_depth: dead, backend: "redis" };
  }
  return { queue_depth: smsQueue.length, dead_letter_depth: 0, backend: "memory" };
}

function validateStartupCredentials() {
  const validation = refreshSmsStartupState();
  const cfg = validation.config;
  const warnings = [...validation.errors];

  if (cfg.sandbox) {
    warnings.push("SMS: Africa's Talking SANDBOX mode — only registered sandbox numbers receive messages.");
  } else if (cfg.senderId) {
    warnings.push(`SMS: Live sender ID "${cfg.senderId}" — falls back to platform default if not yet approved.`);
  }

  return {
    ready: smsChannelReady(),
    initialized: validation.valid,
    africasTalking: Boolean(cfg.username && cfg.apiKey),
    twilio: twilioSmsReady() && !isAfricasTalkingProvider(),
    sandbox: cfg.sandbox,
    provider: cfg.provider,
    errors: validation.errors,
    warnings
  };
}

async function fetchAtWalletStatus() {
  const creds = resolveAtCredentials();
  if (!creds.username || !creds.apiKey || creds.isSandbox) {
    return { supported: false, balance: null, currency: null, error: creds.isSandbox ? "Sandbox has no wallet API" : "Not configured" };
  }
  try {
    const endpoint = `https://api.africastalking.com/version1/user?username=${encodeURIComponent(creds.username)}`;
    const res = await fetchWithTimeout(endpoint, {
      method: "GET",
      headers: { Accept: "application/json", apiKey: creds.apiKey }
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { supported: true, balance: null, currency: "KES", error: `HTTP ${res.status}` };
    }
    const user = json?.UserData || json?.userData || json;
    return {
      supported: true,
      balance: user?.balance ?? user?.Balance ?? null,
      currency: user?.currency ?? user?.Currency ?? "KES",
      error: null
    };
  } catch (err) {
    return { supported: true, balance: null, currency: "KES", error: String(err?.message || err).slice(0, 120) };
  }
}

async function getLastSmsLog(status) {
  try {
    const rows = await query(
      `SELECT recipient, status, provider, created_at, error_message
       FROM sms_log WHERE status = ? ORDER BY id DESC LIMIT 1`,
      [status]
    );
    return rows[0] || null;
  } catch (_) {
    return null;
  }
}

async function getHealthStatus() {
  const creds = resolveAtCredentials();
  const cfg = getSmsEnvConfig();
  const startup = validateStartupCredentials();
  const ready = smsChannelReady();
  let queueDepth = smsQueue.length;
  let deadLetterDepth = 0;
  let queueBackend = "memory";
  try {
    const depth = await getQueueDepth();
    queueDepth = depth.queue_depth;
    deadLetterDepth = depth.dead_letter_depth;
    queueBackend = depth.backend;
  } catch (_) {
    /* ignore */
  }
  let recentFailures = 0;
  try {
    const rows = await query(
      `SELECT COUNT(*) AS failures FROM sms_log
       WHERE status = 'FAILED' AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)`
    );
    recentFailures = Number(rows[0]?.failures || 0);
  } catch (_) {
    /* table may not exist yet */
  }

  const lastSent = await getLastSmsLog("SENT");
  const lastFailed = await getLastSmsLog("FAILED");
  const wallet = await fetchAtWalletStatus();

  const deliveryStatus = lastSent
    ? "delivered_recently"
    : lastFailed
      ? "last_attempt_failed"
      : ready
        ? "idle"
        : "not_configured";

  return {
    ready,
    initialized: startup.initialized,
    provider: cfg.provider,
    provider_label: creds.isSandbox ? "africas_talking_sandbox" : "africas_talking",
    sandbox: creds.isSandbox,
    sms_enabled: cfg.enabled,
    username_present: Boolean(creds.username),
    api_key_present: Boolean(creds.apiKey),
    sender_id: creds.from || cfg.defaultSender || null,
    sender_id_present: Boolean(creds.from || cfg.defaultSender),
    api_status: startup.initialized ? (ready ? "ready" : "configured_not_ready") : "missing_config",
    last_sms_sent: lastSent
      ? { at: lastSent.created_at, recipient: maskPhoneInLog(lastSent.recipient), provider: lastSent.provider }
      : null,
    last_sms_failed: lastFailed
      ? {
          at: lastFailed.created_at,
          recipient: maskPhoneInLog(lastFailed.recipient),
          error: String(lastFailed.error_message || "").slice(0, 200)
        }
      : null,
    delivery_status: deliveryStatus,
    wallet,
    queue_depth: queueDepth,
    dead_letter_depth: deadLetterDepth,
    queue_backend: queueBackend,
    recent_failures_1h: recentFailures,
    startup_errors: startup.errors,
    warnings: startup.warnings,
    checks: {
      sms_provider: startup.provider === "africastalking",
      sender_id: Boolean(creds.from || cfg.defaultSender),
      api_status: startup.initialized,
      last_sms_sent: Boolean(lastSent),
      last_sms_failed: Boolean(lastFailed),
      delivery_status: deliveryStatus,
      wallet_status: wallet.supported && wallet.balance != null
    }
  };
}

module.exports = {
  resolveAtCredentials,
  normalizeSmsDestination,
  isValidKenyanPhone,
  cleanPlainSmsText,
  africasTalkingReady,
  twilioSmsReady,
  smsChannelReady,
  isSmsServiceInitialized,
  refreshSmsStartupState,
  validateStartupCredentials,
  getHealthStatus,
  getSmsConfigForApi,
  sendTransactionalSms,
  sendTransactionalSmsDirect,
  enqueueSms,
  processSmsQueue,
  startRedisSmsWorker,
  stopRedisSmsWorker,
  reprocessDeadLetterQueue,
  getQueueDepth,
  logSmsAttempt,
  classifySmsError,
  maskPhoneInLog
};
