/**
 * Runtime module / sub-module suspension — institution and per-user scope.
 * Admin UI lives under Access Management (not Examination & Assessment).
 */
(function (global) {
  const STORAGE_KEY = "imis_module_suspension_v1";
  const API = "/api/module-suspension";
  const ALLOW_ALWAYS = new Set([
    "emergency-marks-entry",
    "generate-zonal-script",
    "exam-learners-registration",
    "exam-nominal-roll",
    "module-suspension",
    "system-module-suspension",
    "access-module-suspension"
  ]);

  const ADMIN_ROLES = new Set([
    "SUPER_SYSTEM_DEVELOPER",
    "SYSTEM_DEVELOPER",
    "SYSTEM_ADMINISTRATOR",
    "ADMIN",
    "HEAD_OF_INSTITUTION",
    "HEAD_OF_INSTITUTION_2",
    "ICT_MANAGER"
  ]);

  const LEADERSHIP_EXEMPT_ROLES = new Set([
    "SUPER_SYSTEM_DEVELOPER",
    "SYSTEM_DEVELOPER",
    "SYSTEM_ADMINISTRATOR",
    "ADMIN",
    "HEAD_OF_INSTITUTION",
    "HEAD_OF_INSTITUTION_2",
    "ICT_MANAGER"
  ]);

  function normalizeSuspensionRole(value) {
    const base = String(value || "")
      .trim()
      .toUpperCase()
      .replace(/[\s/\-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");
    const aliases = {
      HOI: "HEAD_OF_INSTITUTION",
      HOI2: "HEAD_OF_INSTITUTION_2",
      HOI_2: "HEAD_OF_INSTITUTION_2",
      PRINCIPAL: "HEAD_OF_INSTITUTION",
      PRINCIPAL_HOI2: "HEAD_OF_INSTITUTION_2",
      PRINCIPAL_HOI_2: "HEAD_OF_INSTITUTION_2"
    };
    return aliases[base] || base;
  }

  function isLeadershipExempt() {
    return LEADERSHIP_EXEMPT_ROLES.has(normalizeSuspensionRole(global.portalContext?.role));
  }

  const state = {
    suspended: new Set(),
    hidden: new Set(),
    loaded: false,
    institutionId: null,
    userId: null
  };

  function parseList(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(String);
    try {
      const j = typeof raw === "string" ? JSON.parse(raw) : raw;
      return Array.isArray(j) ? j.map(String) : [];
    } catch (_) {
      return [];
    }
  }

  function isSuspensionAdmin() {
    return ADMIN_ROLES.has(normalizeSuspensionRole(global.portalContext?.role));
  }

  function cacheKey() {
    const inst = Number(
      global.IMIS_DASHBOARD_DATA?.getSsdInstitutionId?.()
      || sessionStorage.getItem("imis_ssd_institution_id")
      || global.portalContext?.institution_id
      || 0
    );
    const uid = Number(global.portalContext?.id || 0);
    return `${STORAGE_KEY}:${inst || "0"}:${uid || "0"}`;
  }

  function defaultEmergencySuspended() {
    const reg = global.IMIS_EXAM_ENGINE_REGISTRY;
    if (!reg?.EMERGENCY_MARKS_MODE) return [];
    const all = (reg.modules || []).map((m) => m.examTab).filter(Boolean);
    return all.filter((t) => !ALLOW_ALWAYS.has(t) && !reg.EMERGENCY_VISIBLE_TABS?.has?.(t));
  }

  function applyPayload(data = {}) {
    const suspended = parseList(data.suspended || data.effective?.suspended);
    const hidden = parseList(data.hidden || data.effective?.hidden);
    if (global.IMIS_EXAM_ENGINE_REGISTRY?.EMERGENCY_MARKS_MODE && !suspended.length && !data.loadedFromServer) {
      defaultEmergencySuspended().forEach((t) => suspended.push(t));
    }
    state.suspended = new Set(suspended.map((s) => String(s).trim().toLowerCase()));
    state.hidden = new Set(hidden.map((s) => String(s).trim().toLowerCase()));
    state.loaded = true;
    state.institutionId = Number(data.institution_id || global.portalContext?.institution_id || 0) || null;
    state.userId = Number(global.portalContext?.id || 0) || null;
    try {
      localStorage.setItem(cacheKey(), JSON.stringify({
        suspended: [...state.suspended],
        hidden: [...state.hidden],
        at: new Date().toISOString()
      }));
    } catch (_) { /* optional */ }
    if (data.loadedFromServer) {
      try {
        global.dispatchEvent(new CustomEvent("imis-module-suspension-synced", {
          detail: { suspended: [...state.suspended], hidden: [...state.hidden] }
        }));
      } catch (_) { /* optional */ }
    }
  }

  function loadFromCache() {
    try {
      const raw = localStorage.getItem(cacheKey());
      if (raw) {
        applyPayload(JSON.parse(raw));
        return;
      }
    } catch (_) { /* fall through */ }
    applyPayload({});
  }

  function instQuery(extra = {}) {
    const parts = [];
    const inst = Number(
      extra.institution_id
      || global.IMIS_DASHBOARD_DATA?.getSsdInstitutionId?.()
      || sessionStorage.getItem("imis_ssd_institution_id")
      || global.dashboardSummaryInstitutionId
      || global.portalContext?.institution_id
      || 0
    );
    if (inst) parts.push(`institution_id=${inst}`);
    if (extra.user_id) parts.push(`user_id=${encodeURIComponent(extra.user_id)}`);
    if (extra.admin) parts.push("admin=1");
    return parts.length ? `?${parts.join("&")}` : "";
  }

  async function syncFromServer(options = {}) {
    try {
      const fn = global.request || global.window?.request;
      if (typeof fn !== "function") {
        loadFromCache();
        return;
      }
      const userId = options.userId || global.portalContext?.id || null;
      const data = await fn(`${API}${instQuery({ user_id: userId })}`, { method: "GET", maxAttempts: 1 });
      if (data && typeof data === "object") {
        applyPayload({ ...data, loadedFromServer: true });
      } else {
        loadFromCache();
      }
    } catch (_) {
      loadFromCache();
    }
  }

  async function saveToServer(payload) {
    applyPayload(payload);
    try {
      const fn = global.request || global.window?.request;
      if (typeof fn === "function") {
        await fn(API, {
          method: "PUT",
          body: JSON.stringify({
            institution_id: payload.institution_id,
            scope: payload.scope || "institution",
            user_id: payload.user_id,
            suspended: [...state.suspended],
            hidden: [...state.hidden]
          })
        });
      }
    } catch (err) {
      console.warn("[IMIS_MODULE_SUSPENSION] save failed:", err?.message || err);
      throw err;
    }
    global.IMIS_EXAM_WORKFLOW?.stopHeavyExamBackgroundWork?.("module-suspension-save");
    return { suspended: [...state.suspended], hidden: [...state.hidden] };
  }

  function normKey(tab) {
    return String(tab || "").trim().toLowerCase();
  }

  function isKeySuspended(key) {
    if (!key) return false;
    if (isLeadershipExempt()) return false;
    if (ALLOW_ALWAYS.has(key)) return false;
    if (state.suspended.has(key)) return true;
    if (global.IMIS_EXAM_ENGINE_REGISTRY?.EMERGENCY_MARKS_MODE
      && global.IMIS_EXAM_ENGINE_REGISTRY?.EMERGENCY_VISIBLE_TABS
      && !global.IMIS_EXAM_ENGINE_REGISTRY.EMERGENCY_VISIBLE_TABS.has(key)) {
      return true;
    }
    return false;
  }

  function isTabSuspended(tab) {
    return isKeySuspended(normKey(tab));
  }

  function isTabHidden(tab) {
    if (isSuspensionAdmin()) return false;
    return state.hidden.has(normKey(tab));
  }

  function isTabBlocked(tab) {
    return isTabSuspended(tab);
  }

  function isModuleBlocked(targetModule, options = {}) {
    const keys = [
      normKey(options?.examTab),
      normKey(options?.sidebarId),
      normKey(targetModule),
      normKey(options?.focus)
    ].filter(Boolean);
    return keys.some((k) => isKeySuspended(k));
  }

  function moduleBlockedMessage(targetModule, options = {}) {
    const label = options?.label || options?.examTab || targetModule || "This module";
    return `${label} has been suspended for your use. Please contact your ICT Manager or Principal to have it restored.`;
  }

  function showBlockedNotice(targetModule, options = {}) {
    const msg = moduleBlockedMessage(targetModule, options);
    if (typeof global.imisNotify === "function") {
      global.imisNotify(msg, "warning");
    } else {
      alert(msg);
    }
    return msg;
  }

  function canRunTabDataLoad(tab) {
    if (isTabBlocked(tab)) return false;
    const key = normKey(tab);
    return ALLOW_ALWAYS.has(key) || !global.IMIS_EXAM_ENGINE_REGISTRY?.EMERGENCY_MARKS_MODE;
  }

  function listExamTabs() {
    const reg = global.IMIS_EXAM_ENGINE_REGISTRY;
    if (!reg?.modules?.length) return [];
    const groupOrder = ["Examination Planning", "In-session Management", "Exam Generation"];
    return reg.modules
      .filter((m) => m.examTab && !m.backendOnly && !reg.BACKEND_ONLY_TABS?.has?.(m.examTab))
      .map((m) => ({
        id: m.examTab,
        label: m.label || m.examTab,
        group: `Exam · ${m.group || ""}`,
        menuOrder: m.menuOrder ?? 999
      }))
      .sort((a, b) => {
        const ga = groupOrder.indexOf(a.group.replace(/^Exam · /, ""));
        const gb = groupOrder.indexOf(b.group.replace(/^Exam · /, ""));
        if (ga !== gb) return (ga < 0 ? 99 : ga) - (gb < 0 ? 99 : gb);
        return (a.menuOrder - b.menuOrder) || a.label.localeCompare(b.label);
      });
  }

  function listAllSystemModules() {
    const byId = new Map();
    listExamTabs().forEach((t) => {
      byId.set(t.id, { ...t, type: "exam-tab" });
    });
    (global.ENTERPRISE_PARENT_MODULES || []).forEach((p) => {
      const id = normKey(p.id);
      if (!id || byId.has(id)) return;
      byId.set(id, {
        id: p.id,
        label: p.label || p.id,
        group: p.group || "Main module",
        type: "parent"
      });
    });
    const subs = global.SIDEBAR_SUBMODULES || {};
    Object.entries(subs).forEach(([parent, list]) => {
      (list || []).forEach((s) => {
        if (s.groupLabel) return;
        const id = String(s.id || "").trim();
        if (!id || byId.has(normKey(id))) return;
        byId.set(normKey(id), {
          id,
          label: s.label || id,
          group: `${parent}`,
          type: "submodule",
          targetModule: s.targetModule || "",
          examTab: s.options?.examTab || ""
        });
      });
    });
    return [...byId.values()].sort((a, b) =>
      (a.group || "").localeCompare(b.group || "") || (a.label || "").localeCompare(b.label || "")
    );
  }

  function esc(t) {
    if (typeof global.escapeHtml === "function") return global.escapeHtml(t);
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  async function renderAdminPanel(host, options = {}) {
    if (!host) return;
    if (!isSuspensionAdmin()) {
      host.innerHTML = `<p class="small-note">Module Suspension Control is available to Principals, HOI 2, ICT Managers, and System Developers.</p>`;
      return;
    }

    host.innerHTML = `<div class="ex-wf-section imis-module-suspension-panel"><p class="small-note">Loading module suspension control…</p></div>`;
    const panel = host.querySelector(".imis-module-suspension-panel");

    let adminData = { config: { institution: { suspended: [], hidden: [] }, users: {} }, users: [], institutions: [] };
    const targetInstId = Number(
      options.institution_id
      || global.IMIS_DASHBOARD_DATA?.getSsdInstitutionId?.()
      || sessionStorage.getItem("imis_ssd_institution_id")
      || global.portalContext?.institution_id
      || 0
    ) || null;
    try {
      const fn = global.request || global.window?.request;
      if (typeof fn === "function") {
        adminData = await fn(`${API}${instQuery({ admin: 1, institution_id: targetInstId })}`);
      }
    } catch (err) {
      panel.innerHTML = `<p class="small-note">Could not load settings: ${esc(err.message || err)}</p>`;
      return;
    }

    const tabs = listAllSystemModules();
    const scope = String(options.scope || "institution");
    const selectedUserId = String(options.user_id || "");
    const cfg = scope === "user" && selectedUserId
      ? (adminData.config?.users?.[selectedUserId] || { suspended: [], hidden: [] })
      : (adminData.config?.institution || { suspended: [], hidden: [] });
    const suspendedSet = new Set((cfg.suspended || []).map(normKey));
    const hiddenSet = new Set((cfg.hidden || []).map(normKey));

    const instOptions = (adminData.institutions || []).map((i) =>
      `<option value="${escAttr(i.id)}" ${Number(targetInstId || options.institution_id || global.portalContext?.institution_id) === Number(i.id) ? "selected" : ""}>${esc(i.institution_name || i.name || i.id)}${i.institution_code ? ` (${esc(i.institution_code)})` : ""}</option>`
    ).join("");

    const userOptions = (adminData.users || []).map((u) =>
      `<option value="${escAttr(u.id)}" ${selectedUserId === String(u.id) ? "selected" : ""}>${esc(u.full_name || u.username)} (${esc(u.role)})</option>`
    ).join("");

    const rows = tabs.map((t) => {
      const sid = t.id;
      const susp = suspendedSet.has(normKey(sid));
      const hid = hiddenSet.has(normKey(sid));
      const locked = ALLOW_ALWAYS.has(normKey(sid));
      return `<tr data-ms-tab="${escAttr(sid)}">
        <td>${esc(t.label)}<br><span class="small-note">${esc(sid)}</span></td>
        <td>${esc(t.group || "—")}</td>
        <td><label><input type="checkbox" data-ms-suspend="${escAttr(sid)}" ${susp ? "checked" : ""} ${locked ? "disabled" : ""} /> Suspend</label></td>
        <td><label><input type="checkbox" data-ms-hide="${escAttr(sid)}" ${hid ? "checked" : ""} ${locked ? "disabled" : ""} /> Hide</label></td>
      </tr>`;
    }).join("");

    panel.innerHTML = `
      <h3><i class="fa fa-shield-halved"></i> Module Suspension Control</h3>
      <p class="small-note">Apply to the whole institution or to specific users. Principals, HOI 2, and ICT Managers always retain access to suspended modules.</p>
      <div class="ex-wf-toolbar imis-no-print imis-ms-toolbar">
        <label class="small-note">Institution</label>
        <select data-ms-institution>
          ${instOptions || `<option value="${escAttr(options.institution_id || global.portalContext?.institution_id || "")}">Current institution</option>`}
        </select>
        <label class="small-note">Scope</label>
        <select data-ms-scope>
          <option value="institution" ${scope === "institution" ? "selected" : ""}>Whole institution</option>
          <option value="user" ${scope === "user" ? "selected" : ""}>Specific user(s)</option>
        </select>
        <select data-ms-user ${scope === "user" ? "" : "hidden"}>
          <option value="">— Select user —</option>
          ${userOptions}
        </select>
        <button type="button" class="ex-btn-sm ex-wf-mod-gold-btn" data-ms-select-all-suspend title="Select all suspend"><i class="fa fa-check-double"></i> Select all (Suspend)</button>
        <button type="button" class="ex-btn-sm ex-wf-mod-gold-btn" data-ms-deselect-all-suspend title="Deselect all suspend"><i class="fa fa-square"></i> Deselect all (Suspend)</button>
        <button type="button" class="ex-btn-sm ex-wf-mod-gold-btn" data-ms-select-all-hide title="Select all hide"><i class="fa fa-eye-slash"></i> Select all (Hide)</button>
        <button type="button" class="ex-btn-sm ex-wf-mod-gold-btn" data-ms-deselect-all-hide title="Deselect all hide"><i class="fa fa-eye"></i> Deselect all (Hide)</button>
        <button type="button" class="ex-btn-sm ex-btn-accent" data-ms-save-all title="Save suspension settings"><i class="fa fa-floppy-disk"></i> Save</button>
        <button type="button" class="ex-btn-sm ex-wf-mod-gold-btn" data-ms-emergency-on title="Emergency mode"><i class="fa fa-bolt"></i> Emergency</button>
        <button type="button" class="ex-btn-sm ex-wf-mod-gold-btn" data-ms-emergency-off title="Restore all modules"><i class="fa fa-unlock"></i> Restore all</button>
      </div>
      <div class="ex-wf-merit-edit-scroll"><table class="ex-wf-merit-edit-table">
        <thead><tr><th>Module / Sub-module</th><th>Group</th><th>Suspend</th><th>Hide</th></tr></thead>
        <tbody>${rows || "<tr><td colspan=\"4\">No modules registered.</td></tr>"}</tbody>
      </table></div>
      <p class="small-note" data-ms-feedback></p>`;

    panel.querySelector("[data-ms-institution]")?.addEventListener("change", (e) => {
      void renderAdminPanel(host, {
        ...options,
        institution_id: Number(e.target.value) || null,
        scope: panel.querySelector("[data-ms-scope]")?.value || "institution",
        user_id: panel.querySelector("[data-ms-user]")?.value || ""
      });
    });
    panel.querySelector("[data-ms-scope]")?.addEventListener("change", (e) => {
      const nextScope = e.target.value;
      void renderAdminPanel(host, { ...options, scope: nextScope, user_id: panel.querySelector("[data-ms-user]")?.value || "" });
    });
    panel.querySelector("[data-ms-user]")?.addEventListener("change", (e) => {
      void renderAdminPanel(host, { ...options, scope: "user", user_id: e.target.value });
    });

    panel.querySelector("[data-ms-select-all-suspend]")?.addEventListener("click", () => {
      panel.querySelectorAll("[data-ms-suspend]:not(:disabled)").forEach((inp) => { inp.checked = true; });
    });
    panel.querySelector("[data-ms-deselect-all-suspend]")?.addEventListener("click", () => {
      panel.querySelectorAll("[data-ms-suspend]:not(:disabled)").forEach((inp) => { inp.checked = false; });
    });
    panel.querySelector("[data-ms-select-all-hide]")?.addEventListener("click", () => {
      panel.querySelectorAll("[data-ms-hide]:not(:disabled)").forEach((inp) => { inp.checked = true; });
    });
    panel.querySelector("[data-ms-deselect-all-hide]")?.addEventListener("click", () => {
      panel.querySelectorAll("[data-ms-hide]:not(:disabled)").forEach((inp) => { inp.checked = false; });
    });

    panel.querySelector("[data-ms-save-all]")?.addEventListener("click", async () => {
      const currentScope = panel.querySelector("[data-ms-scope]")?.value || "institution";
      const userId = panel.querySelector("[data-ms-user]")?.value || "";
      if (currentScope === "user" && !userId) {
        alert("Select a user when applying per-user suspension.");
        return;
      }
      const suspended = [];
      const hidden = [];
      panel.querySelectorAll("[data-ms-suspend]").forEach((inp) => {
        if (inp.checked) suspended.push(inp.getAttribute("data-ms-suspend"));
      });
      panel.querySelectorAll("[data-ms-hide]").forEach((inp) => {
        if (inp.checked) hidden.push(inp.getAttribute("data-ms-hide"));
      });
      try {
        await saveToServer({
          institution_id: Number(panel.querySelector("[data-ms-institution]")?.value)
            || options.institution_id
            || global.portalContext?.institution_id,
          scope: currentScope,
          user_id: currentScope === "user" ? userId : null,
          suspended,
          hidden
        });
        const fb = panel.querySelector("[data-ms-feedback]");
        if (fb) fb.textContent = currentScope === "user"
          ? `Saved. Selected modules are suspended for ${userId ? "the chosen user" : "this user"}.`
          : "Saved. Selected modules are suspended for the whole institution.";
        global.imisNotify?.("Module suspension settings saved.", "success");
        if (global.IMIS_EXAM_WORKSPACE_REGISTRY?.refreshModuleTabs) {
          global.IMIS_EXAM_WORKSPACE_REGISTRY.refreshModuleTabs();
        }
      } catch (err) {
        alert(err.message || "Save failed.");
      }
    });

    panel.querySelector("[data-ms-emergency-on]")?.addEventListener("click", async () => {
      const emergency = defaultEmergencySuspended();
      try {
        await saveToServer({
          institution_id: Number(panel.querySelector("[data-ms-institution]")?.value)
            || options.institution_id
            || global.portalContext?.institution_id,
          scope: "institution",
          suspended: emergency,
          hidden: emergency
        });
        global.imisNotify?.("Emergency suspension applied for this institution.", "warning");
        void renderAdminPanel(host, options);
      } catch (err) {
        alert(err.message || "Emergency suspension failed.");
      }
    });

    panel.querySelector("[data-ms-emergency-off]")?.addEventListener("click", async () => {
      try {
        await saveToServer({
          institution_id: Number(panel.querySelector("[data-ms-institution]")?.value)
            || options.institution_id
            || global.portalContext?.institution_id,
          scope: "institution",
          suspended: [],
          hidden: []
        });
        global.imisNotify?.("All modules restored for this institution.", "success");
        void renderAdminPanel(host, options);
      } catch (err) {
        alert(err.message || "Restore failed.");
      }
    });
  }

  loadFromCache();
  void syncFromServer();

  global.addEventListener?.("imis-module-suspension-synced", () => {
    if (global.IMIS_EXAM_WORKSPACE_REGISTRY?.refreshModuleTabs) {
      global.IMIS_EXAM_WORKSPACE_REGISTRY.refreshModuleTabs();
    }
    const host = document.querySelector(".imis-exam-phase-module[data-wf-last-tab]");
    if (host && typeof host.__wfRerender === "function") {
      try { host.__wfRerender(); } catch (_) { /* optional */ }
    }
  });

  global.IMIS_MODULE_SUSPENSION = {
    isTabSuspended,
    isTabHidden,
    isTabBlocked,
    isModuleBlocked,
    moduleBlockedMessage,
    showBlockedNotice,
    canRunTabDataLoad,
    syncFromServer,
    saveToServer,
    renderAdminPanel,
    listExamTabs,
    listAllSystemModules,
    isSuspensionAdmin,
    ALLOW_ALWAYS
  };
})(typeof window !== "undefined" ? window : globalThis);
