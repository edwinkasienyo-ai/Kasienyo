/**
 * IMIS Enterprise Platform — client orchestrator, event bus, dashboard refresh (rev253).
 */
(function (global) {
  const REV = "rev253";
  const MAX_LOCAL = 200;
  const SYNC_MS = 0;

  function instId() {
    return Number(
      global.dashboardSummaryInstitutionId ||
        global.portalContext?.institution_id ||
        global.IMIS_EXAM_ACADEMIC_CONTEXT?.institution_id ||
        0
    ) || 0;
  }

  function instQuery() {
    const id = instId();
    return id ? `?institution_id=${id}` : "";
  }

  function token() {
    return String(localStorage.getItem("token") || "").trim();
  }

  async function apiFetch(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token() ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  function createBus(name) {
    const listeners = new Map();
    const history = [];

    return {
      name,
      subscribe(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
        return () => listeners.get(type)?.delete(fn);
      },
      async publish(type, payload = {}) {
        const event = {
          type,
          bus: name,
          payload,
          institution_id: instId(),
          at: new Date().toISOString()
        };
        history.unshift(event);
        if (history.length > MAX_LOCAL) history.length = MAX_LOCAL;
        (listeners.get(type) || []).forEach((fn) => {
          try { fn(event); } catch (e) { console.warn(`[${name}] listener error`, e); }
        });
        (listeners.get("*") || []).forEach((fn) => {
          try { fn(event); } catch (e) { console.warn(`[${name}] wildcard error`, e); }
        });
        try {
          await apiFetch(`/api/enterprise/events/publish${instQuery()}`, {
            method: "POST",
            body: JSON.stringify({ type, payload, bus: name })
          });
        } catch (_) { /* offline */ }
        return event;
      },
      getHistory(limit = 50) {
        return history.slice(0, limit);
      }
    };
  }

  if (!global.enterpriseEventBus) global.enterpriseEventBus = createBus("enterpriseEventBus");

  let syncTimer = null;
  let wired = false;

  function isIntelDashboardActive() {
    const panel = document.getElementById("dashboardAnalyticsPanel");
    return Boolean(
      panel &&
      !panel.hidden &&
      panel.classList.contains("dashboard-analytics-panel--intel") &&
      panel.querySelector(".dash-intel-command-center")
    );
  }

  function handleDashboardRefresh(event = {}) {
    if (typeof global.isDashboardReloadBlocked === "function" && global.isDashboardReloadBlocked()) return;
    if (isIntelDashboardActive()) return;
    const scope = event.payload?.scope || global.resolveActiveDashboardScope?.() || "institution";
    if (typeof global.loadDashboard === "function") {
      void global.loadDashboard({ scope, silent: true, skipAutoRefresh: true });
    } else if (typeof global.renderDashboardAnalytics === "function") {
      const panel = document.getElementById("dashboardAnalyticsPanel");
      if (panel && !panel.hidden && global.dashboardSummaryCache) {
        void global.renderDashboardAnalytics(
          global.dashboardSummaryCache.stats || {},
          global.dashboardSummaryCache,
          scope
        );
      }
    }
    global.dispatchEvent?.(new CustomEvent("imis-enterprise-dashboard-refresh", { detail: event }));
  }

  async function syncFromServer() {
    if (isIntelDashboardActive()) return null;
    try {
      const data = await apiFetch(`/api/enterprise/events/catalog${instQuery()}`);
      return data;
    } catch (_) {
      return null;
    }
  }

  function renderWorkflowStatusPanel(container, workflows = []) {
    if (!container) return;
    const esc = typeof escapeHtml === "function" ? escapeHtml : (t) => String(t ?? "");
    const rows = (workflows || []).slice(0, 12).map((wf) =>
      `<tr><td>${esc(wf.name || wf.id)}</td><td><span class="dash-intel-chip">${esc(wf.current_state || "—")}</span></td><td>${esc(wf.module || "enterprise")}</td></tr>`
    ).join("");
    container.innerHTML = `
      <section class="dash-intel-side-card dash-intel-side-card--workflow">
        <h4><i class="fa-solid fa-diagram-project" aria-hidden="true"></i> Enterprise Workflows</h4>
        <table class="dash-intel-workflow-table">
          <thead><tr><th>Workflow</th><th>State</th><th>Module</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="3">No workflows registered.</td></tr>'}</tbody>
        </table>
      </section>`;
  }

  async function hydrateWorkflowPanel(host) {
    if (!host) return;
    try {
      const data = await apiFetch(`/api/enterprise/workflows${instQuery()}`);
      renderWorkflowStatusPanel(host, data.workflows || []);
    } catch (_) {
      renderWorkflowStatusPanel(host, []);
    }
  }

  function wire() {
    if (wired) return;
    wired = true;
    global.enterpriseEventBus.subscribe("dashboard.refresh", handleDashboardRefresh);
    global.enterpriseEventBus.subscribe("*", (ev) => {
      if (ev.type === "dashboard.refresh") handleDashboardRefresh(ev);
    });
    if (global.examEventBus) {
      global.examEventBus.subscribe("*", (ev) => {
        if (/published|released|transition/i.test(ev.type || "")) {
          void global.enterpriseEventBus.publish("exam.config.published", { source: ev.type, payload: ev.payload });
        }
      });
    }
    if (global.academicEventBus) {
      global.academicEventBus.subscribe("*", (ev) => {
        if (/calendar|curriculum|enrolled|promoted/i.test(ev.type || "")) {
          void global.enterpriseEventBus.publish("academic.calendar.published", { source: ev.type, payload: ev.payload });
        }
      });
    }
    if (syncTimer) clearInterval(syncTimer);
    syncTimer = null;
    if (SYNC_MS > 0) {
      void syncFromServer();
      syncTimer = setInterval(() => {
        if (document.hidden || isIntelDashboardActive()) return;
        void syncFromServer();
      }, SYNC_MS);
    }
  }

  global.IMIS_ENTERPRISE_PLATFORM = {
    REV,
    version: REV,
    enterpriseEventBus: global.enterpriseEventBus,
    wire,
    syncFromServer,
    publish: (type, payload) => global.enterpriseEventBus.publish(type, payload),
    refreshDashboard: (scope) => global.enterpriseEventBus.publish("dashboard.refresh", { scope }),
    renderWorkflowStatusPanel,
    hydrateWorkflowPanel,
    apiFetch
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire);
  } else {
    wire();
  }
})(typeof window !== "undefined" ? window : globalThis);
