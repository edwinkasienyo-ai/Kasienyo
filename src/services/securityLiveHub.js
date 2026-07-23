"use strict";

const { EventEmitter } = require("events");
const orchestrator = require("./securityOrchestratorService");
const securityModule = require("./securityModuleService");

const hub = new EventEmitter();
hub.setMaxListeners(200);
const subscribers = new Map();

function subscribeSecurityStream({ userId, res }) {
  const key = String(userId || 0);
  subscribers.set(key, res);
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`event: heartbeat\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);
    } catch (_) {
      clearInterval(heartbeat);
      subscribers.delete(key);
    }
  }, 25000);

  res.on("close", () => {
    clearInterval(heartbeat);
    subscribers.delete(key);
  });

  void pushDashboardSnapshot(res);
  return key;
}

async function pushDashboardSnapshot(res) {
  try {
    const summary = await securityModule.getDashboardSummary();
    res.write(`event: dashboard\ndata: ${JSON.stringify(summary)}\n\n`);
  } catch (_) {
    /* optional */
  }
}

function broadcast(event, data) {
  const payload = JSON.stringify({ event, data, at: Date.now() });
  subscribers.forEach((res) => {
    try {
      res.write(`event: ${event}\ndata: ${payload}\n\n`);
    } catch (_) {
      /* closed */
    }
  });
}

orchestrator.bus.on("event", ({ event, response }) => {
  broadcast("security_event", { event, response });
});

orchestrator.bus.on("threat", (threat) => {
  broadcast("threat", threat);
});

let pollTimer = null;

function startSecurityPoller(intervalMs = Number(process.env.SECURITY_SSE_POLL_MS || 60_000)) {
  if (pollTimer) return;
  const ms = Math.max(Number(intervalMs) || 60_000, 15_000);
  pollTimer = setInterval(async () => {
    if (!subscribers.size) return;
    const summary = await securityModule.getDashboardSummary().catch(() => null);
    if (summary) broadcast("dashboard", summary);
  }, ms);
  pollTimer.unref?.();
}

function attachSecurityStreamRoutes(app, deps = {}) {
  const { auth, asyncHandler } = deps;
  if (!app || !auth) return;

  app.get(
    "/api/security/v527/stream",
    auth,
    asyncHandler(async (req, res) => {
      subscribeSecurityStream({ userId: req.user?.id, res });
    })
  );

  startSecurityPoller();
}

module.exports = {
  hub,
  broadcast,
  subscribeSecurityStream,
  attachSecurityStreamRoutes,
  startSecurityPoller
};
