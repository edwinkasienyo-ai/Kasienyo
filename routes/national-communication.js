"use strict";

const { auth } = require("../src/middleware/auth");

const REV = "rev551-comm-v2";
const LEADERSHIP_ROLES = [
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ADMIN"
];

function jsonStr(v) {
  try { return JSON.stringify(v ?? {}); } catch (_) { return "{}"; }
}

function mountNationalCommunicationRoutes(app, deps = {}) {
  const query = deps.query;
  const sendEmail = deps.sendTransactionalEmail;
  const sendSms = deps.sendTransactionalSms;

  async function ensureTable() {
    await query(`
      CREATE TABLE IF NOT EXISTS national_communication_messages (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        sender_user_id INT UNSIGNED NOT NULL,
        sender_name VARCHAR(255) NULL,
        sender_role VARCHAR(64) NULL,
        portal ENUM('moe','tsc') NOT NULL,
        channel VARCHAR(64) NOT NULL,
        title VARCHAR(500) NOT NULL,
        body MEDIUMTEXT NOT NULL,
        recipient_scope JSON NULL,
        institution_count INT UNSIGNED NOT NULL DEFAULT 0,
        recipient_count INT UNSIGNED NOT NULL DEFAULT 0,
        scheduled_at DATETIME NULL,
        sent_at DATETIME NULL,
        status ENUM('draft','scheduled','sent','failed') NOT NULL DEFAULT 'sent',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_portal_sent (portal, sent_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `).catch(() => {});
    await query(
      `ALTER TABLE national_communication_messages
       ADD COLUMN recipient_count INT UNSIGNED NOT NULL DEFAULT 0`
    ).catch(() => {});
  }

  function allowedPortal(role) {
    const r = String(role || "").toUpperCase().replace(/[\s-]+/g, "_");
    if (["MOD", "MINISTRY_OF_EDUCATION", "MOE"].includes(r)) return "moe";
    if (r === "TSC") return "tsc";
    if (["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "SYSTEM_ADMINISTRATOR"].includes(r)) return "both";
    return null;
  }

  async function listInstitutions() {
    return query(
      `SELECT id, institution_name AS name, institution_code AS code, county
       FROM institutions
       WHERE status IS NULL OR LOWER(TRIM(status)) IN ('active','approved','')
       ORDER BY institution_name ASC`
    ).catch(() => []);
  }

  async function resolveTargetInstitutionIds(scope = {}) {
    const mode = String(scope.mode || scope.receipts || "all").toLowerCase();
    if (mode === "some") {
      const ids = (scope.institution_ids || scope.institutions || [])
        .map((x) => Number(x))
        .filter((n) => n > 0);
      return [...new Set(ids)];
    }
    const rows = await listInstitutions();
    return rows.map((r) => Number(r.id)).filter((n) => n > 0);
  }

  async function loadLeadershipUsers(institutionIds = []) {
    if (!institutionIds.length) return [];
    const placeholders = institutionIds.map(() => "?").join(",");
    return query(
      `SELECT id, institution_id, full_name, email, phone, role
       FROM users
       WHERE is_active = 1
         AND institution_id IN (${placeholders})
         AND role IN (?,?,?,?)`,
      [...institutionIds, ...LEADERSHIP_ROLES]
    ).catch(() => []);
  }

  async function dispatchNationalMessage({ portal, channel, title, body, institutionIds, senderUserId }) {
    const users = await loadLeadershipUsers(institutionIds);
    const uniqueInst = new Set(institutionIds);
    const today = new Date().toISOString().slice(0, 10);
    const useDashboard = ["all", "dashboard", "dashboard_email"].includes(channel);
    const useEmail = ["all", "email", "dashboard_email", "email_sms"].includes(channel);
    const useSms = ["all", "sms", "email_sms"].includes(channel);
    let delivered = 0;

    for (const instId of uniqueInst) {
      if (useDashboard) {
        await query(
          `INSERT INTO communication_announcements
           (institution_id, title, message, audience, start_date, end_date, created_by_user_id)
           VALUES (?,?,?,?,?,?,?)`,
          [
            instId,
            title,
            body,
            portal === "moe" ? "MoE National" : "TSC National",
            today,
            today,
            String(senderUserId || "")
          ]
        ).catch(() => {});
        delivered += 1;
      }
    }

    for (const user of users) {
      const email = String(user.email || "").trim();
      const phone = String(user.phone || "").trim();
      try {
        if (useEmail && email && typeof sendEmail === "function") {
          await sendEmail({
            to: email,
            subject: title,
            text: body
          });
          delivered += 1;
        }
        if (useSms && phone && typeof sendSms === "function") {
          await sendSms({ to: phone, text: `${title}: ${body}`.slice(0, 480) });
          delivered += 1;
        }
      } catch (_) {
        /* best-effort per recipient */
      }
    }

    return { recipient_count: users.length, delivered, institution_count: uniqueInst.size };
  }

  app.get("/api/national-communication/institutions", auth, async (req, res) => {
    try {
      const portal = allowedPortal(req.user?.role);
      if (!portal) return res.status(403).json({ error: "Insufficient role.", rev: REV });
      const items = await listInstitutions();
      res.json({ items, rev: REV });
    } catch (err) {
      res.status(500).json({ error: err.message || "Failed to load institutions.", rev: REV });
    }
  });

  app.get("/api/national-communication/messages", auth, async (req, res) => {
    try {
      await ensureTable();
      const portal = allowedPortal(req.user?.role);
      if (!portal) return res.status(403).json({ error: "Insufficient role.", rev: REV });
      const filter = portal === "both" ? String(req.query.portal || "moe").toLowerCase() : portal;
      const rows = await query(
        `SELECT id, sender_name, sender_role, portal, channel, title,
                institution_count, recipient_count, scheduled_at, sent_at, status, created_at
         FROM national_communication_messages
         WHERE portal = ?
         ORDER BY COALESCE(sent_at, created_at) DESC
         LIMIT 200`,
        [filter]
      );
      res.json({ items: rows, rev: REV });
    } catch (err) {
      res.status(500).json({ error: err.message || "Failed to load messages.", rev: REV });
    }
  });

  app.post("/api/national-communication/send", auth, async (req, res) => {
    try {
      await ensureTable();
      const portalAccess = allowedPortal(req.user?.role);
      if (!portalAccess) return res.status(403).json({ error: "Insufficient role.", rev: REV });

      const body = req.body || {};
      const title = String(body.title || "").trim();
      const message = String(body.body || body.message || "").trim();
      const channel = String(body.channel || "dashboard").trim();
      const targetPortal = portalAccess === "both"
        ? String(body.portal || "moe").toLowerCase()
        : portalAccess;
      if (!title || !message) {
        return res.status(400).json({ error: "Title and message are required.", rev: REV });
      }

      const recipientScope = body.recipient_scope || {
        mode: body.receipts || body.receipt_mode || "all",
        institution_ids: body.institution_ids || []
      };
      const institutionIds = await resolveTargetInstitutionIds(recipientScope);
      if (!institutionIds.length) {
        return res.status(400).json({ error: "Select at least one institution recipient.", rev: REV });
      }

      let scheduledAt = body.scheduled_at || body.send_at || null;
      if (scheduledAt) scheduledAt = String(scheduledAt).replace("T", " ").slice(0, 19);
      const scheduleMs = scheduledAt ? new Date(scheduledAt.replace(" ", "T")).getTime() : 0;
      const nowMs = Date.now();
      const isFuture = scheduleMs && scheduleMs > nowMs + 15000;

      let status = isFuture ? "scheduled" : "sent";
      let sentAt = isFuture ? null : new Date();
      let dispatch = { recipient_count: 0, delivered: 0, institution_count: institutionIds.length };

      if (!isFuture) {
        dispatch = await dispatchNationalMessage({
          portal: targetPortal,
          channel,
          title,
          body: message,
          institutionIds,
          senderUserId: req.user.id
        });
      }

      const result = await query(
        `INSERT INTO national_communication_messages
         (sender_user_id, sender_name, sender_role, portal, channel, title, body,
          recipient_scope, institution_count, recipient_count, scheduled_at, sent_at, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          req.user.id,
          req.user.full_name || req.user.username || "Sender",
          req.user.role || "",
          targetPortal,
          channel,
          title,
          message,
          jsonStr({ ...recipientScope, institution_ids: institutionIds }),
          dispatch.institution_count || institutionIds.length,
          dispatch.recipient_count || 0,
          scheduledAt || null,
          sentAt,
          status
        ]
      );

      res.status(201).json({
        id: result.insertId,
        institution_count: dispatch.institution_count || institutionIds.length,
        recipient_count: dispatch.recipient_count || 0,
        delivered: dispatch.delivered || 0,
        status,
        rev: REV
      });
    } catch (err) {
      res.status(500).json({ error: err.message || "Send failed.", rev: REV });
    }
  });
}

module.exports = { mountNationalCommunicationRoutes };
