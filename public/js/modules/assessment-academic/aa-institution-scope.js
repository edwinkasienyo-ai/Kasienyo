/**
 * IMIS Assessment & Academic — institution scope (SSD / MOD / TSC parity with legacy exam)
 */
(function (global) {
  "use strict";

  function normalizeRole() {
    const raw =
      global.portalContext?.role ||
      global.sessionStorage?.getItem("imis_role") ||
      global.localStorage?.getItem("imis_role") ||
      "";
    return String(raw).toUpperCase().replace(/\s+/g, "_");
  }

  function isPrivilegedScopeRole() {
    return ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "MOD", "TSC"].includes(normalizeRole());
  }

  function getSsdInstitutionId() {
    const fromData = global.IMIS_DASHBOARD_DATA?.getSsdInstitutionId?.();
    if (fromData) return Number(fromData);
    try {
      const fromSs = Number(global.sessionStorage?.getItem("imis_ssd_institution_id") || 0);
      if (fromSs > 0) return fromSs;
    } catch (_) {
      /* ignore */
    }
    return 0;
  }

  function resolveInstId(options = {}) {
    if (options.institution_id) return Number(options.institution_id) || 0;
    const ssd = getSsdInstitutionId();
    const summary = Number(global.dashboardSummaryInstitutionId || 0);
    const override = Number(global.dashboardInstitutionOverride || 0);
    const portal = Number(global.portalContext?.institution_id || 0);
    if (isPrivilegedScopeRole()) return ssd || summary || override || portal || 0;
    return portal || summary || override || 0;
  }

  function getInstitutionName() {
    return (
      global.IMIS_DASHBOARD_DATA?.getSsdInstitutionName?.() ||
      global.sessionStorage?.getItem("imis_ssd_institution_name") ||
      global.portalContext?.institution_name ||
      ""
    );
  }

  /** @param {number|string} instId @param {boolean} leadingAmp default true → &institution_id= */
  function instQ(instId, leadingAmp = true) {
    const id = Number(instId || resolveInstId()) || 0;
    if (!id) return "";
    const q = `institution_id=${encodeURIComponent(id)}`;
    return leadingAmp ? `&${q}` : q;
  }

  /** Build ?key=val query string (always starts with ? or empty). */
  function buildQuery(instId, params = {}) {
    const q = new URLSearchParams();
    const id = Number(instId || resolveInstId()) || 0;
    if (id) q.set("institution_id", String(id));
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v != null && v !== "") q.set(k, String(v));
    });
    const s = q.toString();
    return s ? `?${s}` : "";
  }

  function renderScopeRequiredBanner(container) {
    if (!container || resolveInstId()) return null;
    if (!isPrivilegedScopeRole()) return null;
    const el = document.createElement("div");
    el.className = "aa-panel aa-ssd-scope-banner";
    el.style.marginBottom = "12px";
    el.innerHTML = `
      <p><strong>Institution required.</strong> Select an institution on the <strong>Enterprise</strong> dashboard (scope bar at top), then return to Assessment &amp; Academic.</p>
      <button type="button" class="ax-btn ax-btn--process" data-aa-open-enterprise>Open Enterprise dashboard</button>`;
    el.querySelector("[data-aa-open-enterprise]")?.addEventListener("click", () => {
      if (typeof global.openModule === "function") void global.openModule("dashboard-enterprise");
    });
    container.prepend(el);
    return el;
  }

  function renderInstitutionChip(container) {
    if (!container || !isPrivilegedScopeRole()) return;
    const id = resolveInstId();
    const name = getInstitutionName();
    let chip = container.querySelector("[data-aa-inst-chip]");
    if (!chip) {
      chip = document.createElement("div");
      chip.dataset.aaInstChip = "1";
      chip.className = "small-note aa-inst-chip";
      chip.style.marginBottom = "8px";
      container.prepend(chip);
    }
    chip.innerHTML = id
      ? `<i class="fa fa-building"></i> Institution: <strong>${name || `#${id}`}</strong> (id ${id}) · <button type="button" class="ax-btn" data-aa-change-inst style="padding:2px 8px;font-size:12px">Change</button>`
      : `<i class="fa fa-exclamation-triangle"></i> No institution selected — open Enterprise dashboard to pick one.`;
    chip.querySelector("[data-aa-change-inst]")?.addEventListener("click", () => {
      if (typeof global.openModule === "function") void global.openModule("dashboard-enterprise");
    });
  }

  const _instChangeHandlers = new Set();
  let _instChangeTimer = null;

  function ensureInstitutionChangeBridge() {
    if (ensureInstitutionChangeBridge._wired) return;
    ensureInstitutionChangeBridge._wired = true;
    global.addEventListener("imis-ssd-institution-changed", () => {
      clearTimeout(_instChangeTimer);
      _instChangeTimer = setTimeout(() => {
        for (const fn of _instChangeHandlers) {
          try {
            fn();
          } catch (err) {
            console.warn("[assessment-academic] institution-change handler failed", err);
          }
        }
      }, 450);
    });
  }

  /** Debounced callback when SSD/MOD picks a different institution. */
  function onInstitutionChanged(fn) {
    if (typeof fn !== "function") return () => {};
    ensureInstitutionChangeBridge();
    _instChangeHandlers.add(fn);
    return () => _instChangeHandlers.delete(fn);
  }

  global.IMIS_AA_INST_SCOPE = {
    resolveInstId,
    getSsdInstitutionId,
    getInstitutionName,
    instQ,
    buildQuery,
    isPrivilegedScopeRole,
    renderScopeRequiredBanner,
    renderInstitutionChip,
    onInstitutionChanged
  };
})(typeof window !== "undefined" ? window : globalThis);
