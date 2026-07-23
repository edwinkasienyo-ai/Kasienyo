"use strict";

const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { query } = require("../config/db");
const { generateOtpCode, buildOtpExpiry, sendOtp, smsChannelReady, emailChannelReady, otpConsoleChannelAllowed, buildOtpDeliveryUnavailableMessage, logOtpToDevConsole } = require("./otpService");
const smsService = require("./smsService");

const OTP_MAX_VERIFY_ATTEMPTS = Math.max(1, Number(process.env.OTP_MAX_VERIFY_ATTEMPTS || 3));
const OTP_RESEND_COOLDOWN_SECONDS = Math.max(0, Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 60));
const OTP_FAILURE_RETRY_COOLDOWN_SECONDS = Math.max(0, Number(process.env.OTP_FAILURE_RETRY_COOLDOWN_SECONDS || 120));
const OTP_SEND_RATE_WINDOW_MS = Math.max(60_000, Number(process.env.OTP_SEND_RATE_WINDOW_MS || 900_000));
const OTP_SEND_MAX_PER_PHONE = Math.max(1, Number(process.env.OTP_SEND_MAX_PER_PHONE || 5));
const OTP_SEND_MAX_PER_IP = Math.max(1, Number(process.env.OTP_SEND_MAX_PER_IP || 20));

const VALID_PURPOSES = new Set(["register", "reset", "login", "admin"]);
const sendTracker = new Map();
const ipSendTracker = new Map();
const failureSendTracker = new Map();

function cleanValue(value) {
  return String(value ?? "").trim();
}

function resolveVerificationChannel(requestedChannel, context) {
  const requested = String(requestedChannel || "sms").toLowerCase();
  const hasEmail = Boolean(cleanValue(context?.email));

  if (requested === "email") {
    if (emailChannelReady() && hasEmail) return "email";
    if (smsChannelReady()) return "sms";
    return otpConsoleChannelAllowed() ? "console" : null;
  }
  if (requested === "sms") {
    if (smsChannelReady()) return "sms";
    if (emailChannelReady() && hasEmail) return "email";
    return otpConsoleChannelAllowed() ? "console" : null;
  }
  if (requested === "console" && otpConsoleChannelAllowed()) return "console";
  return null;
}

function normalizePhone(value) {
  return smsService.normalizeSmsDestination(value) || String(value || "").trim();
}

function clientIp(req) {
  const forwarded = String(req?.headers?.["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || String(req?.ip || req?.connection?.remoteAddress || "unknown");
}

function hashOtp(code) {
  return bcrypt.hash(String(code), 8);
}

async function verifyOtpHash(code, hashed) {
  if (!hashed) return false;
  if (hashed.startsWith("$2")) {
    return bcrypt.compare(String(code), hashed);
  }
  const sha = crypto.createHash("sha256").update(String(code)).digest("hex");
  return sha === hashed;
}

function checkSendRateLimit(phone, ip) {
  const now = Date.now();
  const phoneKey = `phone:${phone}`;
  const ipKey = `ip:${ip}`;

  const prune = (map, key, windowMs) => {
    const entry = map.get(key) || { times: [] };
    entry.times = entry.times.filter((t) => now - t < windowMs);
    map.set(key, entry);
    return entry.times.length;
  };

  const phoneCount = prune(sendTracker, phoneKey, OTP_SEND_RATE_WINDOW_MS);
  const ipCount = prune(ipSendTracker, ipKey, OTP_SEND_RATE_WINDOW_MS);

  if (phoneCount >= OTP_SEND_MAX_PER_PHONE) {
    return { allowed: false, reason: "Too many OTP requests for this phone. Try again later." };
  }
  if (ipCount >= OTP_SEND_MAX_PER_IP) {
    return { allowed: false, reason: "Too many OTP requests from this network. Try again later." };
  }
  return { allowed: true };
}

function recordSendAttempt(phone, ip) {
  const now = Date.now();
  for (const [map, key] of [
    [sendTracker, `phone:${phone}`],
    [ipSendTracker, `ip:${ip}`]
  ]) {
    const entry = map.get(key) || { times: [] };
    entry.times.push(now);
    map.set(key, entry);
  }
}

function failureTrackerKey(phone, purpose) {
  return `${phone}:${purpose}`;
}

function recordOtpSendFailure(phone, purpose) {
  failureSendTracker.set(failureTrackerKey(phone, purpose), Date.now());
}

function recordOtpSendSuccess(phone, purpose) {
  failureSendTracker.delete(failureTrackerKey(phone, purpose));
}

async function checkResendCooldown(phone, purpose) {
  const key = failureTrackerKey(phone, purpose);
  const lastFailed = failureSendTracker.get(key);
  if (lastFailed && OTP_FAILURE_RETRY_COOLDOWN_SECONDS > 0) {
    const failureCooldownMs = OTP_FAILURE_RETRY_COOLDOWN_SECONDS * 1000;
    const elapsed = Date.now() - lastFailed;
    if (elapsed < failureCooldownMs) {
      return {
        allowed: false,
        remainingSeconds: Math.ceil((failureCooldownMs - elapsed) / 1000),
        reason: "failure_retry"
      };
    }
  }

  const rows = await query(
    `SELECT created_at FROM otp_verifications
     WHERE phone = ? AND purpose = ?
     ORDER BY id DESC LIMIT 1`,
    [phone, purpose]
  );
  if (!rows.length) return { allowed: true, remainingSeconds: 0 };
  const last = new Date(rows[0].created_at).getTime();
  const elapsed = Date.now() - last;
  const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
  if (elapsed < cooldownMs) {
    return {
      allowed: false,
      remainingSeconds: Math.ceil((cooldownMs - elapsed) / 1000)
    };
  }
  return { allowed: true, remainingSeconds: 0 };
}

async function invalidateActiveOtps(phone, purpose) {
  await query(
    `UPDATE otp_verifications SET verified = 1, used_at = NOW()
     WHERE phone = ? AND purpose = ? AND verified = 0 AND used_at IS NULL`,
    [phone, purpose]
  );
}

async function sendOtpVerification({ phone, purpose, channel = "sms", context = null, req = null }) {
  const normalizedPhone = normalizePhone(phone);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();
  if (!normalizedPhone) {
    throw Object.assign(new Error("Valid phone number is required."), { status: 400 });
  }
  if (!VALID_PURPOSES.has(normalizedPurpose)) {
    throw Object.assign(new Error("Invalid OTP purpose."), { status: 400 });
  }

  const ip = clientIp(req);
  const rate = checkSendRateLimit(normalizedPhone, ip);
  if (!rate.allowed) {
    throw Object.assign(new Error(rate.reason), { status: 429 });
  }

  const cooldown = await checkResendCooldown(normalizedPhone, normalizedPurpose);
  if (!cooldown.allowed) {
    throw Object.assign(
      new Error(`Please wait ${cooldown.remainingSeconds}s before requesting another OTP.`),
      { status: 429, remainingSeconds: cooldown.remainingSeconds }
    );
  }

  await invalidateActiveOtps(normalizedPhone, normalizedPurpose);

  const code = generateOtpCode();
  const hashed = await hashOtp(code);
  const expiresAt = buildOtpExpiry();

  const normalizedChannel = String(channel || "sms").toLowerCase();
  const effectiveChannel = resolveVerificationChannel(normalizedChannel, context);
  if (!effectiveChannel) {
    throw Object.assign(new Error(buildOtpDeliveryUnavailableMessage()), { status: 503 });
  }

  await query(
    `INSERT INTO otp_verifications
      (phone, hashed_otp, expiry, verified, attempt_count, request_count, ip_address, purpose, context_json)
     VALUES (?, ?, ?, 0, 0, 1, ?, ?, ?)`,
    [
      normalizedPhone,
      hashed,
      expiresAt,
      ip,
      normalizedPurpose,
      context ? JSON.stringify(context).slice(0, 4000) : null
    ]
  );

  recordSendAttempt(normalizedPhone, ip);

  const destination =
    effectiveChannel === "email" && context?.email ? context.email : normalizedPhone;

  try {
    await sendOtp({
      channel: effectiveChannel,
      destination,
      code,
      phoneDestination: normalizedPhone,
      emailDestination: context?.email || null
    });
  } catch (err) {
    recordOtpSendFailure(normalizedPhone, normalizedPurpose);
    if (otpConsoleChannelAllowed()) {
      logOtpToDevConsole({
        identity: normalizedPhone,
        destination,
        reason: "send failed"
      });
    }
    throw Object.assign(
      new Error(err?.message || "Unable to send OTP. Try again shortly."),
      {
        status: 502,
        remainingSeconds: OTP_FAILURE_RETRY_COOLDOWN_SECONDS
      }
    );
  }

  recordOtpSendSuccess(normalizedPhone, normalizedPurpose);

  const devConsoleHint =
    effectiveChannel === "console" && otpConsoleChannelAllowed()
      ? " Check server logs for the OTP code (development mode)."
      : "";

  return {
    message: `OTP sent.${devConsoleHint}`.trim(),
    phone: normalizedPhone,
    purpose: normalizedPurpose,
    channel: effectiveChannel,
    expires_at: expiresAt,
    cooldown_seconds: OTP_RESEND_COOLDOWN_SECONDS
  };
}

async function verifyOtpVerification({ phone, otp, purpose }) {
  const normalizedPhone = normalizePhone(phone);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();
  const code = String(otp || "").trim();

  if (!normalizedPhone || !code) {
    throw Object.assign(new Error("Phone and OTP are required."), { status: 400 });
  }
  if (!VALID_PURPOSES.has(normalizedPurpose)) {
    throw Object.assign(new Error("Invalid OTP purpose."), { status: 400 });
  }

  const rows = await query(
    `SELECT id, hashed_otp, expiry, verified, attempt_count, used_at
     FROM otp_verifications
     WHERE phone = ? AND purpose = ? AND verified = 0 AND used_at IS NULL
     ORDER BY id DESC LIMIT 1`,
    [normalizedPhone, normalizedPurpose]
  );

  if (!rows.length) {
    throw Object.assign(new Error("No active OTP for this phone. Request a new code."), { status: 401 });
  }

  const row = rows[0];
  if (new Date(row.expiry).getTime() < Date.now()) {
    await query(`UPDATE otp_verifications SET verified = 1, used_at = NOW() WHERE id = ?`, [row.id]);
    throw Object.assign(new Error("OTP expired. Request a new code."), { status: 401 });
  }

  const attempts = Number(row.attempt_count || 0) + 1;
  const match = await verifyOtpHash(code, row.hashed_otp);

  if (!match) {
    const exhausted = attempts >= OTP_MAX_VERIFY_ATTEMPTS;
    await query(
      `UPDATE otp_verifications SET attempt_count = ?, verified = ? WHERE id = ?`,
      [attempts, exhausted ? 1 : 0, row.id]
    );
    const remaining = Math.max(OTP_MAX_VERIFY_ATTEMPTS - attempts, 0);
    throw Object.assign(
      new Error(
        exhausted
          ? "Maximum OTP attempts exceeded. Request a new code."
          : `Wrong OTP. ${remaining} attempt(s) remaining.`
      ),
      { status: 401, remainingAttempts: remaining, exhausted }
    );
  }

  await query(
    `UPDATE otp_verifications SET verified = 1, used_at = NOW(), attempt_count = ? WHERE id = ?`,
    [attempts, row.id]
  );

  return {
    verified: true,
    verification_id: row.id,
    phone: normalizedPhone,
    purpose: normalizedPurpose
  };
}

async function resendOtpVerification({ phone, purpose, channel, context, req }) {
  const normalizedPhone = normalizePhone(phone);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();
  return sendOtpVerification({ phone: normalizedPhone, purpose: normalizedPurpose, channel, context, req });
}

async function invalidateOtpVerification({ phone, purpose }) {
  const normalizedPhone = normalizePhone(phone);
  const normalizedPurpose = String(purpose || "").trim().toLowerCase();
  await invalidateActiveOtps(normalizedPhone, normalizedPurpose);
  return { message: "OTP invalidated.", phone: normalizedPhone, purpose: normalizedPurpose };
}

async function getOtpAuditStats() {
  let failed24h = 0;
  let sent24h = 0;
  let verified24h = 0;
  let pending = 0;

  try {
    const rows = await query(
      `SELECT
         SUM(CASE WHEN attempt_count >= ? AND verified = 0 AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS failed,
         SUM(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS sent,
         SUM(CASE WHEN verified = 1 AND used_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS verified,
         SUM(CASE WHEN verified = 0 AND expiry > NOW() THEN 1 ELSE 0 END) AS pending
       FROM otp_verifications`,
      [OTP_MAX_VERIFY_ATTEMPTS]
    );
    failed24h = Number(rows[0]?.failed || 0);
    sent24h = Number(rows[0]?.sent || 0);
    verified24h = Number(rows[0]?.verified || 0);
    pending = Number(rows[0]?.pending || 0);
  } catch (_) {
    /* table may not exist yet */
  }

  let smsStats = { sent_24h: 0, failed_24h: 0, queue_depth: 0 };
  try {
    const smsHealth = await smsService.getHealthStatus();
    const smsRows = await query(
      `SELECT
         SUM(CASE WHEN status = 'SENT' AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS sent,
         SUM(CASE WHEN status = 'FAILED' AND created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS failed
       FROM sms_log`
    );
    smsStats = {
      sent_24h: Number(smsRows[0]?.sent || 0),
      failed_24h: Number(smsRows[0]?.failed || 0),
      queue_depth: smsHealth.queue_depth || 0,
      provider: smsHealth.provider,
      ready: smsHealth.ready
    };
  } catch (_) {
    /* ignore */
  }

  return {
    otp: { failed_verifications_24h: failed24h, sent_24h: sent24h, verified_24h: verified24h, pending_active: pending },
    sms: smsStats,
    limits: {
      max_verify_attempts: OTP_MAX_VERIFY_ATTEMPTS,
      resend_cooldown_seconds: OTP_RESEND_COOLDOWN_SECONDS,
      failure_retry_cooldown_seconds: OTP_FAILURE_RETRY_COOLDOWN_SECONDS,
      send_max_per_phone: OTP_SEND_MAX_PER_PHONE,
      send_max_per_ip: OTP_SEND_MAX_PER_IP
    }
  };
}

module.exports = {
  sendOtpVerification,
  verifyOtpVerification,
  resendOtpVerification,
  invalidateOtpVerification,
  getOtpAuditStats,
  normalizePhone,
  VALID_PURPOSES
};
