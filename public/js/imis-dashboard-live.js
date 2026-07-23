/**
 * IMIS Dashboard live stream (SSE) — pushes refresh when institution data changes.
 */
(function (global) {
  let source = null;
  let activeKey = "";

  function stop() {
    if (source) {
      source.close();
      source = null;
    }
    activeKey = "";
  }

  function start(scope = "institution", institutionId = 0) {
    if (!institutionId || typeof EventSource === "undefined") return;
    const key = `${scope}:${institutionId}`;
    if (activeKey === key && source) return;
    stop();
    activeKey = key;
    const token = typeof global.token === "function" ? global.token() : "";
    const url = `/api/dashboard/live/stream?scope=${encodeURIComponent(scope)}&institution_id=${encodeURIComponent(institutionId)}&token=${encodeURIComponent(token)}`;
    source = new EventSource(url);
    source.addEventListener("dashboard_refresh", () => {
      if (typeof global.loadDashboard === "function") {
        void global.loadDashboard({ silent: true, skipAutoRefresh: true, scope });
      }
    });
    source.addEventListener("error", () => {
      stop();
    });
  }

  global.IMIS_DASHBOARD_LIVE = {
    start,
    stop
  };
})(typeof window !== "undefined" ? window : globalThis);
