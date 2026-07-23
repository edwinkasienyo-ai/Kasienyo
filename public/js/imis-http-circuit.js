/**
 * Shared HTTP endpoint circuit breaker — one place for dashboard.js + IMIS_DATA.
 * After repeated failures, pauses fetches and logs once (no console spam).
 */
(function (global) {
  const failures = new Map();
  const circuitUntil = new Map();
  const circuitWarned = new Set();

  const MAX_FAILURES = 3;
  const BASE_COOLDOWN_MS = 60000;
  const MAX_COOLDOWN_MS = 900000;
  const DASHBOARD_PREFIX = "/api/dashboard";

  function isTransientFailure(message) {
    const msg = String(message || "").toLowerCase();
    return (
      msg.includes("aborterror") ||
      msg.includes("abort") ||
      msg.includes("timeout") ||
      msg.includes("network") ||
      msg.includes("failed to fetch") ||
      msg.includes("load failed") ||
      msg.includes("the user aborted")
    );
  }

  function endpointPath(path) {
    const raw = String(path || "").trim();
    if (!raw) return "";
    try {
      if (/^https?:/i.test(raw)) return new URL(raw).pathname;
      const q = raw.split("?")[0];
      return q.startsWith("/") ? q : `/${q}`;
    } catch (_) {
      return raw.split("?")[0];
    }
  }

  function circuitOpen(path) {
    const key = endpointPath(path);
    if (!key) return false;
    const until = circuitUntil.get(key);
    if (!until) return false;
    if (Date.now() >= until) {
      circuitUntil.delete(key);
      failures.delete(key);
      circuitWarned.delete(key);
      return false;
    }
    return true;
  }

  function recordFailure(path, message) {
    if (isTransientFailure(message)) {
      return { open: false, count: 0, skipped: true };
    }
    const key = endpointPath(path);
    if (!key) return { open: false, count: 0 };
    const n = (failures.get(key) || 0) + 1;
    failures.set(key, n);
    if (n < MAX_FAILURES) {
      if (n <= 2) {
        console.warn(`[IMIS_HTTP] ${key} failed (${n}/${MAX_FAILURES}):`, message || "error");
      }
      return { open: false, count: n };
    }
    const cooldown = Math.min(
      MAX_COOLDOWN_MS,
      BASE_COOLDOWN_MS * Math.pow(2, Math.min(6, n - MAX_FAILURES))
    );
    circuitUntil.set(key, Date.now() + cooldown);
    if (!circuitWarned.has(key)) {
      circuitWarned.add(key);
      console.warn(`[IMIS_HTTP] ${key} paused for ${Math.round(cooldown / 1000)}s (${n} failures)`);
    }
    return { open: true, count: n, cooldownMs: cooldown };
  }

  function recordSuccess(path) {
    const key = endpointPath(path);
    if (!key) return;
    failures.delete(key);
    circuitUntil.delete(key);
    circuitWarned.delete(key);
  }

  function reset(path) {
    if (path) {
      const key = endpointPath(path);
      failures.delete(key);
      circuitUntil.delete(key);
      circuitWarned.delete(key);
      return;
    }
    failures.clear();
    circuitUntil.clear();
    circuitWarned.clear();
  }

  function resetDashboard() {
    for (const key of new Set([...failures.keys(), ...circuitUntil.keys()])) {
      if (key.startsWith(DASHBOARD_PREFIX)) {
        failures.delete(key);
        circuitUntil.delete(key);
        circuitWarned.delete(key);
      }
    }
  }

  global.IMIS_HTTP = {
    endpointPath,
    circuitOpen,
    recordFailure,
    recordSuccess,
    reset,
    resetDashboard,
    isTransientFailure,
    DASHBOARD_PREFIX
  };
})(typeof window !== "undefined" ? window : globalThis);
