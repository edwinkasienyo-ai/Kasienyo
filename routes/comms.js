"use strict";

const REV = "rev-comms-center-phase1-v6";
const {
  ensureInstitutionComms,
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
  getRecipientsByIds,
  cancelMessage,
  updatePendingMessage,
  dashboardSummaryWithHealth,
  scheduleFlushMessageQueue,
  broadcastInstitutionAnnouncement,
  inviteStaffToEvent,
  listCommsEvents,
  createCommsEvent,
  getCommsEventById,
  smsSegments,
  normalizePhoneKenya
} = require("../src/services/comms/commsService");

const COMMS_ROLES = [
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ADMIN",
  "SYSTEM_ADMINISTRATOR",
  "ICT_MANAGER",
  "DIRECTOR_OF_STUDIES"
];

function clientIp(req) {
  return String(
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim()
    || req.headers["x-real-ip"]
    || req.socket?.remoteAddress
    || ""
  ).slice(0, 64);
}

function formatMessageForApi(row) {
  if (!row) return row;
  return {
    ...row,
    created_at: row.created_at ? String(row.created_at) : null,
    updated_at: row.updated_at ? String(row.updated_at) : null,
    sent_at: row.sent_at ? String(row.sent_at) : null,
    delivered_at: row.delivered_at ? String(row.delivered_at) : null
  };
}

function mountCommsRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, query, auditLog } = deps;
  if (!app || !auth || !query) return;

  const resolveInstitution = async (req) => {
    if (deps.resolvePlatformServiceInstitutionScope) {
      return deps.resolvePlatformServiceInstitutionScope(
        req.user,
        req.query?.institution_id || req.body?.institution_id
      );
    }
    return Number(req.user?.institution_id || 0) || null;
  };

  const guard = [auth, enforceRole ? enforceRole(COMMS_ROLES) : null].filter(Boolean);

  app.get(
    "/api/comms/health",
    ...guard,
    asyncHandler(async (req, res) => {
      res.json({ rev: REV, status: "ok", module: "comms-center" });
    })
  );

  app.get(
    "/api/comms/dashboard/summary",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      await ensureInstitutionComms(query, institutionId);
      const summary = await dashboardSummaryWithHealth(query, institutionId);
      res.json({ rev: REV, summary });
    })
  );

  app.get(
    "/api/comms/staff-recipients",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const type = req.query?.type || "staff";
      const items = await listCommsRecipients(query, institutionId, type, req.query?.q || req.query?.search || "");
      res.json({
        rev: REV,
        type,
        items: items.map((r) => ({
          id: r.id,
          name: r.full_name,
          phone: r.phone,
          email: r.email,
          role: r.role,
          phone_normalized: normalizePhoneKenya(r.phone)
        }))
      });
    })
  );

  app.post(
    "/api/comms/messages/send",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const body = String(req.body?.body || req.body?.message || "").trim();
      if (!body) return res.status(400).json({ error: "Message body is required.", rev: REV });
      const staffIds = (req.body?.staff_ids || req.body?.recipient_ids || [])
        .map((x) => Number(x))
        .filter((n) => n > 0);
      let staffRecipients = [];
      if (staffIds.length) {
        const rows = await getRecipientsByIds(query, institutionId, staffIds);
        staffRecipients = rows.map((row) => ({
          id: row.id,
          phone: row.phone,
          name: row.full_name
        })).filter((r) => r.phone);
      } else if (Array.isArray(req.body?.staff_recipients)) {
        staffRecipients = req.body.staff_recipients;
      } else if (Array.isArray(req.body?.recipients)) {
        staffRecipients = req.body.recipients;
      }
      if (!staffRecipients.length) {
        return res.status(400).json({ error: "Select at least one staff recipient.", rev: REV });
      }
      const priority = String(req.body?.priority || "medium").toLowerCase();
      const result = await queueStaffSms(query, {
        institutionId,
        staffRecipients,
        body,
        priority: ["low", "medium", "high", "emergency"].includes(priority) ? priority : "medium",
        actorUserId: req.user?.id,
        ipAddress: clientIp(req)
      });
      if (typeof auditLog === "function") {
        await auditLog(req.user, "COMMS_STAFF_SMS_QUEUE", "comms_messages", institutionId, {
          count: result.messageIds.length,
          skipped: result.skipped.length
        });
      }
      res.json({
        rev: REV,
        ...result,
        segments: smsSegments(body),
        message: result.dailyLimitReached
          ? `Daily SMS limit reached (${result.sentToday}/${result.dailyLimit}). ${result.messageIds.length} message(s) queued.`
          : `${result.messageIds.length} message(s) queued for delivery via Safaricom line.${result.skipped?.length ? ` ${result.skipped.length} skipped.` : ""}`
      });
    })
  );

  app.get(
    "/api/comms/messages",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const failedOnly = ["1", "true", "yes", "failed"].includes(
        String(req.query?.failed || req.query?.view || "").toLowerCase()
      );
      const items = await listMessages(query, institutionId, {
        status: req.query?.status || null,
        channel: req.query?.channel || null,
        failedOnly,
        limit: req.query?.limit
      });
      res.json({ rev: REV, items: items.map(formatMessageForApi) });
    })
  );

  app.post(
    "/api/comms/messages/process-pending",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      await scheduleFlushMessageQueue(query);
      const items = await listMessages(query, institutionId, { limit: 100 });
      res.json({ rev: REV, notice: "Queue processed.", items: items.map(formatMessageForApi) });
    })
  );

  app.post(
    "/api/dashboard/announcement-broadcast",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const title = String(req.body?.title || "").trim();
      const message = String(req.body?.message || "").trim();
      const audience = req.body?.audience_role || req.body?.audience || "ALL";
      const deliverySms = Boolean(req.body?.delivery_sms);
      const deliveryEmail = Boolean(req.body?.delivery_email);
      if (!title || !message) return res.status(400).json({ error: "Title and message are required.", rev: REV });
      const result = await broadcastInstitutionAnnouncement(query, {
        institutionId,
        title,
        message,
        audienceRole: audience,
        deliverySms,
        deliveryEmail,
        actorUserId: req.user?.id,
        ipAddress: clientIp(req)
      });
      res.json({
        rev: REV,
        ...result,
        message: deliverySms
          ? `Announcement saved. ${result.sms?.messageIds?.length || 0} SMS queued for staff.`
          : "Announcement saved to institution feed."
      });
    })
  );

  app.get(
    "/api/comms/events",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const items = await listCommsEvents(query, institutionId, req.query?.limit);
      res.json({ rev: REV, items });
    })
  );

  app.post(
    "/api/comms/events",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const event = await createCommsEvent(query, institutionId, {
        event_type: req.body?.event_type || req.body?.type || "meeting",
        title: req.body?.title,
        description: req.body?.description || req.body?.message,
        venue: req.body?.venue,
        starts_at: req.body?.starts_at || req.body?.start_at,
        ends_at: req.body?.ends_at,
        audience: req.body?.audience || "ALL",
        created_by_user_id: req.user?.id
      });
      if (req.body?.send_invites) {
        await inviteStaffToEvent(query, institutionId, event.id, req.user?.id, clientIp(req));
      }
      res.status(201).json({ rev: REV, event, notice: req.body?.send_invites ? "Event created and SMS invites queued." : "Event created." });
    })
  );

  app.post(
    "/api/comms/events/:id/invite",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const payload = await inviteStaffToEvent(query, institutionId, Number(req.params.id), req.user?.id, clientIp(req));
      res.json({
        rev: REV,
        event: payload.event,
        sms: payload.sms,
        notice: `${payload.sms?.messageIds?.length || 0} meeting invitation SMS queued.`
      });
    })
  );

  app.get(
    "/api/comms/messages/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const msg = await getMessageById(query, institutionId, Number(req.params.id));
      if (!msg) return res.status(404).json({ error: "Message not found.", rev: REV });
      res.json({ rev: REV, message: formatMessageForApi(msg) });
    })
  );

  app.post(
    "/api/comms/messages/:id/retry",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const msg = await retryMessage(query, institutionId, Number(req.params.id), req.user?.id, clientIp(req));
      res.json({ rev: REV, message: formatMessageForApi(msg), notice: "Message re-queued for delivery." });
    })
  );

  app.patch(
    "/api/comms/messages/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const msg = await updatePendingMessage(query, institutionId, Number(req.params.id), {
        rendered_body: req.body?.body || req.body?.rendered_body,
        recipient_phone: req.body?.phone || req.body?.recipient_phone
      });
      await scheduleFlushMessageQueue(query);
      res.json({ rev: REV, message: formatMessageForApi(msg), notice: "Message updated and re-queued." });
    })
  );

  app.delete(
    "/api/comms/messages/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const msg = await cancelMessage(query, institutionId, Number(req.params.id));
      res.json({ rev: REV, message: formatMessageForApi(msg), notice: "Message cancelled." });
    })
  );

  app.get(
    "/api/comms/providers",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      await ensureInstitutionComms(query, institutionId);
      const rows = await listProviders(query, institutionId);
      res.json({ rev: REV, items: rows.map(providerToApi) });
    })
  );

  app.patch(
    "/api/comms/providers/:id",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const row = await updateProvider(query, institutionId, Number(req.params.id), {
        name: req.body?.name,
        is_enabled: req.body?.is_enabled,
        config: req.body?.config
      });
      res.json({ rev: REV, provider: providerToApi(row) });
    })
  );

  app.post(
    "/api/comms/providers/:id/ping",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const health = await pingProvider(query, institutionId, Number(req.params.id));
      res.json({ rev: REV, health });
    })
  );

  app.post(
    "/api/comms/providers/:id/test",
    ...guard,
    asyncHandler(async (req, res) => {
      const institutionId = await resolveInstitution(req);
      if (!institutionId) return res.status(400).json({ error: "Institution scope required.", rev: REV });
      const phone = req.body?.phone || req.body?.test_phone;
      const result = await testProviderSms(
        query,
        institutionId,
        Number(req.params.id),
        phone,
        req.user?.id,
        clientIp(req)
      );
      res.json({
        rev: REV,
        ...result,
        message: "Test SMS queued (priority: emergency). Check Outbox for delivery status."
      });
    })
  );
}

module.exports = { mountCommsRoutes, REV };
