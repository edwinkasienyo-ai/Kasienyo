/**
 * IMIS Enterprise Platform Layer — workflow registry, event bus, notifications (rev253).
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const REV = "rev253";
const DATA_ROOT = path.join(__dirname, "..", "_enterprise");
const { listEngines, REV: ENGINES_REV } = require("../config/imis-national-engines");

const EVENT_CATALOG = [
  { type: "dashboard.refresh", description: "Trigger dashboard intelligence refresh for subscribed scopes", scopes: ["*"] },
  { type: "workflow.started", description: "Enterprise workflow instance started", scopes: ["enterprise", "institution"] },
  { type: "workflow.completed", description: "Enterprise workflow instance completed", scopes: ["enterprise", "institution"] },
  { type: "governance.transition", description: "Governance module state transition", scopes: ["institution", "enterprise"] },
  { type: "notification.queued", description: "Notification queued for delivery", scopes: ["*"] },
  { type: "exam.config.published", description: "Cross-bridge from exam event bus", scopes: ["institution"] },
  { type: "academic.calendar.published", description: "Cross-bridge from academic event bus", scopes: ["institution"] }
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return fallback;
  }
}

function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function newId(prefix = "ent") {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

function nowIso() {
  return new Date().toISOString();
}

function cleanValue(v) {
  if (v == null) return "";
  return String(v).trim();
}

function workflowsDir() {
  return path.join(DATA_ROOT, "workflows");
}

function workflowFile(id) {
  return path.join(workflowsDir(), `${cleanValue(id)}.json`);
}

function eventsFile() {
  return path.join(DATA_ROOT, "events", "log.json");
}

function notificationsQueueFile() {
  return path.join(DATA_ROOT, "notifications", "queue.json");
}

function subscribersFile() {
  return path.join(DATA_ROOT, "events", "subscribers.json");
}

function listWorkflows() {
  ensureDir(workflowsDir());
  return fs
    .readdirSync(workflowsDir())
    .filter((f) => f.endsWith(".json"))
    .map((f) => readJson(path.join(workflowsDir(), f), null))
    .filter(Boolean);
}

function readEvents() {
  return readJson(eventsFile(), { events: [] });
}

function writeEvents(store) {
  writeJson(eventsFile(), store);
}

function appendEvent(event) {
  const store = readEvents();
  store.events = [event, ...(store.events || [])].slice(0, 500);
  writeEvents(store);
  return event;
}

function readNotificationQueue() {
  return readJson(notificationsQueueFile(), { queue: [] });
}

function queueNotification(entry) {
  const store = readNotificationQueue();
  store.queue = [{ ...entry, id: newId("ntf"), queued_at: nowIso() }, ...(store.queue || [])].slice(0, 300);
  writeJson(notificationsQueueFile(), store);
  return store.queue[0];
}

async function resolveInstitution(deps, req) {
  if (deps.resolvePlatformServiceInstitutionScope) {
    return deps.resolvePlatformServiceInstitutionScope(req.user, req.query?.institution_id || req.body?.institution_id);
  }
  return req.user?.institution_id || Number(req.query?.institution_id || req.body?.institution_id) || null;
}

async function appendAudit(deps, req, action, entity, entityId, details = {}) {
  if (deps.auditLog) {
    await deps.auditLog(req.user, action, entity, entityId, {
      ...details,
      module: details.module || "enterprise-platform",
      ip_address: req.ip || req.headers["x-forwarded-for"] || null,
      path: req.originalUrl || req.url || null
    }).catch(() => {});
  }
}

function mountEnterprisePlatform(app, deps = {}) {
  const { auth, asyncHandler } = deps;
  if (!app || !auth) return;

  const guard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.VIEW)
  ].filter(Boolean);

  const writeGuard = [
    auth,
    deps.enforceModuleAccess?.(deps.MODULE_KEYS?.DASHBOARD),
    deps.enforcePermission?.(deps.PERMISSIONS?.CREATE)
  ].filter(Boolean);

  app.get(
    "/api/enterprise/health",
    ...guard,
    asyncHandler(async (_req, res) => {
      const workflows = listWorkflows();
      const events = readEvents();
      const queue = readNotificationQueue();
      res.json({
        rev: REV,
        status: "ok",
        queue_depth: (queue.queue || []).filter((q) => q.status !== "delivered").length,
        workflow_count: workflows.length,
        event_count: (events.events || []).length,
        catalog_size: EVENT_CATALOG.length
      });
    })
  );

  app.get(
    "/api/enterprise/status",
    ...guard,
    asyncHandler(async (_req, res) => {
      const workflows = listWorkflows();
      const events = readEvents();
      const queue = readNotificationQueue();
      res.json({
        rev: REV,
        engines_rev: ENGINES_REV,
        platform: "operational",
        workflow_registry: workflows.length,
        event_bus: { published: (events.events || []).length, catalog: EVENT_CATALOG.length },
        notifications: { queued: (queue.queue || []).filter((q) => q.status !== "delivered").length },
        national_engines: listEngines().length
      });
    })
  );

  app.get(
    "/api/enterprise/engines",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, engines_rev: ENGINES_REV, engines: listEngines() });
    })
  );

  app.get(
    "/api/enterprise/workflows",
    ...guard,
    asyncHandler(async (_req, res) => {
      res.json({ rev: REV, workflows: listWorkflows(), total: listWorkflows().length });
    })
  );

  app.post(
    "/api/enterprise/workflows",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const name = cleanValue(req.body?.name || req.body?.title);
      if (!name) return res.status(400).json({ error: "Workflow name is required." });
      const id = cleanValue(req.body?.id) || newId("wf");
      const workflow = {
        id,
        name,
        description: cleanValue(req.body?.description || ""),
        module: cleanValue(req.body?.module || "enterprise"),
        states: Array.isArray(req.body?.states) && req.body.states.length >= 3
          ? req.body.states.map(cleanValue)
          : ["Draft", "Active", "Completed"],
        current_state: cleanValue(req.body?.current_state) || "Draft",
        institution_id: await resolveInstitution(deps, req),
        created_at: nowIso(),
        updated_at: nowIso(),
        created_by: req.user?.id || null
      };
      writeJson(workflowFile(id), workflow);
      await appendAudit(deps, req, "CREATE", "enterprise_workflow", id, {
        mutation: "register_workflow",
        new_value: workflow
      });
      res.status(201).json({ ok: true, workflow, rev: REV });
    })
  );

  app.get(
    "/api/enterprise/events/catalog",
    ...guard,
    asyncHandler(async (_req, res) => {
      const events = readEvents();
      res.json({
        rev: REV,
        catalog: EVENT_CATALOG,
        recent: (events.events || []).slice(0, 20),
        total_published: (events.events || []).length
      });
    })
  );

  app.post(
    "/api/enterprise/events/publish",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const type = cleanValue(req.body?.type || req.body?.event?.type);
      if (!type) return res.status(400).json({ error: "Event type is required." });
      const institutionId = await resolveInstitution(deps, req);
      const payload = req.body?.payload && typeof req.body.payload === "object" ? req.body.payload : {};
      const event = {
        id: newId("evt"),
        type,
        bus: cleanValue(req.body?.bus || "enterpriseEventBus"),
        payload,
        institution_id: institutionId,
        actor_user_id: req.user?.id || null,
        at: nowIso()
      };
      appendEvent(event);

      const subscribers = readJson(subscribersFile(), { types: ["dashboard.refresh"] });
      const notifyTypes = new Set(subscribers.types || ["dashboard.refresh"]);
      const triggered = notifyTypes.has(type) ? [type] : [];

      if (type === "dashboard.refresh") {
        triggered.push("dashboard.refresh");
      }

      await appendAudit(deps, req, "CREATE", "enterprise_event_bus", event.id, {
        mutation: "publish",
        module: "enterprise-platform",
        new_value: event,
        subscribers_triggered: triggered
      });

      res.json({ ok: true, event, subscribers_triggered: triggered, rev: REV });
    })
  );

  app.post(
    "/api/enterprise/notifications/trigger",
    ...writeGuard,
    asyncHandler(async (req, res) => {
      const title = cleanValue(req.body?.title || req.body?.subject);
      const message = cleanValue(req.body?.message || req.body?.body);
      if (!title || !message) return res.status(400).json({ error: "title and message are required." });
      const institutionId = await resolveInstitution(deps, req);
      const audience = cleanValue(req.body?.audience || "INSTITUTION");
      const channels = Array.isArray(req.body?.channels) ? req.body.channels.map(cleanValue) : ["in_app"];

      let delivered = false;
      let delivery = "queued";

      if (deps.query && institutionId) {
        try {
          await deps.query(
            `INSERT INTO communication_announcements
              (institution_id, title, message, audience, priority, is_active, created_by_user_id, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, NOW())`,
            [
              institutionId,
              title.slice(0, 200),
              message.slice(0, 4000),
              audience.slice(0, 60),
              cleanValue(req.body?.priority || "normal").slice(0, 20),
              req.user?.id || null
            ]
          );
          delivered = true;
          delivery = "communication_announcements";
        } catch (_) {
          /* fall through to file queue */
        }
      }

      const queued = queueNotification({
        title,
        message,
        audience,
        channels,
        institution_id: institutionId,
        status: delivered ? "delivered" : "queued",
        created_by: req.user?.id || null
      });

      appendEvent({
        id: newId("evt"),
        type: "notification.queued",
        bus: "enterpriseEventBus",
        payload: { notification_id: queued.id, title, delivery },
        institution_id: institutionId,
        at: nowIso()
      });

      await appendAudit(deps, req, "CREATE", "enterprise_notification", queued.id, {
        mutation: "trigger",
        delivery,
        title
      });

      res.json({ ok: true, notification: queued, delivery, rev: REV });
    })
  );
}

module.exports = { mountEnterprisePlatform, REV, EVENT_CATALOG };
