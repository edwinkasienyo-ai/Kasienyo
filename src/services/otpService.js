const nodemailer = require("nodemailer");
const twilio = require("twilio");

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

const crypto = require("crypto");

const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES || 5);
const OTP_LENGTH = Math.min(Math.max(Number(process.env.OTP_LENGTH || 6), 4), 8);

function parseTruthyEnv(value) {
  if (typeof value === "boolean") return value;
  const normalized = String(value ?? "").trim().toLowerCase();
  return ["1", "true", "yes", "y", "on"].includes(normalized);
}

function isProductionOtpEnv() {
  return String(process.env.NODE_ENV || "").toLowerCase() === "production";
}

function otpConsoleChannelAllowed() {
  return !isProductionOtpEnv();
}

function consoleOtpLoggingEnabled() {
  if (
    parseTruthyEnv(process.env.IMIS_CONSOLE_OTP_ON_DISPATCH_FAILURE) ||
    parseTruthyEnv(process.env.IMIS_CONSOLE_OTP_ON_FAILURE)
  ) {
    return true;
  }
  if (!otpConsoleChannelAllowed()) return false;
  const channel = String(process.env.OTP_CHANNEL || "").trim().toLowerCase();
  if (channel === "console") return true;
  if (!otpDeliveryConfigured()) return true;
  return false;
}

/** Dev-only audit line — never print OTP digits (use email/SMS or login autofill). */
function logOtpToDevConsole({ identity, destination, reason } = {}) {
  if (!otpConsoleChannelAllowed()) return;
  const dest = maskEmailInLog(String(destination || identity || "unknown"));
  const why = reason ? ` (${reason})` : "";
  // eslint-disable-next-line no-console
  console.info(`[OTP][dev] OTP generated for ${dest}${why}. Check email/SMS or the login form.`);
}

/** True when at least one real provider can deliver (not console-only). */
function otpDeliveryConfigured() {
  return emailChannelReady() || smsChannelReady();
}

function interpretOtpSendResults(sendResults = []) {
  const lines = Array.isArray(sendResults) ? sendResults.map((line) => String(line || "")) : [];
  const okLines = lines.filter((line) => line.endsWith(":ok"));
  const realOkLines = okLines.filter((line) => !line.startsWith("console:"));
  const consoleOk = okLines.some((line) => line.startsWith("console:"));
  const queued = lines.some((line) => line === "dispatch:queued" || line.endsWith(":queued"));
  return {
    lines,
    anyOk: okLines.length > 0 || queued,
    anyRealDelivery: realOkLines.length > 0 || queued,
    queued,
    consoleOnlySuccess: okLines.length > 0 && realOkLines.length === 0 && consoleOk,
    failures: lines.filter((line) => line.includes(":fail:") || line.includes(":timeout"))
  };
}

function buildOtpDeliveryUnavailableMessage() {
  const parts = [];
  if (!smsChannelReady()) {
    parts.push("SMS is not configured (set AT_API_KEY + AT_USERNAME, or TWILIO_*).");
  }
  if (!emailChannelReady()) {
    parts.push("Email is not configured (set SENDGRID_* or SMTP_*).");
  }
  if (!parts.length) {
    return "OTP delivery is temporarily unavailable. Try again shortly or contact your administrator.";
  }
  return `OTP cannot be sent: ${parts.join(" ")}`;
}
function cleanEnvValue(value) {
  return String(value ?? "").trim();
}

function parseEmailAddress(raw) {
  const value = cleanEnvValue(raw);
  if (!value) return "";
  const angle = value.match(/<([^>]+)>/);
  if (angle) return cleanEnvValue(angle[1]);
  const token = value.split(/\s+/).find((part) => part.includes("@"));
  return token ? cleanEnvValue(token.replace(/^["']|["']$/g, "")) : "";
}

function parseDisplayName(raw, fallback = "THE-IMIS") {
  const value = cleanEnvValue(raw);
  if (!value) return fallback;
  const quoted = value.match(/^"([^"]+)"/);
  if (quoted) return quoted[1];
  const angle = value.match(/^([^<]+)</);
  if (angle) return cleanEnvValue(angle[1].replace(/^"|"$/g, "")) || fallback;
  if (!value.includes("@")) return value;
  return fallback;
}

function isGmailAddress(addr) {
  return /@gmail\.com$/i.test(cleanEnvValue(addr));
}

/** Resolve From name/address at send time (respects runtime env overlay + DB config). */
function resolveEmailFromConfig() {
  const smtpUser = cleanEnvValue(process.env.SMTP_USER || "");
  const smtpFromRaw = process.env.SMTP_FROM || "";
  const explicitAddress =
    parseEmailAddress(process.env.EMAIL_FROM_ADDRESS) ||
    parseEmailAddress(process.env.SENDGRID_FROM) ||
    parseEmailAddress(smtpFromRaw);

  let address = explicitAddress;
  if (smtpReady()) {
    const smtpMailbox = smtpUser.includes("@") ? smtpUser : "";
    if (!address || (isGmailAddress(address) && smtpMailbox && !isGmailAddress(smtpMailbox))) {
      address = smtpMailbox;
    }
    if (!address) address = smtpMailbox || "support@theimis.com";
  }
  if (!address) {
    address =
      parseEmailAddress(process.env.SMTP_FROM) ||
      (smtpUser.includes("@") ? smtpUser : "") ||
      "noreply@theimis.com";
  }

  const name =
    cleanEnvValue(process.env.EMAIL_FROM_NAME) ||
    cleanEnvValue(process.env.SMTP_FROM_NAME) ||
    cleanEnvValue(process.env.SENDGRID_FROM_NAME) ||
    parseDisplayName(smtpFromRaw) ||
    "THE-IMIS";
  const replyTo = cleanEnvValue(process.env.EMAIL_REPLY_TO) || "support@theimis.com";
  const listUnsubscribe = cleanEnvValue(process.env.LIST_UNSUBSCRIBE_MAILTO) || replyTo || "";
  const domainMatch = String(address || "").match(/@([^>\s]+)/);
  const domain = domainMatch ? domainMatch[1] : "theimis.com";

  return { address, name, replyTo, listUnsubscribe, domain };
}

function emailProviderPreference() {
  const pref = cleanEnvValue(process.env.EMAIL_PROVIDER).toLowerCase();
  if (pref === "sendgrid" && sendgridReady()) return "sendgrid";
  if (pref === "smtp" && smtpReady()) return "smtp";
  if (smtpReady()) return "smtp";
  if (sendgridReady()) return "sendgrid";
  return "";
}

function logEmailFromDiagnostics(fromCfg, provider) {
  if (isProductionOtpEnv()) return;
  const addr = cleanEnvValue(fromCfg?.address || "");
  // eslint-disable-next-line no-console
  console.info(`[email] dispatch via ${provider}; From="${fromCfg?.name || "THE-IMIS"}" <${addr || "unset"}>`);
}

// =============================================================================
// OTP CODE & EXPIRY
// =============================================================================
function generateOtpCode() {
  const max = 10 ** OTP_LENGTH;
  const min = 10 ** (OTP_LENGTH - 1);
  return String(crypto.randomInt(min, max));
}

function buildOtpExpiry() {
  const now = new Date();
  now.setMinutes(now.getMinutes() + OTP_EXPIRY_MINUTES);
  return now;
}

function textToHtmlParagraphs(text = "") {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 10px;font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#0f172a;">${line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
    .join("");
}

function buildMessageId(fromCfg) {
  const domain = fromCfg?.domain || "theimis.com";
  return `<${crypto.randomUUID()}@${domain}>`;
}

function buildDeliverabilityHeaders(fromCfg) {
  const headers = { "Message-ID": buildMessageId(fromCfg) };
  if (fromCfg?.replyTo) {
    headers["Reply-To"] = fromCfg.replyTo;
  }
  if (fromCfg?.listUnsubscribe) {
    headers["List-Unsubscribe"] = `<mailto:${fromCfg.listUnsubscribe}>`;
  }
  return headers;
}

function buildMultipartEmailContent({ subject, text, html, preheader, fromCfg }) {
  const plain = String(text || "").trim();
  const preheaderText = String(preheader || plain.split(/\r?\n/)[0] || subject || "").trim();
  const preheaderHtml = `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheaderText.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`;
  const fromName = fromCfg?.name || "THE-IMIS";
  const htmlBody =
    html ||
    `<!DOCTYPE html><html><body style="margin:0;padding:16px;background:#f8fafc;">${preheaderHtml}${textToHtmlParagraphs(plain)}<p style="font-size:12px;color:#64748b;margin-top:16px;">THE-IMIS · ${fromName}</p></body></html>`;
  return { text: plain, html: htmlBody, subject: String(subject || "THE-IMIS Notification") };
}

function buildEmailFromHeader(fromCfg) {
  const name = String(fromCfg?.name || "THE-IMIS").replace(/"/g, "");
  const addr = String(fromCfg?.address || "").trim();
  return addr.includes("@") ? `"${name}" <${addr}>` : addr || `"${name}"`;
}

// =============================================================================
// PROVIDER READINESS
// =============================================================================
function smtpReady() {
  return Boolean(
    cleanEnvValue(process.env.SMTP_HOST) &&
      cleanEnvValue(process.env.SMTP_USER) &&
      cleanSmtpSecret(process.env.SMTP_PASS)
  );
}
function sendgridReady() {
  return Boolean(process.env.SENDGRID_API_KEY && process.env.SENDGRID_FROM);
}
const smsService = require("./smsService");

function twilioSmsReady() {
  return smsService.twilioSmsReady();
}
function twilioVerifyReady() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_VERIFY_SERVICE_SID
  );
}
function africasTalkingReady() {
  return smsService.africasTalkingReady();
}

/** True if any wired email backend can dispatch OTP (matches sendEmailOtp). */
function emailChannelReady() {
  return sendgridReady() || smtpReady();
}

/** True if any wired SMS backend can dispatch OTP (matches sendSmsOtp). */
function smsChannelReady() {
  return smsService.smsChannelReady();
}

// =============================================================================
// EMAIL PROVIDERS
// =============================================================================
async function sendEmailViaSendgrid({ to, subject, text, html, preheader, fromCfg }) {
  const content = buildMultipartEmailContent({ subject, text, html, preheader, fromCfg });
  const body = {
    personalizations: [{ to: [{ email: to }] }],
    from: { email: fromCfg.address, name: fromCfg.name },
    subject: content.subject,
    content: [
      { type: "text/plain", value: content.text },
      { type: "text/html", value: content.html }
    ],
    headers: buildDeliverabilityHeaders(fromCfg)
  };
  if (fromCfg.replyTo) {
    body.reply_to = { email: fromCfg.replyTo, name: fromCfg.name };
  }
  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`SendGrid error ${res.status}: ${errText.slice(0, 240)}`);
  }
}

let cachedSmtpTransporter = null;
let cachedSmtpTransporterKey = "";

function resetSmtpTransporter() {
  cachedSmtpTransporter = null;
  cachedSmtpTransporterKey = "";
}

function cleanSmtpSecret(value = "") {
  return String(value ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

function resolveSmtpSettings() {
  const host = cleanEnvValue(process.env.SMTP_HOST || "");
  let port = Number(process.env.SMTP_PORT || 587);
  let secure = parseTruthyEnv(process.env.SMTP_SECURE);
  if (/hostinger\.com$/i.test(host) && !cleanEnvValue(process.env.SMTP_PORT)) {
    port = 587;
    secure = false;
  }
  return {
    host,
    port,
    secure,
    user: cleanEnvValue(process.env.SMTP_USER || ""),
    pass: cleanSmtpSecret(process.env.SMTP_PASS || "")
  };
}

function smtpAttemptProfiles(base = resolveSmtpSettings()) {
  const primary = { ...base };
  const profiles = [primary];
  if (primary.port === 465) {
    profiles.push({ ...primary, port: 587, secure: false });
  } else if (primary.port === 587) {
    profiles.push({ ...primary, port: 465, secure: true });
  }
  return profiles;
}

function buildMailTransporter(profile = resolveSmtpSettings()) {
  const key = `${profile.host}|${profile.port}|${profile.secure}|${profile.user}`;
  if (cachedSmtpTransporter && cachedSmtpTransporterKey === key) {
    return cachedSmtpTransporter;
  }
  cachedSmtpTransporterKey = key;
  cachedSmtpTransporter = nodemailer.createTransport({
    host: profile.host,
    port: profile.port,
    secure: profile.secure,
    auth: { user: profile.user, pass: profile.pass },
    pool: false,
    connectionTimeout: Math.max(5000, Number(process.env.SMTP_CONNECTION_TIMEOUT_MS || 20000)),
    greetingTimeout: Math.max(5000, Number(process.env.SMTP_GREETING_TIMEOUT_MS || 20000)),
    socketTimeout: Math.max(10000, Number(process.env.SMTP_SOCKET_TIMEOUT_MS || 45000)),
    tls: { minVersion: "TLSv1.2", servername: profile.host },
    requireTLS: !profile.secure && profile.port === 587
  });
  return cachedSmtpTransporter;
}

function formatEmailDispatchError(err) {
  const message = String(err?.message || err || "unknown error");
  if (/535|authentication failed|invalid login|auth/i.test(message)) {
    const mailbox = cleanEnvValue(process.env.SMTP_USER || "your mailbox");
    return `SMTP authentication failed for ${mailbox}. Reset the mailbox password in Hostinger hPanel → Emails, update SMTP_PASS in .env, and restart Node.`;
  }
  if (/timeout|ETIMEDOUT|ESOCKET/i.test(message)) {
    return `SMTP connection timed out. Try SMTP_PORT=587 with SMTP_SECURE=false (Hostinger) or check firewall/DNS.`;
  }
  return message.slice(0, 280);
}

function maskEmailInLog(value = "") {
  const email = cleanEnvValue(value);
  const at = email.indexOf("@");
  if (at < 1) return email || "(unset)";
  return `${email.slice(0, 2)}***${email.slice(at)}`;
}

async function sendEmailViaSmtp({ to, subject, text, html, preheader, fromCfg }) {
  const content = buildMultipartEmailContent({ subject, text, html, preheader, fromCfg });
  const mail = {
    from: buildEmailFromHeader(fromCfg),
    to,
    replyTo: fromCfg.replyTo || undefined,
    subject: content.subject,
    text: content.text,
    html: content.html,
    headers: buildDeliverabilityHeaders(fromCfg)
  };
  const profiles = smtpAttemptProfiles();
  let lastError = null;
  for (let i = 0; i < profiles.length; i += 1) {
    const profile = profiles[i];
    try {
      resetSmtpTransporter();
      const transporter = buildMailTransporter(profile);
      await transporter.sendMail(mail);
      // eslint-disable-next-line no-console
      console.info(
        `[email] smtp sent ok → ${maskEmailInLog(to)} via ${profile.host}:${profile.port} secure=${profile.secure}`
      );
      return;
    } catch (err) {
      lastError = err;
      // eslint-disable-next-line no-console
      console.error(
        `[email] smtp failed ${profile.host}:${profile.port} secure=${profile.secure}: ${err?.message || err}`
      );
      resetSmtpTransporter();
    }
  }
  const wrapped = new Error(formatEmailDispatchError(lastError));
  wrapped.cause = lastError;
  throw wrapped;
}

async function sendEmailOtp(destination, code, context = {}) {
  const emailTemplates = require("./emailTemplateService");
  const otpEmail = emailTemplates.buildOtpRequestEmail({
    fullName: context.fullName || context.full_name || "User",
    otpCode: code,
    expiryMinutes: context.expiryMinutes || OTP_EXPIRY_MINUTES,
    institutionName: context.institutionName || context.institution_name || "Institution",
    username: context.username || destination,
    requestTime: context.requestTime || new Date().toLocaleString("en-KE", { timeZone: "Africa/Nairobi", hour12: false }),
    ipAddress: context.ipAddress || context.ip_address || "Unknown",
    deviceName: context.deviceName || context.device_name || "Unknown device"
  });
  await sendTransactionalEmail({
    to: destination,
    subject: otpEmail.subject,
    text: otpEmail.text,
    html: otpEmail.html,
    preheader: otpEmail.preheader
  });

  const sendSecurityAlert = String(process.env.OTP_SEND_SECURITY_ALERT || "false").toLowerCase() === "true";
  if (sendSecurityAlert) {
    const alertEmail = emailTemplates.buildOtpSecurityAlertEmail({
      fullName: context.fullName || context.full_name || "User",
      institutionName: context.institutionName || context.institution_name || "Institution",
      username: context.username || destination,
      requestTime: context.requestTime || new Date().toLocaleString("en-KE", { timeZone: "Africa/Nairobi", hour12: false }),
      ipAddress: context.ipAddress || context.ip_address || "Unknown",
      deviceName: context.deviceName || context.device_name || "Unknown device"
    });
    const alertContent = buildMultipartEmailContent({
      subject: alertEmail.subject,
      text: alertEmail.text,
      preheader: alertEmail.preheader
    });
    await sendTransactionalEmail({
      to: destination,
      subject: alertContent.subject,
      text: alertContent.text,
      html: alertContent.html,
      preheader: alertEmail.preheader
    }).catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[otp] security alert email failed:", err?.message || err);
    });
  }
}

async function sendTransactionalEmail({ to, subject, text, html, preheader }) {
  return withRuntimeEnvOverlay(async () => {
    if (!to || !subject) {
      throw new Error("Transactional email requires to and subject.");
    }
    const fromCfg = resolveEmailFromConfig();
    const payload = { to, subject, text: text || "", html, preheader, fromCfg };
    const preference = emailProviderPreference();

    if (preference === "smtp") {
      logEmailFromDiagnostics(fromCfg, "smtp");
      await sendEmailViaSmtp(payload);
      return;
    }

    if (preference === "sendgrid") {
      try {
        logEmailFromDiagnostics(fromCfg, "sendgrid");
        await sendEmailViaSendgrid(payload);
        return;
      } catch (err) {
        if (!smtpReady()) throw err;
        // eslint-disable-next-line no-console
        console.warn(`[email] SendGrid failed, falling back to SMTP: ${err.message}`);
        logEmailFromDiagnostics(fromCfg, "smtp-fallback");
        await sendEmailViaSmtp(payload);
        return;
      }
    }

    throw new Error("No email provider configured. Set SMTP_* (recommended) or SENDGRID_API_KEY+SENDGRID_FROM");
  });
}

function getEmailMessagingHealth() {
  const fromCfg = resolveEmailFromConfig();
  return {
    smtp_configured: smtpReady(),
    sendgrid_configured: sendgridReady(),
    email_channel_ready: emailChannelReady(),
    email_provider_preference: emailProviderPreference() || null,
    email_from_address: fromCfg.address,
    email_from_name: fromCfg.name,
    email_reply_to: fromCfg.replyTo,
    smtp_user_mailbox: parseEmailAddress(process.env.SMTP_USER) || null,
    smtp_host: cleanEnvValue(process.env.SMTP_HOST) || null,
    smtp_port: Number(process.env.SMTP_PORT || 0) || null
  };
}

/** Applies DB system_config overlay — use for /api/health/messaging and ops checks. */
async function getMessagingChannelsHealth() {
  return withRuntimeEnvOverlay(async () => {
    const emailHealth = getEmailMessagingHealth();
    const smsHealth = await smsService.getHealthStatus();
    const creds = smsService.resolveAtCredentials();
    return {
      ...emailHealth,
      sms_channel_ready: smsChannelReady(),
      at_sms_configured: Boolean(creds.username && creds.apiKey),
      at_sms_sandbox: creds.isSandbox,
      at_sms_live_sender: Boolean(creds.from),
      twilio_sms_configured: smsService.twilioSmsReady(),
      sms: smsHealth
    };
  });
}

// =============================================================================
// SMS — delegated to centralized smsService
// =============================================================================
function normalizeSmsDestination(value) {
  return smsService.normalizeSmsDestination(value);
}

async function sendSmsOtp(destination, code, context = {}) {
  const text = `THE-IMIS verification code: ${code}. Expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`;
  // OTP critical lane — CSG provider chain when enabled, else legacy smsService.
  try {
    const csg = require("./csg/csgService");
    if (csg.isEnabled()) {
      const { query } = require("../config/db");
      return csg.sendCriticalSync(query, {
        institutionId: Number(context.institution_id || context.institutionId || 0) || 0,
        to: destination,
        body: text,
        messageType: "otp"
      });
    }
  } catch (csgErr) {
    // eslint-disable-next-line no-console
    console.warn("[otp] CSG critical lane fallback:", csgErr.message || csgErr);
  }
  return sendTransactionalSms({ to: destination, text, skipQueue: true });
}

async function sendTransactionalSms({ to, text, skipQueue = false }) {
  return withRuntimeEnvOverlay(async () => smsService.sendTransactionalSms({ to, text, skipQueue }));
}

function cleanPlainSmsText(value) {
  return smsService.cleanPlainSmsText(value);
}

function maskOtpInLogMessage(message = "") {
  return String(message || "").replace(/\b\d{6}\b/g, "******");
}

// =============================================================================
// PUBLIC API
// =============================================================================
async function sendOtp({ channel, destination, code, emailDestination, phoneDestination, context = {} }) {
  const emailDest = cleanValue(emailDestination || (channel === "email" || isEmailContact(destination) ? destination : ""));
  const phoneDest = cleanValue(phoneDestination || (channel === "sms" ? destination : ""));

  if (channel === "sms_email") {
    const tasks = [];
    if (emailDest && emailChannelReady()) {
      tasks.push(
        sendEmailOtp(emailDest, code, context)
          .then(() => ({ provider: "email", ok: true }))
          .catch((err) => ({ provider: "email", ok: false, error: err }))
      );
    }
    if (phoneDest && smsChannelReady()) {
      tasks.push(
        sendSmsOtp(phoneDest, code, context)
          .then(() => ({ provider: "sms", ok: true }))
          .catch((err) => ({ provider: "sms", ok: false, error: err }))
      );
    }
    if (!tasks.length) {
      throw new Error("SMS/email dual delivery requested but no channel is configured or no destinations provided.");
    }
    const results = await Promise.all(tasks);
    const failures = results.filter((r) => !r.ok);
    if (failures.length === results.length) {
      const detail = failures.map((f) => `${f.provider}: ${f.error?.message || "failed"}`).join(" | ");
      // eslint-disable-next-line no-console
      console.error(`[otp] dual-channel dispatch failed: ${maskOtpInLogMessage(detail)}`);
      throw new Error(
        failures.some((f) => f.provider === "sms")
          ? "Unable to send OTP via SMS. Check your phone number or try email OTP."
          : "Unable to send OTP. Check your contact details or try again shortly."
      );
    }
    failures.forEach((f) => {
      // eslint-disable-next-line no-console
      console.warn(`[otp] ${f.provider} leg failed (other channel may have succeeded): ${f.error?.message || "error"}`);
    });
    return;
  }

  if (channel === "email") {
    return sendEmailOtp(emailDest || destination, code, context);
  }

  if (channel === "sms") {
    return sendSmsOtp(phoneDest || destination, code, context);
  }

  if (channel === "console") {
    if (isProductionOtpEnv()) {
      throw new Error(buildOtpDeliveryUnavailableMessage());
    }
    logOtpToDevConsole({
      identity: destination,
      destination,
      reason: "console channel — use login autofill in dev"
    });
    return;
  }

  throw new Error(`Unsupported OTP channel "${channel || "unknown"}". Use email, sms, sms_email, or console (dev only).`);
}

function isEmailContact(value) {
  return String(value || "").includes("@");
}

function cleanValue(value) {
  return String(value ?? "").trim();
}

async function verifyTwilioOtp(destination, code) {
  if (!twilioVerifyReady()) return null;
  const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  const result = await client.verify.v2
    .services(process.env.TWILIO_VERIFY_SERVICE_SID)
    .verificationChecks.create({ to: destination, code });
  return result?.status || null;
}

module.exports = {
  generateOtpCode,
  buildOtpExpiry,
  sendOtp,
  sendTransactionalEmail,
  sendTransactionalSms,
  normalizeSmsDestination,
  verifyTwilioOtp,
  smtpReady,
  sendgridReady,
  twilioSmsReady,
  twilioVerifyReady,
  africasTalkingReady,
  emailChannelReady,
  smsChannelReady,
  isProductionOtpEnv,
  otpConsoleChannelAllowed,
  consoleOtpLoggingEnabled,
  logOtpToDevConsole,
  otpDeliveryConfigured,
  interpretOtpSendResults,
  buildOtpDeliveryUnavailableMessage,
  buildMultipartEmailContent,
  buildEmailFromHeader,
  buildDeliverabilityHeaders,
  resolveEmailFromConfig,
  emailProviderPreference,
  getEmailMessagingHealth,
  formatEmailDispatchError,
  resetSmtpTransporter,
  getMessagingChannelsHealth,
  parseEmailAddress
};
