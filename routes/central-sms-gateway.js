"use strict";

const REV = "rev-csg-v2";
const csgService = require("../src/services/csg/csgService");
const { getCapacityDashboard, getCapacityForecast } = require("../src/services/csg/csgCapacityService");
const { getTemplates, saveTemplate, previewTemplate } = require("../src/services/csg/csgTemplateService");
const {
  listProviders,
  listDevices,
  upsertDeviceHeartbeat,
  listMessages,
  getMessageById,
  insertAudit,
  ensureInstitutionQuota,
  analyticsSummary,
  seedDefaultProviders
} = require("../src/services/csg/csgRepository");
const { normalizePhoneKenya } = require("../src/services/comms/commsService");

const CSG_ROLES = [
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

function mountCentralSmsGatewayRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, query } = deps;
  if (!app || !query) return;

  const resolveInstitution = async (req) => {
    if (deps.resolvePlatformServiceInstitutionScope) {
      return deps.resolvePlatformServiceInstitutionScope(
        req.user,
        req.query?.institution_id || req.body?.institution_id
      );
    }
    return Number(req.user?.institution_id || 0) || null;
  };

  const guard = [auth, enforceRole ? enforceRole(CSG_ROLES) : null].filter(Boolean);

  app.get("/api/central-sms-gateway/health", asyncHandler(async (req, res) => {
    await csgService.ensureReady(query);
    const summary = await csgService.getHealthSummary(query);
    return res.json({ ok: true, rev: REV, ...summary });
  }));

  app.get("/api/central-sms-gateway/dashboard", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    const dashboard = await csgService.getFullDashboard(query, institutionId);
    return res.json({ ok: true, rev: REV, dashboard });
  }));

  app.post("/api/central-sms-gateway/devices/sync", guard, asyncHandler(async (req, res) => {
    const { syncDevicesFromRelay } = require("../src/services/csg/csgDeviceSyncService");
    await csgService.ensureReady(query);
    const sync = await syncDevicesFromRelay(query);
    await insertAudit(query, {
      institution_id: await resolveInstitution(req),
      action: "devices_sync",
      actor_user_id: req.user?.id,
      ip_address: clientIp(req),
      detail_json: sync
    });
    return res.json({ ok: true, sync, rev: REV });
  }));

  app.post("/api/central-sms-gateway/test-send", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const phone = normalizePhoneKenya(req.body?.to || req.body?.phone);
    if (!phone) return res.status(400).json({ error: "Valid test phone required." });
    const body = String(req.body?.body || "IMIS SYSTEM:\nCentral SMS Gateway test — your line is working.").trim();
    const { queueStaffSms, scheduleFlushMessageQueue } = require("../src/services/comms/commsService");
    const result = await queueStaffSms(query, {
      institutionId,
      staffRecipients: [{ id: req.user?.id, phone, name: "Gateway Test" }],
      body,
      priority: "emergency",
      actorUserId: req.user?.id,
      ipAddress: clientIp(req)
    });
    scheduleFlushMessageQueue(query);
    const { runCsgWorkerTick } = require("../src/services/csg/csgWorker");
    setImmediate(() => runCsgWorkerTick(query).catch(() => {}));
    await insertAudit(query, {
      institution_id: institutionId,
      action: "test_send",
      actor_user_id: req.user?.id,
      ip_address: clientIp(req),
      detail_json: { to: csgService.maskPhone(phone), message_ids: result.messageIds }
    });
    return res.json({
      ok: true,
      notice: "Test SMS queued on emergency priority — should arrive within seconds if the phone is online.",
      result,
      rev: REV
    });
  }));

  app.get("/api/central-sms-gateway/providers", guard, asyncHandler(async (req, res) => {
    await csgService.ensureReady(query);
    const rows = await listProviders(query);
    return res.json({ providers: rows, rev: REV });
  }));

  app.get("/api/central-sms-gateway/devices", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    await csgService.ensureReady(query);
    const devices = await listDevices(query, institutionId);
    return res.json({ devices, rev: REV });
  }));

  app.post("/api/central-sms-gateway/devices/heartbeat", asyncHandler(async (req, res) => {
    const deviceKey = String(req.body?.device_key || req.headers["x-csg-device-key"] || "").trim();
    if (!deviceKey) return res.status(400).json({ error: "device_key required." });
    await csgService.ensureReady(query);
    const id = await upsertDeviceHeartbeat(query, deviceKey, req.body || {});
    if (!id) return res.status(404).json({ error: "Device not registered." });
    return res.json({ ok: true, device_id: id });
  }));

  app.get("/api/central-sms-gateway/capacity", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    await csgService.ensureReady(query);
    const capacity = await getCapacityDashboard(query, institutionId);
    return res.json({ capacity, rev: REV });
  }));

  app.get("/api/central-sms-gateway/capacity/forecast", guard, asyncHandler(async (req, res) => {
    await csgService.ensureReady(query);
    const forecast = await getCapacityForecast(query, {
      institutionCount: Number(req.query.institution_count || 1600),
      avgSmsPerSchoolPerDay: Number(req.query.avg_sms_per_school || 5),
      growthPct: Number(req.query.growth_pct || 0)
    });
    return res.json({ forecast, rev: REV });
  }));

  app.get("/api/central-sms-gateway/quota", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const quota = await ensureInstitutionQuota(query, institutionId);
    return res.json({ quota, rev: REV });
  }));

  app.post("/api/central-sms-gateway/send", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const phone = normalizePhoneKenya(req.body?.to || req.body?.recipient_phone);
    const body = String(req.body?.body || req.body?.message || "").trim();
    if (!phone || !body) return res.status(400).json({ error: "to and body are required." });
    const priority = String(req.body?.priority || "normal").toLowerCase();
    const messageType = String(req.body?.message_type || "manual").toLowerCase();
    if (priority === "critical" || messageType === "otp") {
      const result = await csgService.sendCriticalSync(query, {
        institutionId,
        to: phone,
        body,
        messageType: messageType === "otp" ? "otp" : messageType
      });
      await insertAudit(query, {
        institution_id: institutionId,
        action: "send_critical",
        actor_user_id: req.user?.id,
        ip_address: clientIp(req),
        detail_json: { to: csgService.maskPhone(phone), provider: result.providerKey }
      });
      return res.json({ ok: true, critical: true, result, rev: REV });
    }
    const queued = await csgService.enqueueMessage(query, {
      institutionId,
      recipientPhone: phone,
      body,
      messageType,
      priority
    });
    const { scheduleFlushMessageQueue } = require("../src/services/comms/commsService");
    scheduleFlushMessageQueue(query);
    const { runCsgWorkerTick } = require("../src/services/csg/csgWorker");
    setImmediate(() => runCsgWorkerTick(query).catch(() => {}));
    await insertAudit(query, {
      institution_id: institutionId,
      action: "enqueue",
      actor_user_id: req.user?.id,
      entity_type: "csg_message",
      entity_id: queued.id,
      ip_address: clientIp(req)
    });
    return res.json({ ok: true, queued, rev: REV });
  }));

  app.get("/api/central-sms-gateway/messages", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const messages = await listMessages(query, institutionId, {
      status: req.query.status || null,
      limit: Number(req.query.limit || 50),
      offset: Number(req.query.offset || 0)
    });
    return res.json({ messages, rev: REV });
  }));

  app.get("/api/central-sms-gateway/messages/:id", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    const row = await getMessageById(query, institutionId, Number(req.params.id));
    if (!row) return res.status(404).json({ error: "Message not found." });
    return res.json({ message: row, rev: REV });
  }));

  app.get("/api/central-sms-gateway/templates", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const templates = await getTemplates(query, institutionId);
    return res.json({ templates, rev: REV });
  }));

  app.post("/api/central-sms-gateway/templates", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const id = await saveTemplate(query, institutionId, {
      ...req.body,
      created_by_user_id: req.user?.id
    });
    return res.json({ ok: true, template_id: id, rev: REV });
  }));

  app.post("/api/central-sms-gateway/templates/preview", guard, asyncHandler(async (req, res) => {
    const rendered = await previewTemplate(req.body?.body_template, req.body?.variables || {});
    return res.json({ rendered, rev: REV });
  }));

  app.get("/api/central-sms-gateway/analytics/summary", guard, asyncHandler(async (req, res) => {
    const institutionId = await resolveInstitution(req);
    if (!institutionId) return res.status(400).json({ error: "institution_id required." });
    const summary = await analyticsSummary(query, institutionId);
    return res.json({ summary, rev: REV });
  }));

  app.post("/api/central-sms-gateway/admin/seed", guard, asyncHandler(async (req, res) => {
    if (!["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER"].includes(req.user?.role)) {
      return res.status(403).json({ error: "SSD only." });
    }
    await seedDefaultProviders(query);
    return res.json({ ok: true, rev: REV });
  }));
}

module.exports = { mountCentralSmsGatewayRoutes, REV };
