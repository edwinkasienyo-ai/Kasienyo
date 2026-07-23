/**
 * IMIS Phase 2 — Live system status strip (5s poll on enterprise dashboard).
 * Spec: IMIS-MASTER-DASHBOARD-LAYOUT-SPEC.md §10.4
 */
(function (global) {
  const POLL_MS = 120_000;
  let pollHandle = null;
  let lastPayload = null;
  let activePanel = null;

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function statusClass(ok, warn) {
    if (ok) return "imis-live-monitor__dot--ok";
    if (warn) return "imis-live-monitor__dot--warn";
    return "imis-live-monitor__dot--bad";
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error("Request failed");
    return res.json();
  }

  function isSsd() {
    if (typeof global.isSuperSystemDeveloperPortal === "function" && global.isSuperSystemDeveloperPortal()) {
      return true;
    }
    const role = String(global.portalContext?.role || "").toUpperCase();
    return role === "SUPER_SYSTEM_DEVELOPER" || role === "SYSTEM_DEVELOPER";
  }

  function renderStrip(metrics) {
    const updated = metrics.updatedAt || new Date().toLocaleTimeString();
    const items = metrics.items || [];
    return `<section class="imis-live-monitor dashboard-analytics-panel--light" aria-label="Live system status" data-imis-live-monitor>
      <header class="imis-live-monitor__head">
        <h3 class="imis-live-monitor__title">Live system status</h3>
        <span class="imis-live-monitor__updated" data-imis-monitor-updated>Updated ${esc(updated)}</span>
      </header>
      <div class="imis-live-monitor__grid">
        ${items
          .map(
            (m) => `<div class="imis-live-monitor__cell" title="${esc(m.hint || m.label)}">
              <span class="imis-live-monitor__dot ${esc(m.dotClass)}" aria-hidden="true"></span>
              <span class="imis-live-monitor__label">${esc(m.label)}</span>
              <strong class="imis-live-monitor__value">${esc(m.value)}</strong>
            </div>`
          )
          .join("")}
      </div>
    </section>`;
  }

  function buildMetrics(health, ops) {
    const checks = health?.checks || {};
    const dbOk = Boolean(checks.db?.ok);
    const apiOk = health?.status === "ok" || Boolean(checks.api?.ok);
    const uptimeSec = Number(health?.uptime_seconds || 0);
    const uptimeMin = uptimeSec ? `${Math.floor(uptimeSec / 60)}m` : "—";
    const dbLatency = checks.db?.latency_ms != null ? `${checks.db.latency_ms}ms` : "—";
    const queueBackend = checks.ai?.queue_backend || "memory";
    const redisOk = Boolean(checks.redis?.ok);
    const opsMetrics = ops?.metrics || {};
    const sessionsProxy = opsMetrics.queued_messages != null ? String(opsMetrics.queued_messages) : "—";
    const backupHint = ops?.security_posture?.jwt_secret_configured ? "Configured" : "Review";

    const items = [
      {
        label: "CPU / uptime",
        value: uptimeMin,
        hint: "Process uptime proxy",
        dotClass: statusClass(uptimeSec > 0)
      },
      {
        label: "RAM",
        value: "N/A",
        hint: "Host RAM not exposed via API",
        dotClass: statusClass(true, true)
      },
      {
        label: "Database",
        value: dbOk ? dbLatency : "Down",
        hint: checks.db?.message || "",
        dotClass: statusClass(dbOk)
      },
      {
        label: "API",
        value: apiOk ? "Up" : "Degraded",
        hint: health?.service || "IIMS API",
        dotClass: statusClass(apiOk)
      },
      {
        label: "Sessions",
        value: sessionsProxy,
        hint: "Queued messages proxy",
        dotClass: statusClass(true, Number(sessionsProxy) > 50)
      },
      {
        label: "Queue",
        value: queueBackend,
        hint: redisOk ? "Redis available" : "In-memory fallback",
        dotClass: statusClass(redisOk || queueBackend === "memory", !redisOk)
      },
      {
        label: "Backup",
        value: backupHint,
        hint: "Security posture snapshot",
        dotClass: statusClass(ops?.security_posture?.jwt_secret_configured !== false, !ops)
      }
    ];
    return {
      updatedAt: new Date().toLocaleTimeString(),
      items
    };
  }

  async function fetchMetrics() {
    let health = {};
    let ops = null;
    try {
      health = await apiGet("/api/health/monitor");
    } catch (_) {
      health = { status: "degraded", checks: { db: { ok: false }, api: { ok: false } } };
    }
    if (isSsd()) {
      try {
        ops = await apiGet("/api/system/ops/overview");
      } catch (_) {
        ops = null;
      }
    }
    return buildMetrics(health, ops);
  }

  function paintStrip(panel, metrics) {
    if (!panel) return;
    let host = panel.querySelector("[data-imis-live-monitor-host]");
    if (!host) {
      host = document.createElement("div");
      host.setAttribute("data-imis-live-monitor-host", "1");
      host.className = "imis-live-monitor-host";
      const layout = panel.querySelector(".dash-photo-layout");
      if (layout) layout.insertAdjacentElement("afterbegin", host);
      else panel.insertAdjacentElement("afterbegin", host);
    }
    host.innerHTML = renderStrip(metrics);
    lastPayload = metrics;
  }

  async function refresh(panel) {
    if (!panel || !panel.isConnected) return;
    const metrics = await fetchMetrics();
    paintStrip(panel, metrics);
  }

  function start(panel) {
    stop();
    if (!panel) return;
    activePanel = panel;
    refresh(panel).catch(() => {});
    const tick = () => {
      if (!activePanel?.isConnected || typeof global.isDashboardModuleActive === "function" && !global.isDashboardModuleActive()) {
        stop();
        return;
      }
      if (typeof document !== "undefined" && document.hidden) return;
      refresh(activePanel).catch(() => {});
    };
    if (global.IMIS_POLL) {
      global.IMIS_POLL.setInterval("phase2-live-monitor", tick, POLL_MS, { serverPoll: true });
      pollHandle = true;
    } else {
      pollHandle = setInterval(tick, POLL_MS);
    }
  }

  function stop() {
    if (global.IMIS_POLL) {
      global.IMIS_POLL.clear("phase2-live-monitor");
    } else if (pollHandle) {
      clearInterval(pollHandle);
    }
    pollHandle = null;
    activePanel = null;
  }

  function mountForEnterpriseDashboard(panel) {
    if (!panel) return;
    const scope = panel.querySelector(".dash-photo-layout")?.getAttribute("data-photo-scope") ||
      global.currentDashboardScope ||
      "";
    if (scope !== "enterprise") {
      stop();
      return;
    }
    start(panel);
  }

  global.IMIS_PHASE2_MONITOR = {
    start,
    stop,
    refresh,
    mountForEnterpriseDashboard,
    renderStripHtml: renderStrip
  };
})(typeof window !== "undefined" ? window : globalThis);
