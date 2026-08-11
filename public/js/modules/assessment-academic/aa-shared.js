/**
 * IMIS Assessment & Academic — shared utilities (timeout guards, lookup tables, scope)
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  function meritSessionCacheKey(scope, variant) {
    const s = scope || {};
    return [
      String(variant || "provisional"),
      s.institution_id || "",
      s.batch_id || "",
      s.grade || "All",
      s.stream || "All"
    ].join("|");
  }

  function getMeritSessionCache(scope, variant) {
    const key = meritSessionCacheKey(scope, variant);
    const hit = meritSessionCache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > MERIT_SESSION_CACHE_MS) {
      meritSessionCache.delete(key);
      return null;
    }
    return hit;
  }

  function setMeritSessionCache(scope, variant, report, html) {
    meritSessionCache.set(meritSessionCacheKey(scope, variant), {
      report,
      html: html || "",
      at: Date.now()
    });
  }

  function clearMeritSessionCache(batchId) {
    const bid = String(batchId || "");
    if (!bid) return;
    for (const key of meritSessionCache.keys()) {
      const parts = key.split("|");
      if (parts[2] === bid) meritSessionCache.delete(key);
    }
  }

  const AA_MODULE_REV = "620-resources-ssd-fix";
  global.IMIS_AA_MODULE_REV = global.IMIS_AA_MODULE_REV || AA_MODULE_REV;

  function moduleRev() {
    return global.IMIS_AA_MODULE_REV || AA_MODULE_REV;
  }

  function aaScript(path) {
    const base = String(path || "").split("?")[0];
    return `${base}?v=${moduleRev()}`;
  }

  function revUrl(path) {
    return aaScript(path);
  }
  const DEFAULT_TIMEOUT_MS = 90000;
  const SCOPED_LOAD_TIMEOUT_MS = 120000;
  const MERIT_LOAD_TIMEOUT_MS = 300000;
  const MERIT_SESSION_CACHE_MS = 60 * 60 * 1000;
  const meritSessionCache = new Map();
  const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
  let stylesInjected = false;
  let enterpriseShellInjected = false;

  function readCsrfCookie() {
    const m = String(document.cookie || "").split("; ").find((c) => c.startsWith("imis_csrf="));
    return m ? decodeURIComponent(m.split("=")[1] || "") : "";
  }

  async function ensureCsrfToken() {
    if (typeof global.ensureCsrfToken === "function") {
      const fromDash = await global.ensureCsrfToken();
      if (fromDash) return fromDash;
    }
    let value = readCsrfCookie();
    if (value && value.length >= 16) return value;
    try {
      const res = await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        value = json.csrf_token || readCsrfCookie();
      }
    } catch (_) {
      /* offline */
    }
    return value || "";
  }

  function authHeaders(extra = {}) {
    return {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${global.localStorage?.getItem("token") || ""}`,
      ...extra
    };
  }

  /**
   * Authenticated fetch with CSRF on mutating methods (parity with dashboard request()).
   */
  async function fetchAuth(url, options = {}, csrfRetry = false) {
    const method = String(options.method || "GET").toUpperCase();
    const timeoutMs = Number(options.timeoutMs ?? (SAFE_METHODS.has(method) ? 60000 : 120000));

    if (typeof global.request === "function") {
      const data = await global.request(url, { ...options, timeoutMs });
      if (data == null) throw new Error("Request timed out — retry Apply.");
      return data;
    }

    const headers = authHeaders(options.headers || {});
    if (!SAFE_METHODS.has(method)) {
      const csrf = await ensureCsrfToken();
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers,
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 419 && !csrfRetry) {
        await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });
        return fetchAuth(url, options, true);
      }
      if (!res.ok) throw new Error(data.error || res.statusText || "Request failed");
      return data;
    } catch (err) {
      if (err?.name === "AbortError") throw new Error(`Request timed out after ${timeoutMs}ms`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchJson(url, timeoutMs = 60000) {
    return fetchAuth(url, { method: "GET", timeoutMs });
  }

  function normalizePortalRole() {
    return String(
      global.portalContext?.role ||
        global.sessionStorage?.getItem("imis_role") ||
        global.localStorage?.getItem("imis_role") ||
        ""
    )
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "_");
  }

  /** System Developer (not SSD) — view-only: no download / print-to-file. */
  function isSystemDeveloperViewOnly() {
    return normalizePortalRole() === "SYSTEM_DEVELOPER";
  }

  function guardViewOnlyAction(actionLabel) {
    if (!isSystemDeveloperViewOnly()) return false;
    alert(`System Developer accounts can view reports only. ${actionLabel} is not permitted.`);
    return true;
  }

  /** Authenticated binary download (PDF) — avoids auth token error from window.open. */
  async function downloadBlob(url, filename, options = {}) {
    if (guardViewOnlyAction("Download")) return;
    const token = global.localStorage?.getItem("token") || "";
    const headers = { Accept: "application/pdf,application/octet-stream,*/*" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, {
      credentials: "same-origin",
      method: "GET",
      headers,
      ...options
    });
    const textOnFail = await res.text().catch(() => "");
    if (!res.ok) {
      try {
        const json = JSON.parse(textOnFail);
        throw new Error(json.error || json.message || res.statusText || "Download failed");
      } catch (err) {
        if (err?.message && err.message !== "Download failed") throw err;
        throw new Error(textOnFail.slice(0, 200) || res.statusText || "Download failed");
      }
    }
    const blob = await res.blob();
    const name = filename || "download.pdf";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }

  function injectStyles() {
    if (!stylesInjected) {
      stylesInjected = true;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = aaScript("/css/imis-assessment-academic.css");
      document.head.appendChild(link);
    }
    if (!enterpriseShellInjected && !document.querySelector('link[href*="enterprise-shell.css"]')) {
      enterpriseShellInjected = true;
      const shell = document.createElement("link");
      shell.rel = "stylesheet";
      shell.href = aaScript("/enterprise-shell.css");
      document.head.appendChild(shell);
    }
  }

  function rejectAfter(ms, message) {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error(message || `Timed out after ${ms}ms`)), ms);
    });
  }

  function withTimeout(promise, ms = DEFAULT_TIMEOUT_MS, label = "Operation") {
    return Promise.race([promise, rejectAfter(ms, `${label} took too long to load (${ms}ms)`)]);
  }

  function showLoadingSpinner(container) {
    if (!container) return;
    container.innerHTML = '<div class="aa-loading">Loading…</div>';
  }

  function showTabError(container, tabId, message) {
    if (!container) return;
    container.innerHTML = `<div class="aa-error"><strong>${escapeHtml(tabId)}</strong>: ${escapeHtml(message || "Unknown error")}</div>`;
  }

  function escapeHtml(s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getSessionTab() {
    try {
      return sessionStorage.getItem(SESSION_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function setSessionTab(tabId) {
    try {
      sessionStorage.setItem(SESSION_KEY, tabId);
    } catch (_) {
      /* ignore */
    }
  }

  /**
   * Build learning-area lookup ONCE per batch — never per learner.
   * @param {string[]} markKeysPresent
   * @param {Record<string,string>} aliasMap alias -> canonical key present in marks
   */
  function buildLearningAreaLookup(markKeysPresent, aliasMap = {}) {
    const lookup = new Map();
    for (const key of markKeysPresent || []) {
      lookup.set(String(key).trim().toLowerCase(), key);
    }
    for (const [alias, canonical] of Object.entries(aliasMap || {})) {
      const canonKey = String(canonical).trim().toLowerCase();
      if (lookup.has(canonKey)) {
        lookup.set(String(alias).trim().toLowerCase(), lookup.get(canonKey));
      }
    }
    return lookup;
  }

  /** Resolve mark value for a learning area using pre-built lookup. */
  function resolveMarkViaLookup(marksObj, laName, lookup) {
    if (!marksObj || !lookup) return undefined;
    const key = lookup.get(String(laName || "").trim().toLowerCase());
    return key != null ? marksObj[key] : undefined;
  }

  function isModuleEnabled() {
    try {
      if (/[?&]aa=0(?:&|$)/i.test(global.location?.search || "")) return false;
      if (global.localStorage?.getItem("imis_aa_module") === "0") return false;
    } catch (_) {
      /* continue */
    }
    return true;
  }

  async function loadScript(src) {
    const loader = global.IMIS_MODULE_LOADER;
    if (loader?.loadScriptOnce) return loader.loadScriptOnce(src);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src.startsWith("/") ? src : `/${src.replace(/^\//, "")}`;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  /** Primary tab -> lazy script + global mount key */
  const PRIMARY_TAB_REGISTRY = {
    "upcoming-assessments": {
      script: revUrl("/js/modules/assessment-academic/upcoming-assessments.js"),
      globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS"
    },
    "marks-entry": {
      script: revUrl("/js/modules/assessment-academic/marks-entry/index.js"),
      globalKey: "IMIS_AA_MARKS_ENTRY"
    },
    "result-processing": {
      script: revUrl("/js/modules/assessment-academic/result-processing/index.js"),
      globalKey: "IMIS_AA_RESULT_PROCESSING"
    },
    "academic-analytics": {
      script: revUrl("/js/modules/assessment-academic/academic-analytics/index.js"),
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS"
    },
    "reports-centre": {
      script: revUrl("/js/modules/assessment-academic/reports-centre/index.js"),
      globalKey: "IMIS_AA_REPORTS_CENTRE"
    },
    "academic-promotion": {
      script: revUrl("/js/modules/assessment-academic/academic-promotion/index.js"),
      globalKey: "IMIS_AA_ACADEMIC_PROMOTION"
    },
    "assignments-learning": {
      script: revUrl("/js/modules/assessment-academic/assignments-learning/index.js"),
      globalKey: "IMIS_AA_ASSIGNMENTS_LEARNING"
    },
    "misconduct-discipline": {
      script: revUrl("/js/modules/assessment-academic/misconduct-discipline/index.js"),
      globalKey: "IMIS_AA_MISCONDUCT_DISCIPLINE"
    }
  };

  async function loadAndMountPrimaryTab(tabId, container, options = {}) {
    const reg = PRIMARY_TAB_REGISTRY[tabId];
    if (!reg) throw new Error(`Unknown tab "${tabId}"`);
    await loadScript(reg.script);
    const mod = global[reg.globalKey];
    if (!mod?.mount) throw new Error(`Module ${reg.globalKey} did not register mount()`);
    const host = document.createElement("div");
    host.className = "aa-subtab-root";
    container.innerHTML = "";
    container.appendChild(host);
    await mod.mount(host, options);
  }

  global.IMIS_AA_SHARED = {
    injectStyles,
    moduleRev,
    revUrl,
    MODULE_REV: moduleRev(),
    rejectAfter,
    withTimeout,
    showLoadingSpinner,
    showTabError,
    escapeHtml,
    getSessionTab,
    setSessionTab,
    buildLearningAreaLookup,
    resolveMarkViaLookup,
    isModuleEnabled,
    loadScript,
    loadAndMountPrimaryTab,
    PRIMARY_TAB_REGISTRY,
    DEFAULT_TIMEOUT_MS,
    SCOPED_LOAD_TIMEOUT_MS,
    MERIT_LOAD_TIMEOUT_MS,
    meritSessionCacheKey,
    getMeritSessionCache,
    setMeritSessionCache,
    clearMeritSessionCache,
    authHeaders,
    ensureCsrfToken,
    fetchAuth,
    fetchJson,
    downloadBlob,
    isSystemDeveloperViewOnly,
    guardViewOnlyAction,
    normalizePortalRole,
    renderActionBar: global.IMIS_AA_REPORT_ACTIONS?.renderActionBar
  };
  if (global.IMIS_AA_REPORT_ACTIONS?.renderActionBar) {
    global.IMIS_AA_SHARED.renderActionBar = global.IMIS_AA_REPORT_ACTIONS.renderActionBar;
  }
})(typeof window !== "undefined" ? window : globalThis);
