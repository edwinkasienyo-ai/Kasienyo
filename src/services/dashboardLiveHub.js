"use strict";

const { EventEmitter } = require("events");
const { computeDashboardFingerprint } = require("./dashboardAnalyticsEnrichment");

const hub = new EventEmitter();
hub.setMaxListeners(200);

const subscribers = new Map();
const fingerprints = new Map();
let pollTimer = null;

function subscriberKey(userId, institutionId, scope) {
  return `${userId}:${institutionId}:${scope}`;
}

function subscribeDashboardLive({ userId, institutionId, scope, res, query }) {
  const key = subscriberKey(userId, institutionId, scope);
  const entry = {
    userId,
    institutionId,
    scope,
    res,
    query,
    lastFingerprint: null
  };
  subscribers.set(key, entry);

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  res.write(`event: connected\ndata: ${JSON.stringify({ institutionId, scope, at: Date.now() })}\n\n`);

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

  void pushIfChanged(entry);
  return key;
}

async function pushIfChanged(entry) {
  if (!entry?.query || !entry.institutionId) return;
  try {
    const fp = await computeDashboardFingerprint(entry.query, entry.institutionId);
    const prev = fingerprints.get(entry.institutionId) || entry.lastFingerprint;
    if (entry.lastFingerprint == null) {
      entry.lastFingerprint = fp;
      fingerprints.set(entry.institutionId, fp);
      return;
    }
    if (fp !== entry.lastFingerprint) {
      entry.lastFingerprint = fp;
      fingerprints.set(entry.institutionId, fp);
      entry.res.write(
        `event: dashboard_refresh\ndata: ${JSON.stringify({
          type: "dashboard_refresh",
          institutionId: entry.institutionId,
          scope: entry.scope,
          fingerprint: fp,
          at: Date.now()
        })}\n\n`
      );
    }
  } catch (_) {
    /* optional live stream */
  }
}

function notifyDashboardChange(institutionId, reason = "record_change") {
  const payload = { institutionId: Number(institutionId || 0), reason, at: Date.now() };
  hub.emit("change", payload);
  subscribers.forEach((entry) => {
    if (Number(entry.institutionId) !== payload.institutionId) return;
    try {
      entry.res.write(`event: dashboard_refresh\ndata: ${JSON.stringify({ ...payload, scope: entry.scope })}\n\n`);
    } catch (_) {
      /* closed */
    }
  });
}

function startDashboardLivePoller(query, intervalMs = Number(process.env.DASHBOARD_LIVE_POLL_MS || 60_000)) {
  if (pollTimer) return;
  const ms = Math.max(Number(intervalMs) || 60_000, 15_000);
  pollTimer = setInterval(() => {
    if (!subscribers.size) return;
    subscribers.forEach((entry) => {
      void pushIfChanged(entry);
    });
  }, ms);
  pollTimer.unref?.();
}

function attachDashboardLiveRoutes(app, deps = {}) {
  const { auth, asyncHandler, query } = deps;
  if (!app || !auth) return;

  app.get(
    "/api/dashboard/live/stream",
    auth,
    asyncHandler(async (req, res) => {
      const institutionId = Number(req.query.institution_id || req.user?.institution_id || 0);
      const scope = String(req.query.scope || "institution").toLowerCase();
      if (!institutionId) {
        return res.status(400).json({ error: "institution_id required for live dashboard stream." });
      }
      subscribeDashboardLive({
        userId: Number(req.user?.id || 0),
        institutionId,
        scope,
        res,
        query
      });
    })
  );

  startDashboardLivePoller(query);
}

module.exports = {
  hub,
  attachDashboardLiveRoutes,
  notifyDashboardChange,
  subscribeDashboardLive,
  startDashboardLivePoller
};
