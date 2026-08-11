"use strict";

const { query } = require("../config/db");

const HOI_ROLES = ["HEAD_OF_INSTITUTION", "HEAD_OF_INSTITUTION_2"];
const SSD_ROLES = ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"];

function parseJson(val, fallback = null) {
  if (val == null) return fallback;
  if (typeof val === "object") return val;
  try { return JSON.parse(val); } catch (_) { return fallback; }
}

function clampLimit(limit, fallback = 50, max = 200) {
  const n = Number.parseInt(String(limit ?? ""), 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(n, max);
}

function toMysqlDatetime(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 19).replace("T", " ");
}

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS enterprise_communications (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      sender_user_id INT UNSIGNED NOT NULL,
      sender_name VARCHAR(255) NULL,
      title VARCHAR(500) NOT NULL,
      message_body MEDIUMTEXT NOT NULL,
      institution_ids JSON NOT NULL,
      recipient_user_ids JSON NOT NULL,
      channels JSON NOT NULL,
      scheduled_delivery_at DATETIME NULL,
      sent_at DATETIME NULL,
      status ENUM('draft','scheduled','waiting','delivered','partial','failed') NOT NULL DEFAULT 'waiting',
      delivery_log JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_ec_status (status),
      KEY idx_ec_scheduled (scheduled_delivery_at),
      KEY idx_ec_sent (sent_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
  await query(`
    CREATE TABLE IF NOT EXISTS enterprise_communication_inbox (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      communication_id BIGINT UNSIGNED NOT NULL,
      institution_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      title VARCHAR(500) NOT NULL,
      message_body MEDIUMTEXT NOT NULL,
      channel VARCHAR(32) NOT NULL DEFAULT 'dashboard',
      is_read TINYINT(1) NOT NULL DEFAULT 0,
      delivered_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_eci_user (user_id, is_read),
      KEY idx_eci_inst (institution_id),
      KEY idx_eci_comm (communication_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `).catch(() => {});
}

async function listInstitutions() {
  return query(
    `SELECT id, institution_name AS name, institution_code AS code, county, email, phone
     FROM institutions
     WHERE COALESCE(is_active, 1) = 1
     ORDER BY institution_name ASC`
  ).catch(() => []);
}

async function listHoiRecipients(institutionIds = []) {
  if (!institutionIds.length) return [];
  const ph = institutionIds.map(() => "?").join(",");
  const rows = await query(
    `SELECT u.id, u.institution_id, u.full_name, u.email, u.phone, u.role,
            i.institution_name, i.institution_code
     FROM users u
     JOIN institutions i ON i.id = u.institution_id
     WHERE u.is_active = 1
       AND u.institution_id IN (${ph})
       AND u.role IN (?, ?)
     ORDER BY i.institution_name, u.role, u.full_name`,
    [...institutionIds, ...HOI_ROLES]
  ).catch(() => []);
  return rows.map((r) => ({
    ...r,
    institution_name: r.institution_name || r.institution_code || ""
  }));
}

async function listCommunications(limit = 50) {
  await ensureTables();
  const lim = clampLimit(limit, 50, 200);
  const rows = await query(
    `SELECT * FROM enterprise_communications ORDER BY id DESC LIMIT ${lim}`
  );
  return rows.map((r) => ({
    ...r,
    institution_ids: parseJson(r.institution_ids, []),
    recipient_user_ids: parseJson(r.recipient_user_ids, []),
    channels: parseJson(r.channels, []),
    delivery_log: parseJson(r.delivery_log, [])
  }));
}


async function dispatchCommunication(row, deps = {}) {
  const { sendEmail, sendSms, queueStaffSms } = deps;
  const { buildEnterpriseCommunicationEmail } = require("./emailTemplateService");
  const institutionIds = parseJson(row.institution_ids, []);
  const recipientIds = parseJson(row.recipient_user_ids, []);
  const channels = parseJson(row.channels, []);
  const useEmail = channels.includes("email");
  const useSms = channels.includes("sms");
  const useDashboard = channels.includes("dashboard");
  const log = [];
  let okCount = 0;
  let failCount = 0;

  let recipients = [];
  if (recipientIds.length) {
    const ph = recipientIds.map(() => "?").join(",");
    recipients = await query(
      `SELECT id, institution_id, full_name, email, phone, role FROM users WHERE id IN (${ph}) AND is_active = 1`,
      recipientIds
    ).catch(() => []);
  } else if (institutionIds.length) {
    recipients = await listHoiRecipients(institutionIds);
  }

  for (const user of recipients) {
    const entry = { user_id: user.id, name: user.full_name, channels: {} };
    if (useDashboard) {
      try {
        await query(
          `INSERT INTO enterprise_communication_inbox
           (communication_id, institution_id, user_id, title, message_body, channel, delivered_at)
           VALUES (?,?,?,?,?,?,NOW())`,
          [row.id, user.institution_id, user.id, row.title, row.message_body, "dashboard"]
        );
        entry.channels.dashboard = "delivered";
        okCount += 1;
      } catch (e) {
        entry.channels.dashboard = `failed: ${e.message}`;
        failCount += 1;
      }
    }
    if (useEmail && user.email && sendEmail) {
      try {
        const personalized = buildEnterpriseCommunicationEmail({
          title: row.title,
          messageBody: row.message_body,
          senderName: row.sender_name || "THE-IMIS",
          recipientName: user.full_name || user.username || ""
        });
        await sendEmail({
          to: String(user.email).trim(),
          subject: personalized.subject,
          text: personalized.text,
          html: personalized.html,
          preheader: personalized.preheader
        });
        entry.channels.email = "delivered";
        okCount += 1;
      } catch (e) {
        entry.channels.email = `failed: ${e.message}`;
        failCount += 1;
      }
    }
    if (useSms && user.phone) {
      try {
        if (queueStaffSms) {
          await queueStaffSms({
            institutionId: user.institution_id,
            phone: user.phone,
            message: `${row.title}: ${String(row.message_body).slice(0, 140)}`
          });
        } else if (sendSms) {
          await sendSms({ to: user.phone, message: `${row.title}: ${String(row.message_body).slice(0, 140)}` });
        }
        entry.channels.sms = "queued";
        okCount += 1;
      } catch (e) {
        entry.channels.sms = `failed: ${e.message}`;
        failCount += 1;
      }
    }
    log.push(entry);
  }

  const status = failCount && okCount ? "partial" : (failCount && !okCount ? "failed" : "delivered");
  await query(
    `UPDATE enterprise_communications SET status=?, sent_at=NOW(), delivery_log=? WHERE id=?`,
    [status, JSON.stringify(log), row.id]
  );
  return { status, log, okCount, failCount };
}

async function createAndSend(payload, user, deps = {}) {
  await ensureTables();
  const institutionIds = (payload.institution_ids || []).map(Number).filter((n) => n > 0);
  const recipientIds = (payload.recipient_user_ids || []).map(Number).filter((n) => n > 0);
  const channels = Array.isArray(payload.channels) ? payload.channels.filter(Boolean) : [];
  const title = String(payload.title || "").trim();
  const messageBody = String(payload.message_body || "").trim();
  if (!title) throw new Error("Title is required.");
  if (!messageBody) throw new Error("Message is required.");
  if (!institutionIds.length) throw new Error("Select at least one institution.");
  if (!channels.length) throw new Error("Select at least one channel.");

  const scheduledRaw = String(payload.scheduled_delivery_at || "").trim();
  const scheduledAt = scheduledRaw ? new Date(scheduledRaw) : null;
  const now = new Date();
  const sendNow = !scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt <= now;

  const initialStatus = sendNow ? "waiting" : "scheduled";
  const result = await query(
    `INSERT INTO enterprise_communications
     (sender_user_id, sender_name, title, message_body, institution_ids, recipient_user_ids, channels, scheduled_delivery_at, status)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      user.id,
      user.full_name || user.username || "SSD",
      title,
      messageBody,
      JSON.stringify(institutionIds),
      JSON.stringify(recipientIds),
      JSON.stringify(channels),
      toMysqlDatetime(scheduledAt),
      initialStatus
    ]
  );
  const id = Number(result.insertId);
  const row = {
    id,
    title,
    message_body: messageBody,
    institution_ids: institutionIds,
    recipient_user_ids: recipientIds,
    channels
  };

  if (sendNow) {
    const dispatch = await dispatchCommunication(row, deps);
    return { id, status: dispatch.status, message: "Message sent successfully.", dispatch };
  }
  return { id, status: "scheduled", message: "Message scheduled successfully.", scheduled_at: scheduledAt };
}

async function listDueScheduledCommunications(limit = 20) {
  await ensureTables();
  const lim = clampLimit(limit, 20, 100);
  const rows = await query(
    `SELECT * FROM enterprise_communications
     WHERE status = 'scheduled'
       AND scheduled_delivery_at IS NOT NULL
       AND scheduled_delivery_at <= NOW()
     ORDER BY scheduled_delivery_at ASC
     LIMIT ${lim}`
  ).catch(() => []);
  return rows.map((r) => ({
    ...r,
    institution_ids: parseJson(r.institution_ids, []),
    recipient_user_ids: parseJson(r.recipient_user_ids, []),
    channels: parseJson(r.channels, [])
  }));
}

async function processDueScheduledCommunications(deps = {}) {
  const due = await listDueScheduledCommunications();
  const results = [];
  for (const row of due) {
    try {
      await query(
        `UPDATE enterprise_communications SET status='waiting' WHERE id=? AND status='scheduled'`,
        [row.id]
      );
      const dispatch = await dispatchCommunication(row, deps);
      results.push({ id: row.id, status: dispatch.status, ok: true });
    } catch (err) {
      await query(
        `UPDATE enterprise_communications SET status='failed', delivery_log=? WHERE id=?`,
        [JSON.stringify([{ error: err.message || String(err) }]), row.id]
      ).catch(() => {});
      results.push({ id: row.id, status: "failed", ok: false, error: err.message });
    }
  }
  return results;
}

let schedulerTimer = null;

function startEnterpriseCommunicationScheduler(deps = {}, intervalMs = 30000) {
  if (schedulerTimer) return schedulerTimer;
  const tick = async () => {
    try {
      const processed = await processDueScheduledCommunications(deps);
      if (processed.length) {
        // eslint-disable-next-line no-console
        console.info(`[enterprise-communication] dispatched ${processed.length} scheduled message(s)`);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[enterprise-communication] scheduler tick failed:", err?.message || err);
    }
  };
  void tick();
  schedulerTimer = setInterval(tick, Math.max(Number(intervalMs) || 30000, 5000));
  if (typeof schedulerTimer.unref === "function") schedulerTimer.unref();
  return schedulerTimer;
}

module.exports = {
  ensureTables,
  listInstitutions,
  listHoiRecipients,
  listCommunications,
  createAndSend,
  dispatchCommunication,
  listDueScheduledCommunications,
  processDueScheduledCommunications,
  startEnterpriseCommunicationScheduler,
  HOI_ROLES,
  SSD_ROLES
};
