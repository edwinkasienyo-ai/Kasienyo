"use strict";

const { query } = require("../config/db");
const { sendTransactionalEmail, emailChannelReady, smsChannelReady, sendTransactionalSms } = require("./otpService");

const ALERT_ACTIONS = new Set([
  "LOGIN_FAILED",
  "OTP_DISPATCH_FAILED",
  "OTP_VERIFY_FAILED",
  "ACCOUNT_LOCKED",
  "SECURITY_INCIDENT_AUTO",
  "UNAUTHORIZED_UPLOAD_ACCESS",
  "CROSS_TENANT_ACCESS_DENIED"
]);

const lastAlertAt = new Map();

function parseTruthy(value, fallback = false) {
  if (value == null || value === "") return fallback;
  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function cooldownKey(action, institutionId) {
  return `${action}:${institutionId || "global"}`;
}

function withinCooldown(key) {
  const cooldownMinutes = Math.max(Number(process.env.SECURITY_ALERT_COOLDOWN_MINUTES || 60), 5);
  const last = lastAlertAt.get(key);
  if (!last) return false;
  return Date.now() - last < cooldownMinutes * 60 * 1000;
}

async function countRecentEvents(action, minutes = 60) {
  const rows = await query(
    `SELECT COUNT(*) total
     FROM activity_logs
     WHERE action = ?
       AND created_at >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
    [action, minutes]
  );
  return Number(rows[0]?.total || 0);
}

const EMERGENCY_ALERT_ACTIONS = new Set([
  "read_only_on",
  "lock_system_on",
  "freeze_on",
  "disable_apis_on",
  "disable_exports_on",
  "recovery_on",
  "reset_all"
]);

const ACTION_LABELS = {
  read_only_on: "Read-only mode ON",
  read_only_off: "Read-only mode OFF",
  lock_system_on: "System lock ON",
  lock_system_off: "System lock OFF",
  freeze_on: "Database freeze ON",
  freeze_off: "Database freeze OFF",
  disable_apis_on: "API kill switch ON",
  disable_apis_off: "API kill switch OFF",
  disable_exports_on: "Exports disabled",
  disable_exports_off: "Exports enabled",
  recovery_on: "Recovery mode ON",
  recovery_off: "Recovery mode OFF",
  reset_all: "All emergency flags cleared",
  run_backup: "Backup triggered"
};

async function dispatchEmergencyControlAlert({ action, actor, note, state, ipAddress }) {
  const label = ACTION_LABELS[action] || String(action || "EMERGENCY").replace(/_/g, " ").toUpperCase();
  const message = [
    `IMIS EMERGENCY CONTROL: ${label}`,
    `Actor: ${actor?.role || "unknown"} (user #${actor?.id || "—"})`,
    actor?.username ? `Username: ${actor.username}` : "",
    note ? `Audit note: ${note}` : "",
    `Time (UTC): ${new Date().toISOString()}`,
    ipAddress ? `IP: ${ipAddress}` : "",
    `State — lock: ${state?.lock_system ? "ON" : "OFF"}, freeze: ${state?.freeze_database ? "ON" : "OFF"}, read-only: ${state?.read_only_mode ? "ON" : "OFF"}, API kill: ${state?.disable_apis ? "ON" : "OFF"}, recovery: ${state?.recovery_mode ? "ON" : "OFF"}`,
    "Open Security & Audit → Emergency Response Center to review or reset."
  ]
    .filter(Boolean)
    .join("\n");

  await ensureSecurityIncident({
    title: `Emergency control: ${label}`,
    severity: "CRITICAL",
    message,
    incidentType: "EMERGENCY_CONTROL"
  });
  await dispatchSecurityAlert({
    subject: `IMIS EMERGENCY — ${label}`,
    message,
    institutionId: actor?.institution_id || null,
    extraRecipients: [
      { channel: "email", destination: "support@theimis.com" },
      { channel: "email", destination: process.env.SECURITY_ALERT_EMAIL || "" },
      { channel: "sms", destination: process.env.SECURITY_ALERT_PHONE || "" }
    ]
  });
  return { dispatched: true };
}

async function ensureSecurityIncident({ title, severity, message, institutionId = null, incidentType = "SECURITY_ALERT" }) {
  try {
    const instId = Number(institutionId || 0) || (await query(`SELECT id FROM institutions ORDER BY id ASC LIMIT 1`).catch(() => [{ id: 1 }]))[0]?.id || 1;
    const incidentCode = `ALT-${Date.now()}-${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
    await query(
      `INSERT INTO system_security_incidents
        (institution_id, incident_code, incident_type, severity, status, title, description,
         source_channel, detected_at, created_by_user_id)
       VALUES (?, ?, ?, ?, 'OPEN', ?, ?, 'security_alert', NOW(), NULL)`,
      [instId, incidentCode, incidentType, severity || "MEDIUM", title, message]
    );
  } catch (_) {
    // Table may not exist on very old schemas — alert dispatch still proceeds.
  }
}

async function dispatchSecurityAlert({ subject, message, institutionId = null, extraRecipients = [] }) {
  const recipients = [];
  const seen = new Set();
  const pushRecipient = (channel, destination) => {
    const dest = String(destination || "").trim();
    if (!dest) return;
    const key = `${channel}:${dest.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    recipients.push({ channel, destination: dest });
  };

  pushRecipient("email", process.env.SECURITY_ALERT_EMAIL || process.env.SYSTEM_DEVELOPER_EMAIL || "");
  pushRecipient("sms", process.env.SECURITY_ALERT_PHONE || process.env.SYSTEM_DEVELOPER_PHONE || "");
  (Array.isArray(extraRecipients) ? extraRecipients : []).forEach((entry) => {
    pushRecipient(entry.channel, entry.destination);
  });

  if (!recipients.length) {
    try {
      const devRows = await query(
        `SELECT email, phone FROM users
         WHERE role = 'SUPER_SYSTEM_DEVELOPER' AND is_active = 1
           AND (email IS NOT NULL OR phone IS NOT NULL)
         LIMIT 3`
      );
      devRows.forEach((row) => {
        if (row.email) pushRecipient("email", row.email);
        if (row.phone) pushRecipient("sms", row.phone);
      });
    } catch (_) {}
  }

  const jobs = recipients.map((entry) => {
    if (entry.channel === "email" && emailChannelReady()) {
      return sendTransactionalEmail({ to: entry.destination, subject, text: message }).catch(() => null);
    }
    if (entry.channel === "sms" && smsChannelReady()) {
      return sendTransactionalSms({ to: entry.destination, text: message.slice(0, 320) }).catch(() => null);
    }
    return Promise.resolve(null);
  });

  const webhookUrl = String(process.env.SECURITY_ALERT_WEBHOOK_URL || "").trim();
  if (webhookUrl) {
    jobs.push(
      fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, message, institution_id: institutionId, at: new Date().toISOString() })
      }).catch(() => null)
    );
  }

  await Promise.allSettled(jobs);
  // eslint-disable-next-line no-console
  console.warn(`[SECURITY ALERT] ${subject}\n${message}`);
}

function maskDestination(channel, dest) {
  const s = String(dest || "").trim();
  if (!s) return "";
  if (channel === "email") {
    const at = s.indexOf("@");
    if (at <= 0) return s;
    return `${s.slice(0, Math.min(2, at))}***${s.slice(at)}`;
  }
  if (channel === "sms") {
    const digits = s.replace(/\D/g, "");
    if (digits.length <= 4) return s;
    return `${s.slice(0, 4)}****${s.slice(-2)}`;
  }
  return s;
}

function getSecurityAlertAudit() {
  const alertEmail = String(process.env.SECURITY_ALERT_EMAIL || process.env.SYSTEM_DEVELOPER_EMAIL || "support@theimis.com").trim();
  const alertPhone = String(process.env.SECURITY_ALERT_PHONE || process.env.SYSTEM_DEVELOPER_PHONE || "").trim();
  return {
    enabled: parseTruthy(process.env.SECURITY_ALERTS_ENABLED, true),
    email: {
      ready: emailChannelReady(),
      destination: maskDestination("email", alertEmail)
    },
    sms: {
      ready: smsChannelReady(),
      destination: maskDestination("sms", alertPhone),
      hint: smsChannelReady()
        ? "Sandbox mode only delivers to Africa's Talking registered test numbers."
        : "Set AT_API_KEY and AT_USERNAME (Africa's Talking)."
    }
  };
}

async function sendDemoSecurityAlert({ actor } = {}) {
  const subject = "IMIS DEMO — Security alert test";
  const message = [
    "IMIS DEMO SECURITY ALERT",
    "This is a test from Security & Audit emergency controls.",
    actor?.role ? `Triggered by: ${actor.role} (user #${actor.id || "—"})` : "",
    actor?.username ? `Username: ${actor.username}` : "",
    `Time (UTC): ${new Date().toISOString()}`,
    "If you received this email, emergency EMAIL alerts are working.",
    "SMS requires valid Africa's Talking billing and sandbox registration for your number."
  ]
    .filter(Boolean)
    .join("\n");

  const channels = [];
  const emailTargets = [...new Set(["support@theimis.com", process.env.SECURITY_ALERT_EMAIL, process.env.SYSTEM_DEVELOPER_EMAIL].filter(Boolean))];

  for (const to of emailTargets) {
    const entry = { channel: "email", to: maskDestination("email", to), ok: false, error: null };
    if (!emailChannelReady()) {
      entry.error = "SMTP not configured (check SMTP_HOST, SMTP_USER, SMTP_PASS).";
    } else {
      try {
        await sendTransactionalEmail({ to, subject, text: message });
        entry.ok = true;
      } catch (err) {
        entry.error = String(err?.message || err);
      }
    }
    channels.push(entry);
  }

  const alertPhone = String(process.env.SECURITY_ALERT_PHONE || process.env.SYSTEM_DEVELOPER_PHONE || "").trim();
  if (alertPhone) {
    const entry = { channel: "sms", to: maskDestination("sms", alertPhone), ok: false, error: null };
    if (!smsChannelReady()) {
      entry.error = "SMS not configured (AT_API_KEY / AT_USERNAME).";
    } else {
      try {
        await sendTransactionalSms({ to: alertPhone, text: message.slice(0, 320) });
        entry.ok = true;
      } catch (err) {
        entry.error = String(err?.message || err);
      }
    }
    channels.push(entry);
  }

  await ensureSecurityIncident({
    title: "Demo security alert test",
    severity: "LOW",
    message,
    incidentType: "DEMO_ALERT"
  });

  const audit = getSecurityAlertAudit();
  return {
    subject,
    message: "Demo alert dispatch finished. Check email/SMS and server logs for details.",
    channels,
    any_ok: channels.some((c) => c.ok),
    audit
  };
}

async function maybeRaiseSecurityAlert({ user, action, entity, entityId, details }) {
  if (!parseTruthy(process.env.SECURITY_ALERTS_ENABLED, true)) return;
  if (!ALERT_ACTIONS.has(String(action || ""))) return;

  const institutionId = user?.institution_id || details?.institution_id || null;
  const key = cooldownKey(action, institutionId);
  if (withinCooldown(key)) return;

  const failedLoginThreshold = Number(process.env.SECURITY_ALERT_FAILED_LOGIN_THRESHOLD || 40);
  const otpFailThreshold = Number(process.env.SECURITY_ALERT_OTP_FAIL_THRESHOLD || 30);
  const windowMinutes = Number(process.env.SECURITY_ALERT_WINDOW_MINUTES || 60);

  if (action === "LOGIN_FAILED") {
    const total = await countRecentEvents("LOGIN_FAILED", windowMinutes);
    if (total < failedLoginThreshold) return;
    lastAlertAt.set(key, Date.now());
    const message = [
      `IMIS security alert: ${total} failed login attempts in the last ${windowMinutes} minutes.`,
      institutionId ? `Institution ID: ${institutionId}` : "Scope: platform-wide",
      details?.reason ? `Latest reason: ${details.reason}` : "",
      "Review Security & Audit → Incident Response immediately."
    ]
      .filter(Boolean)
      .join("\n");
    await ensureSecurityIncident({
      title: "Brute-force login spike",
      severity: "HIGH",
      message,
      institutionId
    });
    await dispatchSecurityAlert({
      subject: "IMIS Security Alert — Failed login spike",
      message,
      institutionId
    });
    return;
  }

  if (action === "OTP_DISPATCH_FAILED" || action === "OTP_VERIFY_FAILED") {
    const total = await countRecentEvents(action, windowMinutes);
    if (total < otpFailThreshold) return;
    lastAlertAt.set(key, Date.now());
    const message = [
      `IMIS security alert: ${total} ${action} events in ${windowMinutes} minutes.`,
      "Possible credential stuffing or SMS/email abuse.",
      "Verify OTP provider health and review audit logs."
    ].join("\n");
    await ensureSecurityIncident({
      title: "OTP abuse pattern detected",
      severity: "MEDIUM",
      message,
      institutionId
    });
    await dispatchSecurityAlert({
      subject: "IMIS Security Alert — OTP failures",
      message,
      institutionId
    });
    return;
  }

  if (action === "ACCOUNT_LOCKED" || action === "CROSS_TENANT_ACCESS_DENIED" || action === "UNAUTHORIZED_UPLOAD_ACCESS") {
    lastAlertAt.set(key, Date.now());
    const message = [
      `IMIS security event: ${action}`,
      entity ? `Entity: ${entity}${entityId ? ` #${entityId}` : ""}` : "",
      details ? JSON.stringify(details).slice(0, 480) : ""
    ]
      .filter(Boolean)
      .join("\n");
    await dispatchSecurityAlert({
      subject: `IMIS Security Alert — ${action}`,
      message,
      institutionId
    });
  }
}

module.exports = {
  maybeRaiseSecurityAlert,
  dispatchSecurityAlert,
  dispatchEmergencyControlAlert,
  ensureSecurityIncident,
  getSecurityAlertAudit,
  sendDemoSecurityAlert,
  EMERGENCY_ALERT_ACTIONS
};
