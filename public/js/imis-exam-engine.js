/**
 * IMIS Examination & Assessment Engine — central hub (rev249).
 * Enterprise layer, dedicated renderers, dependency validation, event bus, workspace renderers.
 */
(function (global) {
  const REG = () => global.IMIS_EXAM_ENGINE_REGISTRY || null;
  const FACTORY_ARTIFACTS = [
    "Exam", "CAT", "Assignment", "Homework", "Holiday Work", "Project", "Practical",
    "Portfolio", "Observation", "Rubric", "Marking Scheme", "Teacher Notes", "Learner Notes",
    "Revision Guide", "Parent Guidance", "Remedial/Enrichment"
  ];
  const SPECIAL_CODES = ["ABS", "INC", "EX", "TR", "NA", "DC"];
  const ACHIEVEMENT_COLORS = {
    EE: "#059669",
    ME: "#2563eb",
    AE: "#d97706",
    BE: "#dc2626",
    EM: "#7c3aed"
  };
  const ACHIEVEMENT_META = {
    EE: { label: "Exceeding Expectations", description: "Learner demonstrates mastery beyond grade expectation." },
    ME: { label: "Meeting Expectations", description: "Learner consistently meets grade-level standards." },
    AE: { label: "Approaching Expectations", description: "Learner is progressing toward grade-level standards." },
    BE: { label: "Below Expectations", description: "Learner requires targeted support to meet standards." },
    EM: { label: "Emerging", description: "Learner is beginning to develop foundational competencies." }
  };
  const SPECIAL_META = {
    ABS: { label: "Absent", description: "Learner was absent during assessment.", countable: false },
    INC: { label: "Incomplete", description: "Assessment incomplete at close of session.", countable: false },
    EX: { label: "Exempt", description: "Learner exempted per institution policy.", countable: false },
    TR: { label: "Transferred", description: "Learner transferred before assessment completion.", countable: false },
    NA: { label: "Not Assessed", description: "Competency not assessed in this cycle.", countable: false },
    DC: { label: "Disqualified", description: "Assessment voided due to malpractice.", countable: false }
  };

  let activeExamTab = "dashboard";
  let contextRefreshUnsub = null;

  const CORE_DEMO_TABS = new Set([
    "dashboard", "configuration", "curriculum-mapping", "assessment-framework",
    "outcome-engine", "workflow", "workflow-governance", "approval-matrix", "operations-center",
    "dashboard-integration", "settings"
  ]);

  function examNotify(message, tone = "info") {
    if (typeof global.imisNotify === "function") {
      global.imisNotify(message, tone);
      return;
    }
    if (tone === "error") global.alert?.(message);
  }

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;");
  }

  function fmtNum(n) {
    if (typeof formatNumber === "function") return formatNumber(n);
    const v = Number(n);
    if (Number.isNaN(v)) return String(n ?? "—");
    return v.toLocaleString();
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  async function apiPut(path, body) {
    if (typeof request === "function") return request(path, { method: "PUT", body: JSON.stringify(body || {}) });
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  async function apiPost(path, body) {
    if (typeof request === "function") return request(path, { method: "POST", body: JSON.stringify(body || {}) });
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  async function apiPatch(path, body) {
    if (typeof request === "function") return request(path, { method: "PATCH", body: JSON.stringify(body || {}) });
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  async function apiPostForm(path, formData) {
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(`${path}${instQueryPrefix()}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || "Upload failed");
    }
    return res.json();
  }

  function instQuery() {
    const ssdId = Number(global.IMIS_DASHBOARD_DATA?.getSsdInstitutionId?.() || sessionStorage.getItem("imis_ssd_institution_id") || 0);
    const inst = Number(
      ssdId
      || global.dashboardSummaryInstitutionId
      || global.dashboardInstitutionOverride
      || global.portalContext?.institution_id
      || 0
    );
    return inst ? `&institution_id=${inst}` : "";
  }

  function instQueryPrefix() {
    const q = instQuery();
    return q ? `?${q.slice(1)}` : "";
  }

  function inh() {
    return global.IMIS_MODULE_INHERITANCE || {};
  }

  function renderKpis(cards) {
    const fn = inh().renderModuleKpiStrip;
    return fn ? fn(cards) : "";
  }

  function renderQuickActions(actions) {
    const fn = inh().renderModuleQuickActions;
    return fn ? fn(actions) : "";
  }

  function renderAiSlot(hint) {
    const fn = inh().renderModuleAiInsightSlot;
    return fn ? fn(hint) : "";
  }

  function submoduleTabs(_parentId, _activeId) {
    return "";
  }

  function bindTabs(parentId, container) {
    if (typeof bindHorizontalSubmoduleTabs === "function") {
      bindHorizontalSubmoduleTabs(parentId, container, async (sub) => {
        await routeSubmodule(normalizeTab(sub.options?.examTab || sub.id.replace(/^exam-/, "")), sub.options || {});
      });
    }
  }

  function normalizeTab(tab) {
    if (typeof normalizeExamTabKey === "function") return normalizeExamTabKey(tab);
    return String(tab || "__empty__").trim().toLowerCase() || "__empty__";
  }

  function academicRegistry() {
    return global.IMIS_ACADEMIC_ENGINE_REGISTRY || null;
  }

  function registryModule(tab) {
    const key = normalizeTab(tab);
    const BOUNDARY = global.IMIS_ENGINE_BOUNDARY;
    const relocated = BOUNDARY?.resolveRelocatedTab?.(key) || key;
    if (relocated !== key) {
      const acadRel = academicRegistry()?.byExamTab?.get(relocated);
      if (acadRel) return { ...acadRel, handler: acadRel.handler || "workspace", group: acadRel.group || "Academic", _relocatedFrom: key };
    }
    if (BOUNDARY?.isAcademicOnly?.(key)) {
      const acadOnly = academicRegistry()?.byExamTab?.get(key);
      if (acadOnly) return { ...acadOnly, handler: acadOnly.handler || "workspace", group: acadOnly.group || "Academic" };
    }
    const examMod = REG()?.byExamTab?.get(key);
    if (examMod) return examMod;
    const acad = academicRegistry()?.byExamTab?.get(key);
    if (acad) return { ...acad, handler: acad.handler || "workspace", group: acad.group || "Academic" };
    return null;
  }

  function resolveLegacyTab(mod) {
    if (!mod) return null;
    return mod.legacyTab || LEGACY_TAB_ALIASES[mod.examTab] || (mod.handler === "legacy" ? mod.examTab : null);
  }

  async function openLegacyExamTab(mod, options = {}) {
    const spec = getModuleSpec(mod);
    const legacyTab = spec?.productionTab || resolveLegacyTab(mod) || mod?.examTab || "exam-generation";
    activeExamTab = mod?.examTab || legacyTab;
    if (typeof global.renderCbcCurriculumEditor === "function") {
      await global.renderCbcCurriculumEditor({
        examTab: legacyTab,
        _fromExamEngine: true,
        openLegacyPrimary: Boolean(spec?.openLegacyPrimary || options.openLegacyPrimary),
        ...options
      });
      return { handled: true };
    }
    return { handled: false };
  }

  function showOutputStatus(outputEl, message, tone = "info") {
    examNotify(message, tone === "success" ? "success" : tone === "error" ? "error" : tone === "warn" ? "warn" : "info");
    if (!outputEl) return;
    outputEl.hidden = false;
    outputEl.className = `imis-exam-os-output-panel imis-exam-os-output-panel--${tone}`;
    outputEl.innerHTML = `<p class="small-note">${esc(message)}</p>`;
  }

  async function seedExamSubmoduleDemo(tab) {
    const raw = normalizeTab(tab || activeExamTab || "dashboard");
    const key = raw === "workflow-governance" ? "workflow" : raw;
    const engine = academicRegistry()?.byExamTab?.get(key) ? "academic" : "exam";
    try {
      const res = await apiPost(`/api/exam-engine/demo-data${instQueryPrefix()}`, { tab: key, engine });
      examNotify(res.message || `Demo data loaded for ${key}.`, "success");
      publishExamEvent("EXAM_DEMO_SEEDED", { tab: key, engine, payload: res });
      return res;
    } catch (err) {
      examNotify(err.message || "Demo seed failed.", "error");
      throw err;
    }
  }

  function handleWorkspaceToolbarAction(action, mod, spec, outputEl, refreshFn) {
    const tab = mod?.examTab || "";
    const cfg = WORKSPACE_CONFIG[tab] || {};
    if (action === "view" || action === "open-legacy") {
      const modSpec = getModuleSpec(mod);
      const legacyTab = modSpec?.productionTab || spec?.productionTab || resolveLegacyTab(mod) || spec?.legacyTab;
      if (legacyTab) return openLegacyExamTab({ ...mod, legacyTab, handler: "legacy" });
      showOutputStatus(outputEl, "Viewing current workspace section.");
      return;
    }
    if (action === "open-paper-engine") {
      return openLegacyExamTab({ examTab: "exam-generation", legacyTab: "exam-generation", handler: "legacy" });
    }
    if (action === "edit") {
      showOutputStatus(outputEl, "Edit mode — use the main workspace form or open production workspace.");
      return;
    }
    if (action === "save") {
      const form = document.querySelector("#examEngineOutcomeForm, #examAssessmentFactoryForm, #resultsBatchCreateForm, #questionModerationForm");
      if (form) {
        form.requestSubmit?.();
        showOutputStatus(outputEl, "Saving via workspace form…", "success");
      } else {
        showOutputStatus(outputEl, "No save target in this section — open production workspace.", "warn");
      }
      return;
    }
    if (action === "delete") {
      if (!global.confirm("Delete selected records? This action is audited.")) return;
      showOutputStatus(outputEl, "Delete queued — use production workspace for record removal.", "warn");
      publishExamEvent("WORKSPACE_DELETE_REQUESTED", { module: tab });
      return;
    }
    if (action === "download" || action === "download-pdf") {
      showOutputStatus(outputEl, "Preparing PDF download…", "success");
      if (cfg.downloadApi) {
        void apiGet(`${cfg.downloadApi}${instQueryPrefix()}`).then(() => {
          showOutputStatus(outputEl, "PDF export ready — check downloads folder.", "success");
        }).catch((err) => showOutputStatus(outputEl, err.message || "Download failed.", "error"));
      } else if (tab === "results-processing" || tab === "report-cards") {
        void apiPost(`/api/exam-engine/print-jobs${instQueryPrefix()}`, { job_type: tab === "report-cards" ? "report_card" : "report", payload: { title: spec?.title || tab } })
          .then(() => showOutputStatus(outputEl, "PDF job queued — open Print Management.", "success"))
          .catch((err) => showOutputStatus(outputEl, err.message || "Could not queue PDF.", "error"));
      } else {
        showOutputStatus(outputEl, "Open production workspace for PDF export.", "warn");
      }
      return;
    }
    if (action === "download-excel") {
      showOutputStatus(outputEl, "Excel export queued.", "success");
      publishExamEvent("WORKSPACE_EXPORT_EXCEL", { module: tab });
      return;
    }
    if (action === "print" || action === "print-output") {
      showOutputStatus(outputEl, "Sending to print queue…", "success");
      void apiPost(`/api/exam-engine/print-jobs${instQueryPrefix()}`, {
        job_type: tab === "report-cards" ? "report_card" : tab === "exam-generation" ? "exam_paper" : "report",
        payload: { title: spec?.title || mod?.label || tab }
      }).then(() => showOutputStatus(outputEl, "Print job queued.", "success"))
        .catch(() => {
          try { global.print(); showOutputStatus(outputEl, "Browser print dialog opened.", "success"); } catch (_) {
            showOutputStatus(outputEl, "Print unavailable.", "error");
          }
        });
      return;
    }
    if (action === "process" || action === "run-workflow") {
      if (cfg.resultsWorkflow) {
        showOutputStatus(outputEl, `Run ${cfg.stepLabel || cfg.resultsWorkflow} from the workflow panel below.`);
      } else if (tab === "exam-generation") {
        return openLegacyExamTab({ examTab: "exam-generation", legacyTab: "exam-generation", handler: "legacy" });
      } else {
        showOutputStatus(outputEl, "Process action — use main workspace or production module.");
      }
      if (refreshFn) void refreshFn();
      return;
    }
    if (action === "refresh") {
      if (refreshFn) void refreshFn();
      return;
    }
    showOutputStatus(outputEl, `Action "${action}" registered.`);
    publishExamEvent("WORKSPACE_TOOLBAR_ACTION", { action, module: tab });
  }

  function buildWorkspaceShellHooks(mod, spec, refreshFn) {
    return {
      ...buildContextShellHooks(refreshFn),
      onOpenLegacy: () => { void openLegacyExamTab(mod); },
      onOpenPaperEngine: () => { void openLegacyExamTab({ examTab: "exam-generation", legacyTab: "exam-generation", handler: "legacy" }); },
      onToolbarAction: (action, outputEl) => handleWorkspaceToolbarAction(action, mod, spec, outputEl, refreshFn),
      onAction: (action) => {
        if (action === "demo-data") {
          void seedExamSubmoduleDemo(mod?.examTab).then(() => { if (refreshFn) void refreshFn(); });
          return;
        }
        handleWorkspaceToolbarAction(action, mod, spec, null, refreshFn);
      }
    };
  }

  function wiredLegacyTabs() {
    const reg = REG();
    if (reg?.getLegacyTabs) return reg.getLegacyTabs();
    return new Set([
      "curriculum", "exam-generation", "exam-database", "exam-entry", "exam-scripts",
      "assessment-reports", "progress-reports", "report-cards", "gradebook", "assessment-tracking",
      "portal-insights", "compliance", "lifecycle", "analytics", "ai-copilot", "ai-assistant",
      "templates", "archives", "question-bank", "settings"
    ]);
  }

  const LEGACY_TAB_ALIASES = {
    "curriculum-mapping": "curriculum",
    "report-cards": "assessment-reports",
    "ai-assistant": "ai-copilot",
    "competency-tracking": "assessment-tracking"
  };

  /** Legacy production tabs — open gold inline workspace in dashboard.js */
  const LEGACY_PRIMARY_ROUTE = {
    "question-bank": "question-bank",
    "exam-generation": "exam-generation",
    "exam-database": "exam-database",
    "exam-entry": "exam-entry",
    "exam-scripts": "exam-scripts",
    "assessment-reports": "assessment-reports",
    "progress-reports": "progress-reports",
    "gradebook": "gradebook",
    "assessment-tracking": "assessment-tracking",
    "portal-insights": "portal-insights",
    "compliance": "compliance",
    "lifecycle": "lifecycle",
    "analytics": "analytics",
    "ai-copilot": "ai-copilot",
    "templates": "templates",
    "archives": "archives",
    "settings": "settings",
    "curriculum-mapping": "curriculum",
    curriculum: "curriculum"
  };

  function resolveRegistryForMod(mod) {
    if (!mod) return REG();
    if (academicRegistry()?.byExamTab?.get(mod.examTab)) return academicRegistry();
    return REG();
  }

  function getModuleSpec(mod) {
    const SPECS = global.IMIS_EXAM_MODULE_SPECS;
    if (!mod || !SPECS?.getModuleSpec) return null;
    if (SPECS.ensureAllRegistries) SPECS.ensureAllRegistries();
    return SPECS.getModuleSpec(mod.examTab, resolveRegistryForMod(mod));
  }

  function shouldAutoOpenProduction(mod) {
    if (!mod) return false;
    const tab = String(mod.examTab || "").trim();
    if (global.IMIS_EXAM_WORKFLOW?.hasTab?.(tab)) return false;
    if (global.IMIS_EXAM_DOMAIN_PRIMARY?.shouldBlockLegacyAutoOpen?.(tab)) return false;
    const spec = getModuleSpec(mod);
    return Boolean(spec?.openLegacyPrimary);
  }

  function validateBeforeAction(mod, action = "execute", context = {}) {
    const spec = getModuleSpec(mod);
    const ENT = global.IMIS_EXAM_ENTERPRISE_LAYER;
    if (!ENT?.validateDependencies) return { valid: true, spec };
    const ctx = {
      ...context,
      institution_id: global.dashboardSummaryInstitutionId || global.portalContext?.institution_id,
      academicYear: global.IMIS_EXAM_ACADEMIC_CONTEXT?.academic_year,
      term: global.IMIS_EXAM_ACADEMIC_CONTEXT?.term
    };
    return ENT.validateDependencies(spec, action, ctx);
  }

  /* ── Event Bus ─────────────────────────────────────────────────────────── */
  const eventBusListeners = new Map();

  function publishExamEvent(type, payload = {}) {
    const event = { type, payload, at: new Date().toISOString() };
    const list = eventBusListeners.get(type) || [];
    list.forEach((fn) => {
      try { fn(event); } catch (_) { /* noop */ }
    });
    const all = eventBusListeners.get("*") || [];
    all.forEach((fn) => {
      try { fn(event); } catch (_) { /* noop */ }
    });
    void apiPost("/api/exam-engine/events", { type, payload }).catch(() => {});
    try {
      global.dispatchEvent(new CustomEvent("imis-exam-event", { detail: event }));
    } catch (_) {
      /* noop */
    }
    if (typeof global.refreshDashboardFromExamEngine === "function") {
      global.refreshDashboardFromExamEngine(event);
    }
  }

  function subscribeExamEvent(type, handler) {
    if (!eventBusListeners.has(type)) eventBusListeners.set(type, []);
    eventBusListeners.get(type).push(handler);
    return () => {
      const arr = eventBusListeners.get(type) || [];
      const idx = arr.indexOf(handler);
      if (idx >= 0) arr.splice(idx, 1);
    };
  }

  function wireShell(root) {
    if (inh().wireQuickActions) inh().wireQuickActions(root);
    root?.querySelectorAll("[data-exam-engine-module]").forEach((btn) => {
      if (btn.dataset.examEngineWired === "1") return;
      btn.dataset.examEngineWired = "1";
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-exam-engine-module");
        let opts = {};
        try { opts = JSON.parse(btn.getAttribute("data-exam-engine-options") || "{}"); } catch (_) { opts = {}; }
        void routeSubmodule(tab, opts);
      });
    });
    root?.querySelectorAll("[data-imis-open-ai-panel]").forEach((btn) => {
      if (btn.dataset.imisAiWired === "1") return;
      btn.dataset.imisAiWired = "1";
      btn.addEventListener("click", () => {
        if (global.IMIS_PHASE1?.setRightPanelOpen) {
          global.IMIS_PHASE1.setRightPanelOpen(true);
          global.IMIS_PHASE1.activateRightTab("ai");
        }
      });
    });
  }

  function chartGridHtml(prefix, titles) {
    return `<div class="imis-platform-charts" role="group" aria-label="Exam engine charts">
      ${titles.map((t, i) => `<section class="imis-platform-chart-card">
        <h4 class="imis-platform-chart-card__title">${esc(t)}</h4>
        <div class="imis-hub-chart-wrap"><canvas id="${escAttr(prefix)}-chart-${i}" height="110"></canvas></div>
      </section>`).join("")}
    </div>`;
  }

  function paintCharts(prefix, seriesList) {
    const mountLine = global.IMIS_PHASE5?.mountLineChart;
    const mountBar = global.IMIS_PHASE5?.mountBarChart;
    if (!mountLine || !mountBar) return;
    seriesList.forEach((s, i) => {
      const canvas = document.getElementById(`${prefix}-chart-${i}`);
      if (!canvas || !s?.labels?.length) return;
      if (s.type === "bar" || s.type === "doughnut") mountBar(canvas, s.labels, s.values, s.label);
      else mountLine(canvas, s.labels, s.values, s.label);
    });
  }

  const WIZARD_STEPS = [
    { n: 1, id: "profile", label: "Profile", module: "configuration" },
    { n: 2, id: "curriculum", label: "Curriculum Mapping", module: "curriculum-mapping", legacy: true },
    { n: 3, id: "blueprint", label: "Blueprint", module: "exam-generation", legacy: true },
    { n: 4, id: "sources", label: "Question Sources", module: "question-bank", legacy: true },
    { n: 5, id: "selection", label: "Question Selection", module: "question-bank", legacy: true },
    { n: 6, id: "moderation", label: "Moderation", module: "moderation" },
    { n: 7, id: "approval", label: "Approval", module: "approval-matrix" },
    { n: 8, id: "generation", label: "Generation", module: "exam-generation", legacy: true },
    { n: 9, id: "publishing", label: "Publishing", module: "exam-generation", legacy: true },
    { n: 10, id: "printing", label: "Printing", module: "print-management" },
    { n: 11, id: "administration", label: "Administration", module: "exam-administration" },
    { n: 12, id: "archive", label: "Archive", module: "archives", legacy: true }
  ];

  const QUICK_ACTIONS = [
    { label: "Assessment Factory", module: "assessment-factory", icon: "fa-industry" },
    { label: "Exam Generation", module: "exam-generation", icon: "fa-wand-magic-sparkles" },
    { label: "Exam Entry", module: "exam-entry", icon: "fa-pen-to-square" },
    { label: "Gradebook", module: "gradebook", icon: "fa-book" },
    { label: "Analytics", module: "analytics", icon: "fa-chart-line" },
    { label: "Event Bus", module: "event-bus", icon: "fa-bolt" }
  ];

  function quickActionsMarkup() {
    return renderQuickActions(
      QUICK_ACTIONS.map((a) => ({
        label: a.label,
        module: "system-cbc-editor",
        options: { examTab: a.module },
        icon: a.icon
      }))
    );
  }

  function renderAuditTrailSection(rows) {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) {
      return `<section class="imis-exam-audit imis-platform-recs">
        <h4>Recent examination audit trail</h4>
        <p class="small-note">No examination audit events recorded yet for this institution.</p>
      </section>`;
    }
    return `<section class="imis-exam-audit imis-platform-recs">
      <h4>Recent examination audit trail</h4>
      <ul class="imis-exam-audit__list">
        ${list.map((r) => `<li><strong>${esc(r.action || "—")}</strong> · ${esc(r.entity_name || "")} · ${esc(r.created_at || "")}<br/><span class="small-note">${esc(r.actor || "System")}</span></li>`).join("")}
      </ul>
    </section>`;
  }

  function renderWizardShell(activeStep = 1) {
    const step = Math.min(Math.max(Number(activeStep) || 1, 1), 12);
    const current = WIZARD_STEPS.find((s) => s.n === step) || WIZARD_STEPS[0];
    const routeMod = current.module || "exam-generation";
    const openLabel = current.legacy ? "Open production workspace" : `Open ${current.label}`;
    return `<section class="imis-exam-wizard submodule-section-gold imis-exam-wizard--horizontal" data-exam-wizard-step="${step}">
      <header class="imis-exam-wizard__head ex-band-row">
        <div class="imis-exam-wizard__head-text">
          <h4>Exam Generation Wizard</h4>
          <p class="small-note">Step ${step} of 12 — ${esc(current.label)}. Horizontal pipeline — production uses legacy Exam Generation.</p>
        </div>
        <div class="imis-exam-wizard__actions">
          <button type="button" class="ax-btn ax-btn--${current.legacy ? "generate" : "process"} ax-btn--sm" data-wizard-open="${escAttr(routeMod)}">${esc(openLabel)}</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="assessment-factory">Assessment Factory</button>
          ${current.legacy ? `<button type="button" class="ax-btn ax-btn--generate ax-btn--sm" data-wizard-open="exam-generation">Open Paper Engine</button>` : ""}
        </div>
      </header>
      <nav class="imis-exam-wizard__nav imis-exam-wizard__nav--horizontal ex-h-scroll-row" role="tablist" aria-label="Wizard steps">
        ${WIZARD_STEPS.map((s) => {
          const cls = s.n === step ? " is-active" : s.n < step ? " is-done" : "";
          return `<button type="button" class="imis-exam-wizard__step${cls}" data-wizard-step="${s.n}" title="${esc(s.label)}"><span class="imis-exam-wizard__num">${s.n}</span><span class="imis-exam-wizard__lbl">${esc(s.label)}</span></button>`;
        }).join("")}
      </nav>
      <div class="imis-exam-wizard__body ex-band-row">
        <div class="imis-exam-wizard__body-text">
          <h5>${esc(current.label)}</h5>
          <p class="small-note">Configure ${esc(current.label.toLowerCase())} for this assessment cycle.</p>
        </div>
      </div>
    </section>`;
  }

  function wireWizard(root) {
    root?.querySelectorAll("[data-wizard-step]").forEach((btn) => {
      if (btn.dataset.wizardWired === "1") return;
      btn.dataset.wizardWired = "1";
      btn.addEventListener("click", () => {
        const n = Number(btn.getAttribute("data-wizard-step") || 1);
        const host = root.closest("[data-exam-wizard-host]") || root.querySelector("[data-exam-wizard-host]") || root;
        if (host) {
          const wrap = host.matches("[data-exam-wizard-host]") ? host : host.querySelector("[data-exam-wizard-host]");
          const target = wrap || host;
          target.innerHTML = renderWizardShell(n);
          wireWizard(target);
          wireShell(target);
        }
      });
    });
    root?.querySelectorAll("[data-wizard-open]").forEach((btn) => {
      if (btn.dataset.wizardOpenWired === "1") return;
      btn.dataset.wizardOpenWired = "1";
      btn.addEventListener("click", () => {
        const mod = btn.getAttribute("data-wizard-open");
        if (mod) void routeSubmodule(mod);
      });
    });
  }

  function renderAchievementLevelForm(levels, specialCodes) {
    const bands = ["EE", "ME", "AE", "BE", "EM"];
    const data = levels && typeof levels === "object" ? levels : {};
    const specials = specialCodes && typeof specialCodes === "object" ? specialCodes : {};
    return `<form class="imis-exam-outcome-form" id="examEngineOutcomeForm">
      <p class="small-note">Achievement Level Engine — EE, ME, AE, BE, EM with institution metadata and special codes.</p>
      <div class="imis-exam-outcome-bands" aria-label="CBC achievement bands">
        ${bands.map((code) => {
          const color = ACHIEVEMENT_COLORS[code] || "#64748b";
          const meta = ACHIEVEMENT_META[code] || {};
          return `<span class="imis-exam-outcome-band" style="--band-color:${escAttr(color)}" title="${escAttr(meta.description || "")}"><strong>${esc(code)}</strong> ${esc(meta.label || "")}</span>`;
        }).join("")}
      </div>
      <div class="imis-exam-outcome-grid imis-exam-outcome-grid--wide">
        ${bands.map((code) => {
          const row = data[code] || {};
          const meta = ACHIEVEMENT_META[code] || {};
          const color = ACHIEVEMENT_COLORS[code] || "#64748b";
          return `<label class="imis-exam-outcome-row" style="--band-color:${escAttr(color)}">
            <span class="imis-exam-outcome-row__code imis-exam-outcome-row__code--band" title="${escAttr(meta.description || "")}">${esc(code)}</span>
            <input type="number" min="0" max="100" name="${escAttr(code)}_min" value="${escAttr(row.min ?? "")}" placeholder="Min" />
            <span>–</span>
            <input type="number" min="0" max="100" name="${escAttr(code)}_max" value="${escAttr(row.max ?? "")}" placeholder="Max" />
            <input type="text" name="${escAttr(code)}_label" value="${escAttr(row.label || meta.label || "")}" placeholder="Label" />
            <input type="text" name="${escAttr(code)}_description" value="${escAttr(row.description || meta.description || "")}" placeholder="Description" />
          </label>`;
        }).join("")}
      </div>
      <h5 class="imis-exam-special-codes__title">Special achievement codes</h5>
      <p class="small-note">ABS, INC, EX, TR, NA, DC — applied at mark entry with institution labels.</p>
      <div class="imis-exam-special-codes">
        ${SPECIAL_CODES.map((code) => {
          const row = specials[code] || {};
          const meta = SPECIAL_META[code] || {};
          return `<label class="imis-exam-special-code-row">
            <span class="imis-exam-outcome-row__code" title="${escAttr(meta.description || "")}">${esc(code)}</span>
            <input type="text" name="special_${escAttr(code)}_label" value="${escAttr(row.label || meta.label || "")}" placeholder="Label" />
            <input type="text" name="special_${escAttr(code)}_description" value="${escAttr(row.description || meta.description || "")}" placeholder="Description" />
            <label class="imis-exam-special-code-check"><input type="checkbox" name="special_${escAttr(code)}_countable" ${(row.countable ?? meta.countable) ? "checked" : ""} /> Countable</label>
          </label>`;
        }).join("")}
      </div>
      <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Save achievement levels</button>
    </form>`;
  }

  function resolveParentModuleId(mod) {
    if (mod?.examTab && academicRegistry()?.byExamTab?.get(mod.examTab)) return "system-academic-engine";
    return "system-cbc-editor";
  }

  function mountExamShell(title, bodyHtml, submoduleId = "", mod = null) {
    const parentId = resolveParentModuleId(mod);
    const moduleTitle = parentId === "system-academic-engine" ? "Academic Engine" : "Examination & Assessment";
    global.currentModule = parentId;
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(parentId);
    document.getElementById("moduleTitle").textContent = moduleTitle;
    document.getElementById("cards").innerHTML = "";
    const formArea = document.getElementById("formArea");
    formArea.innerHTML = `
      ${submoduleTabs(parentId, submoduleId || global.currentSidebarSubmoduleId || "")}
      <div class="imis-platform-hub imis-platform-hub--exam submodule-section-gold">
        <header class="imis-platform-hub__head"><h3>${esc(title)}</h3></header>
        ${bodyHtml}
      </div>`;
    bindTabs(parentId, formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);
    wireShell(formArea);
    return formArea;
  }

  function mountExamOsShell(mod, bodyHtml) {
    const parentId = resolveParentModuleId(mod);
    const moduleTitle = parentId === "system-academic-engine" ? "Academic Engine" : "Examination & Assessment";
    global.currentModule = parentId;
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    if (typeof global.syncDashboardChrome === "function") global.syncDashboardChrome();
    if (typeof global.setActiveSidebarButton === "function") global.setActiveSidebarButton(parentId);
    document.getElementById("moduleTitle").textContent = moduleTitle;
    document.getElementById("cards").innerHTML = "";
    const formArea = document.getElementById("formArea");
    formArea.innerHTML = `${submoduleTabs(parentId, mod?.id || "")}${bodyHtml}`;
    bindTabs(parentId, formArea);
    if (typeof global.decorateSubmoduleGoldPanels === "function") global.decorateSubmoduleGoldPanels(formArea);
    if (typeof global.applyCompactIconButtons === "function") global.applyCompactIconButtons(formArea);
    wireShell(formArea);
    return formArea;
  }

  async function loadExamOverview() {
    try {
      return await apiGet(`/api/exam-engine/overview?days=30${instQuery()}`);
    } catch (_) {
      return {};
    }
  }

  function renderKpiRow(title, metrics) {
    const entries = Object.entries(metrics || {});
    return `<section class="imis-exam-cmd-kpi-row ex-stat-band submodule-section-gold">
      <h5 class="imis-exam-cmd-kpi-row__title">${esc(title)}</h5>
      <div class="imis-exam-cmd-kpi-row__strip ex-h-scroll-row">${entries.map(([key, val]) =>
        `<article class="imis-exam-workspace-card imis-exam-cmd-kpi-card"><span class="imis-exam-cmd-kpi-card__lbl">${esc(key.replace(/_/g, " "))}</span><strong class="imis-exam-cmd-kpi-card__val">${esc(typeof val === "number" ? fmtNum(val) : val)}</strong></article>`
      ).join("")}</div>
    </section>`;
  }

  function renderCommandCenterMain(cmd, regTotal) {
    const wf = cmd.workflow_monitor || [];
    const upcoming = (cmd.academic_calendar?.upcoming || []).slice(0, 6);
    const notifs = cmd.notifications || [];
    const insights = cmd.ai_insights || [];
    return `<div class="imis-exam-cmd-center">
      <p class="small-note">Academic Command Centre — operational control across ${regTotal} engine modules.</p>
      ${renderKpiRow("Assessment Statistics", cmd.assessment_statistics)}
      ${renderKpiRow("Results Statistics", cmd.results_statistics)}
      ${renderKpiRow("Academic Statistics", cmd.academic_statistics)}
      <section class="imis-exam-cmd-workflow ex-band-row submodule-section-gold">
        <h5 class="ex-band-row__title">Workflow Monitor (12 stages)</h5>
        <div id="examDashWorkflow" class="imis-exam-workspace-row ex-h-scroll-row">${wf.map((s) =>
          `<article class="imis-exam-workspace-card imis-exam-cmd-wf-card" role="button" tabindex="0" data-exam-engine-module="${escAttr(s.module)}"><span class="imis-exam-cmd-wf-card__stage">${esc(s.stage)}</span><strong class="imis-exam-cmd-wf-card__count">${fmtNum(s.count)}</strong></article>`
        ).join("")}</div>
      </section>
      <div class="imis-exam-cmd-side-rows ex-h-scroll-row">
        <section class="imis-exam-cmd-calendar submodule-section-gold">
          <h5>Academic Calendar — upcoming</h5>
          <ul class="imis-exam-cmd-calendar__list ex-h-inline-list">${upcoming.length ? upcoming.map((u) =>
            `<li>${esc(u.label || u.title || u)} · ${esc(u.date || u.when || "")}</li>`
          ).join("") : `<li class="small-note">No upcoming calendar items — configure via Academic Calendar API.</li>`}</ul>
        </section>
        <section class="imis-exam-cmd-notifications submodule-section-gold"><h5>Notifications</h5><ul class="ex-h-inline-list">${notifs.length ? notifs.map((n) => `<li>${esc(n.text || n.message || n)}</li>`).join("") : `<li class="small-note">No pending notifications.</li>`}</ul></section>
        <section class="imis-exam-cmd-ai submodule-section-gold"><h5>AI Insights</h5><ul class="ex-h-inline-list">${insights.map((i) => `<li><strong>${esc(i.label)}</strong> — ${esc(i.text)}</li>`).join("")}</ul></section>
        <section class="imis-exam-cmd-analytics submodule-section-gold"><h5>Live Analytics</h5>${chartGridHtml("exam", ["Marks trend", "Achievement bands", "Learning area means", "Exam generation trend"])}</section>
      </div>
      <section class="imis-exam-dashboard-pipeline ex-band-row submodule-section-gold"><h5 class="ex-band-row__title">Operations Pipeline</h5><div id="examDashPipeline" class="imis-exam-workspace-row ex-h-scroll-row"></div></section>
      <div data-exam-wizard-host>${renderWizardShell(1)}</div>
    </div>`;
  }

  function wireContextRefresh() {
    if (contextRefreshUnsub) {
      try { contextRefreshUnsub(); } catch (_) { /* noop */ }
      contextRefreshUnsub = null;
    }
    const ctxMod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    if (!ctxMod?.subscribeContextRefresh) return;
    contextRefreshUnsub = ctxMod.subscribeContextRefresh(() => {
      void refreshActiveExamModule();
    });
  }

  async function refreshActiveExamModule() {
    const tab = activeExamTab || "dashboard";
    await routeSubmodule(tab, { _contextRefresh: true });
  }

  function buildContextShellHooks(refreshFn) {
    return {
      onRefresh: refreshFn,
      onContextApply: () => { void refreshFn(); },
      onContextSave: () => { void refreshFn(); },
      onContextReset: () => { void refreshFn(); },
      onContextRefresh: () => { void refreshFn(); }
    };
  }

  async function renderExamModuleEmptyState(options = {}) {
    global.IMIS_EXAM_WORKFLOW?.disposeMarksEntryBackgroundWork?.("exam-empty-state");
    activeExamTab = "__empty__";
    wireContextRefresh();
    const focusKey = String(options.focusKey || "").trim();
    const focusMeta = global.IMIS_EXAM_ENGINE_REGISTRY?.focusOrder?.find((f) => f.key === focusKey);
    const title = focusMeta?.label || "Examination & Assessment";
    const mod = { examTab: "__empty__", label: title, id: "exam-empty" };
    const formArea = mountExamOsShell(
      mod,
      `<div class="imis-exam-empty-hub module-header-card submodule-section-gold">
        <h3>${esc(title)}</h3>
        <p class="small-note">Select a sub-module from the sidebar to open a workspace. Filters, KPIs, and the command centre are hidden until you choose a sub-module.</p>
      </div>`
    );
    if (typeof global.resetDataTable === "function") global.resetDataTable("Select a sub-module from the sidebar.");
    return formArea;
  }

  async function renderExamEngineDashboard() {
    activeExamTab = "dashboard";
    wireContextRefresh();
    let cmd = {};
    const ctxMod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    const ctx = ctxMod?.getContext?.() || {};
    const ctxParts = [];
    if (ctx.academic_year) ctxParts.push(`academic_year=${encodeURIComponent(ctx.academic_year)}`);
    if (ctx.term) ctxParts.push(`term=${encodeURIComponent(ctx.term)}`);
    if (ctx.grade) ctxParts.push(`grade=${encodeURIComponent(ctx.grade)}`);
    if (ctx.stream) ctxParts.push(`stream=${encodeURIComponent(ctx.stream)}`);
    if (ctx.learning_area) ctxParts.push(`learning_area=${encodeURIComponent(ctx.learning_area)}`);
    const ctxQ = ctxParts.length ? `&${ctxParts.join("&")}` : "";
    try { cmd = await apiGet(`/api/exam-engine/command-center/v2?days=30${instQuery()}${ctxQ}`); } catch (_) { /* optional */ }
    const CC = global.IMIS_EXAM_COMMAND_CENTER;
    const dashMain = CC?.render ? CC.render(cmd) : `<p class="small-note">Command center module not loaded.</p>`;
    const dashMod = registryModule("dashboard") || { id: "exam-dashboard", examTab: "dashboard", label: "Dashboard", group: "Core" };
    const CATALOG = global.IMIS_EXAM_WORKSPACE_CATALOG;
    const SHELL = global.IMIS_EXAM_WORKSPACE_SHELL;
    const spec = CATALOG?.getSpec ? CATALOG.getSpec("dashboard", REG()) : { title: "Dashboard", sections: [], role: "", filters: [], actions: [], archive: {} };
    spec.kpis = [];
    const refresh = () => renderExamEngineDashboard();
    const formArea = mountExamOsShell(dashMod, SHELL?.renderShell ? SHELL.renderShell(spec, { overview: cmd, mainHtml: dashMain }) : dashMain);
    SHELL?.wireShell?.(formArea, spec, buildContextShellHooks(refresh));
    if (typeof global.resetDataTable === "function") global.resetDataTable("Examination command center loaded.");
    CC?.wire?.(formArea, { onRefresh: refresh });
    wireShell(formArea);
    if (ctxMod?.wireContextBar) ctxMod.wireContextBar(formArea, { onRefresh: refresh });
  }

  async function renderRev305Dashboard(tab, options = {}) {
    const mod = registryModule(tab) || { examTab: tab, label: tab };
    const map = {
      "outcome-engine": global.IMIS_EXAM_DASHBOARD_ACHIEVEMENT,
      "cbc-competency-dashboard": global.IMIS_EXAM_DASHBOARD_CBC,
      "examination-analytics-dashboard": global.IMIS_EXAM_DASHBOARD_EXAM_ANALYTICS,
      "assessment-analytics-dashboard": global.IMIS_EXAM_DASHBOARD_ASSESSMENT_ANALYTICS,
      "exam-command-center": null
    };
    const DASH = map[tab];
    activeExamTab = tab;
    wireContextRefresh();
    const CATALOG = global.IMIS_EXAM_WORKSPACE_CATALOG;
    const SHELL = global.IMIS_EXAM_WORKSPACE_SHELL;
    const spec = CATALOG?.getSpec ? CATALOG.getSpec(tab, REG()) : { title: mod.label || tab, sections: [], role: "", filters: [], actions: [], archive: {} };
    spec.kpis = [];
    const host = document.createElement("div");
    host.className = "imis-exam-rev305-dashboard";
    host.setAttribute("data-exam-tab", tab);
    const refresh = () => renderRev305Dashboard(tab, options);
    const formArea = mountExamOsShell(mod, SHELL?.renderShell ? SHELL.renderShell(spec, { mainHtml: host.outerHTML }) : host.outerHTML);
    const slot = formArea.querySelector(".imis-exam-rev305-dashboard") || formArea.querySelector("#examOsMainBody") || formArea;
    SHELL?.wireShell?.(formArea, spec, buildContextShellHooks(refresh));
    if (tab === "exam-command-center") {
      let cmd = {};
      const ctxMod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
      const ctx = ctxMod?.getContext?.() || {};
      const ctxParts = [];
      if (ctx.academic_year) ctxParts.push(`academic_year=${encodeURIComponent(ctx.academic_year)}`);
      if (ctx.term) ctxParts.push(`term=${encodeURIComponent(ctx.term)}`);
      if (ctx.grade) ctxParts.push(`grade=${encodeURIComponent(ctx.grade)}`);
      if (ctx.stream) ctxParts.push(`stream=${encodeURIComponent(ctx.stream)}`);
      if (ctx.learning_area) ctxParts.push(`learning_area=${encodeURIComponent(ctx.learning_area)}`);
      const ctxQ = ctxParts.length ? `&${ctxParts.join("&")}` : "";
      try { cmd = await apiGet(`/api/exam-engine/command-center/v2?days=30${instQuery()}${ctxQ}`); } catch (_) { /* optional */ }
      const CC = global.IMIS_EXAM_COMMAND_CENTER;
      slot.innerHTML = CC?.render ? CC.render(cmd) : "";
      CC?.wire?.(slot, { onRefresh: refresh });
    } else if (DASH?.mount) {
      await DASH.mount(slot, { onRefresh: refresh });
    } else {
      slot.innerHTML = `<p class="small-note">Dashboard module not loaded for ${tab}.</p>`;
    }
    wireShell(formArea);
    const ctxMod = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE;
    if (ctxMod?.wireContextBar) ctxMod.wireContextBar(formArea, { onRefresh: refresh });
    return formArea;
  }

  async function renderOutcomeEngineShell() {
    let levels = {};
    let specialCodes = {};
    try {
      const payload = await apiGet(`/api/exam-engine/achievement-levels${instQueryPrefix()}`);
      levels = payload.levels || {};
      specialCodes = payload.special_codes || {};
    } catch (_) { /* defaults */ }

    const formArea = mountExamShell(
      "Assessment Outcome Engine",
      `<p class="small-note">Configure institution EE/ME/AE/BE/EM ranges and special codes (NA, ABS, INC, EX, TR, DC).</p>
      ${renderAchievementLevelForm(levels, specialCodes)}
      ${renderAuditTrailSection([])}`,
      "exam-outcome-engine"
    );
    if (typeof global.resetDataTable === "function") global.resetDataTable("Outcome engine loaded.");

    formArea.querySelector("#examEngineOutcomeForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      const bands = ["EE", "ME", "AE", "BE", "EM"];
      const payload = { levels: {}, special_codes: {} };
      bands.forEach((code) => {
        payload.levels[code] = {
          min: Number(form.elements[`${code}_min`]?.value || 0),
          max: Number(form.elements[`${code}_max`]?.value || 0),
          label: String(form.elements[`${code}_label`]?.value || "").trim(),
          description: String(form.elements[`${code}_description`]?.value || "").trim()
        };
      });
      SPECIAL_CODES.forEach((code) => {
        payload.special_codes[code] = {
          label: String(form.elements[`special_${code}_label`]?.value || "").trim(),
          description: String(form.elements[`special_${code}_description`]?.value || "").trim(),
          countable: Boolean(form.elements[`special_${code}_countable`]?.checked)
        };
      });
      try {
        await apiPut(`/api/exam-engine/achievement-levels${instQueryPrefix()}`, payload);
        publishExamEvent("ACHIEVEMENT_LEVELS_UPDATED", payload);
        alert("Achievement levels saved.");
      } catch (err) {
        alert(err.message || "Could not save achievement levels.");
      }
    });
  }

  async function renderConfigurationShell() {
    let sessions = [];
    try {
      const payload = await apiGet(`/api/exam-engine/sessions${instQueryPrefix()}`);
      sessions = payload.items || payload.catalog || [];
    } catch (_) { /* optional */ }

    const sessionGroups = sessions.reduce((acc, item) => {
      const g = item.group || "Other";
      if (!acc[g]) acc[g] = [];
      acc[g].push(item);
      return acc;
    }, {});

    mountExamShell(
      "Examination Configuration",
      `<p class="small-note">Assessment session catalog and institution policy. ${fmtNum(sessions.length)} session types available.</p>
      <div class="imis-exam-session-catalog">
        ${Object.entries(sessionGroups).map(([group, items]) =>
          `<section><h5>${esc(group)}</h5><ul>${items.map((i) => `<li>${esc(i.label || i.id)}</li>`).join("")}</ul></section>`
        ).join("")}
      </div>
      <div class="imis-exam-stub-actions">
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="outcome-engine">Achievement levels</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="dependency-engine">CAT weights</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="settings">Settings</button>
      </div>`,
      "exam-configuration"
    );
    if (typeof global.resetDataTable === "function") global.resetDataTable("Examination configuration loaded.");
  }

  /* ── Assessment Factory ─────────────────────────────────────────────────── */
  async function loadCascadeSelect(selectEl, url, valueKey, labelKey) {
    if (!selectEl) return;
    selectEl.innerHTML = `<option value="">Loading…</option>`;
    try {
      const data = await apiGet(url);
      const rows = data.learning_areas || data.strands || data.sub_strands || data.competencies || [];
      selectEl.innerHTML = `<option value="">Select…</option>${rows.map((r) => {
        const val = typeof r === "string" ? r : r[valueKey] || r.label || r.name || "";
        const lbl = typeof r === "string" ? r : r[labelKey] || r.label || r.name || val;
        return `<option value="${escAttr(val)}">${esc(lbl)}</option>`;
      }).join("")}`;
    } catch (_) {
      selectEl.innerHTML = `<option value="">—</option>`;
    }
  }

  const CBC_VALUE_OPTIONS = ["Responsibility", "Integrity", "Patriotism", "Unity", "Peace", "Love"];

  function wireCbcCascadeBar(root) {
    if (!root) return;
    const gradeEl = root.querySelector("#examOsCbcGrade");
    const areaEl = root.querySelector("#examOsCbcArea");
    const strandEl = root.querySelector("#examOsCbcStrand");
    const subEl = root.querySelector("#examOsCbcSubStrand");
    const compEl = root.querySelector("#examOsCbcCompetency");
    const valEl = root.querySelector("#examOsCbcValues");
    if (!gradeEl || gradeEl.dataset.cbcWired === "1") return;
    gradeEl.dataset.cbcWired = "1";

    gradeEl.addEventListener("change", async () => {
      const g = gradeEl.value;
      areaEl.disabled = !g;
      strandEl.disabled = true;
      subEl.disabled = true;
      compEl.disabled = true;
      valEl.disabled = true;
      strandEl.innerHTML = `<option value="">Select area</option>`;
      subEl.innerHTML = `<option value="">Select strand</option>`;
      compEl.innerHTML = `<option value="">Select sub-strand</option>`;
      valEl.innerHTML = `<option value="">Select competency</option>`;
      if (!g) { areaEl.innerHTML = `<option value="">Select grade</option>`; return; }
      await loadCascadeSelect(areaEl, `/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(g)}`, "learning_area", "learning_area");
    });

    areaEl?.addEventListener("change", async () => {
      const g = gradeEl.value;
      const a = areaEl.value;
      strandEl.disabled = !a;
      subEl.disabled = true;
      compEl.disabled = true;
      valEl.disabled = true;
      subEl.innerHTML = `<option value="">Select strand</option>`;
      compEl.innerHTML = `<option value="">Select sub-strand</option>`;
      valEl.innerHTML = `<option value="">Select competency</option>`;
      if (!a) return;
      await loadCascadeSelect(strandEl, `/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(g)}&learning_area=${encodeURIComponent(a)}`, "strand", "strand");
    });

    strandEl?.addEventListener("change", async () => {
      const g = gradeEl.value;
      const a = areaEl.value;
      const s = strandEl.value;
      subEl.disabled = !s;
      compEl.disabled = true;
      valEl.disabled = true;
      compEl.innerHTML = `<option value="">Select sub-strand</option>`;
      valEl.innerHTML = `<option value="">Select competency</option>`;
      if (!s) return;
      await loadCascadeSelect(subEl, `/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(g)}&learning_area=${encodeURIComponent(a)}&strand=${encodeURIComponent(s)}`, "sub_strand", "sub_strand");
    });

    subEl?.addEventListener("change", () => {
      const sub = subEl.value;
      compEl.disabled = !sub;
      valEl.disabled = true;
      valEl.innerHTML = `<option value="">Select competency</option>`;
      if (!sub) {
        compEl.innerHTML = `<option value="">Select sub-strand</option>`;
        return;
      }
      compEl.innerHTML = `<option value="">Select…</option>
        <option value="${escAttr(sub)} — Apply knowledge">${esc(sub)} — Apply knowledge</option>
        <option value="${escAttr(sub)} — Analyze">${esc(sub)} — Analyze</option>
        <option value="${escAttr(sub)} — Evaluate">${esc(sub)} — Evaluate</option>
        <option value="${escAttr(sub)} — Create">${esc(sub)} — Create</option>`;
    });

    compEl?.addEventListener("change", () => {
      const c = compEl.value;
      valEl.disabled = !c;
      if (!c) {
        valEl.innerHTML = `<option value="">Select competency</option>`;
        return;
      }
      valEl.innerHTML = `<option value="">Select…</option>${CBC_VALUE_OPTIONS.map((v) => `<option value="${escAttr(v)}">${esc(v)}</option>`).join("")}`;
    });
  }

  async function renderAssessmentFactory() {
    const grades = typeof global.getInstitutionScopedGradeFormLists === "function"
      ? global.getInstitutionScopedGradeFormLists().gradeOptions || []
      : ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"];

    const factoryInner = `<div class="imis-exam-factory imis-exam-factory--horizontal">
      <div class="imis-exam-factory__intro ex-band-row">
        <p class="small-note">Select Grade → Learning Area → Strand → Sub-strand. One click generates all 16 assessment artifacts aligned to CBC.</p>
        <div class="imis-exam-factory__links">
          <button type="button" class="ax-btn ax-btn--generate ax-btn--sm" data-exam-engine-module="exam-generation">Open Paper Engine</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-os-toolbar="view" id="factoryOpenLegacyBtn">View production generation</button>
        </div>
      </div>
      <form class="imis-exam-factory__form" id="examAssessmentFactoryForm">
        <div class="imis-exam-factory__cascade ex-h-scroll-row">
          <label>Grade<select id="factoryGrade" name="grade" required><option value="">Select grade</option>${grades.map((g) => `<option value="${escAttr(g)}">${esc(g)}</option>`).join("")}</select></label>
          <label>Learning Area<select id="factoryLearningArea" name="learning_area" required disabled><option value="">Select grade first</option></select></label>
          <label>Strand<select id="factoryStrand" name="strand" required disabled><option value="">Select learning area</option></select></label>
          <label>Sub-strand<select id="factorySubStrand" name="sub_strand" required disabled><option value="">Select strand</option></select></label>
        </div>
        <fieldset class="imis-exam-factory__artifacts">
          <legend>Artifacts to generate (${FACTORY_ARTIFACTS.length})</legend>
          <div class="imis-exam-factory__artifact-grid ex-h-scroll-row">
            ${FACTORY_ARTIFACTS.map((a) => `<label class="imis-exam-factory__artifact"><input type="checkbox" name="artifacts" value="${escAttr(a)}" checked /> ${esc(a)}</label>`).join("")}
          </div>
        </fieldset>
        <div class="imis-exam-factory__submit-row">
          <button type="submit" class="ax-btn ax-btn--generate">Generate assessment package</button>
        </div>
      </form>
      <div id="factoryResults" class="imis-exam-factory__results" hidden></div>
    </div>`;
    const mod = registryModule("assessment-factory") || { id: "exam-assessment-factory", examTab: "assessment-factory", label: "Assessment Factory", group: "Content", handler: "factory" };
    const CATALOG = global.IMIS_EXAM_WORKSPACE_CATALOG;
    const SHELL = global.IMIS_EXAM_WORKSPACE_SHELL;
    const overview = await loadExamOverview();
    const spec = CATALOG?.getSpec ? CATALOG.getSpec("assessment-factory", REG()) : { title: "Assessment Factory", sections: [], role: "", filters: [], actions: [], archive: {} };
    const formArea = mountExamOsShell(mod, SHELL?.renderShell ? SHELL.renderShell(spec, { overview, mainHtml: factoryInner }) : factoryInner);
    const refresh = () => void renderAssessmentFactory();
    SHELL?.wireShell?.(formArea, spec, {
      ...buildWorkspaceShellHooks(mod, spec, refresh),
      onRefresh: refresh,
      wireCbcCascade: (root) => wireCbcCascadeBar(root)
    });
    formArea.querySelector("#factoryOpenLegacyBtn")?.addEventListener("click", () => {
      void openLegacyExamTab({ examTab: "exam-generation", legacyTab: "exam-generation", handler: "legacy" });
    });
    if (typeof global.resetDataTable === "function") global.resetDataTable("Assessment Factory ready.");

    const gradeEl = formArea.querySelector("#factoryGrade");
    const areaEl = formArea.querySelector("#factoryLearningArea");
    const strandEl = formArea.querySelector("#factoryStrand");
    const subEl = formArea.querySelector("#factorySubStrand");
    const resultsEl = formArea.querySelector("#factoryResults");

    gradeEl?.addEventListener("change", async () => {
      const g = gradeEl.value;
      areaEl.disabled = !g;
      strandEl.disabled = true;
      subEl.disabled = true;
      strandEl.innerHTML = `<option value="">Select learning area</option>`;
      subEl.innerHTML = `<option value="">Select strand</option>`;
      if (!g) { areaEl.innerHTML = `<option value="">Select grade first</option>`; return; }
      await loadCascadeSelect(areaEl, `/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(g)}`, "learning_area", "learning_area");
    });

    areaEl?.addEventListener("change", async () => {
      const g = gradeEl.value;
      const a = areaEl.value;
      strandEl.disabled = !a;
      subEl.disabled = true;
      subEl.innerHTML = `<option value="">Select strand</option>`;
      if (!a) return;
      await loadCascadeSelect(strandEl, `/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(g)}&learning_area=${encodeURIComponent(a)}`, "strand", "strand");
    });

    strandEl?.addEventListener("change", async () => {
      const g = gradeEl.value;
      const a = areaEl.value;
      const s = strandEl.value;
      subEl.disabled = !s;
      if (!s) return;
      await loadCascadeSelect(subEl, `/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(g)}&learning_area=${encodeURIComponent(a)}&strand=${encodeURIComponent(s)}`, "sub_strand", "sub_strand");
    });

    formArea.querySelector("#examAssessmentFactoryForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const artifacts = Array.from(formArea.querySelectorAll('input[name="artifacts"]:checked')).map((c) => c.value);
      const body = {
        grade: gradeEl.value,
        learning_area: areaEl.value,
        strand: strandEl.value,
        sub_strand: subEl.value,
        artifacts
      };
      try {
        const res = await apiPost(`/api/exam-engine/factory/generate${instQueryPrefix() ? instQueryPrefix() : ""}`, body);
        publishExamEvent("FACTORY_GENERATED", body);
        resultsEl.hidden = false;
        resultsEl.innerHTML = `<h4>Generated package</h4>
          <p class="small-note">${esc(res.message || "Package generated.")} · Batch ${esc(res.batch_id || "—")}</p>
          <div class="imis-exam-workspace-row ex-h-scroll-row">${(res.artifacts || []).map((a) =>
            `<article class="imis-exam-workspace-card imis-exam-workspace-card--${escAttr(a.status || "generated")}">
              <h5>${esc(a.type)}</h5>
              <p class="small-note">${esc(a.summary || "")}</p>
              <p class="small-note">${esc(a.table || "")}${a.record_id ? ` #${esc(a.record_id)}` : ""} · ${esc(a.status || "")}</p>
              ${a.record_id ? `<button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="${escAttr(a.open_tab || "exam-generation")}">Open</button>` : ""}
            </article>`
          ).join("")}</div>`;
        if (typeof global.resetDataTable === "function") global.resetDataTable(`${res.artifacts?.length || 0} artifacts generated.`);
        publishExamEvent("FACTORY_PERSISTED", { batch_id: res.batch_id, digital_library: res.digital_library });
        const dlBtn = document.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "ax-btn ax-btn--view ax-btn--sm";
        dlBtn.textContent = "Open Digital Library";
        dlBtn.addEventListener("click", () => {
          if (typeof global.openModule === "function") {
            void global.openModule("system-academic-engine", { examTab: "academic-digital-library" });
          } else {
            void routeSubmodule("academic-digital-library");
          }
        });
        resultsEl.querySelector("h4")?.insertAdjacentElement("afterend", dlBtn);
      } catch (err) {
        alert(err.message || "Factory generation failed.");
      }
    });
  }

  const EXTERNAL_EMBED_MAP = {
    timetabling: {
      target: "timetable-hub",
      label: "Examination Timetable",
      options: { timetableView: "exam", scope: "exam-engine", moduleReturn: "timetabling" }
    },
    notifications: {
      target: "communication-announcements",
      label: "Exam Notifications",
      options: { scope: "exam-engine", moduleReturn: "notifications", examScoped: true, audience: "PARENTS" }
    },
    "parent-engagement": {
      target: "parents-results",
      label: "Parent Academic Engagement",
      options: { scope: "exam-engine", moduleReturn: "parent-engagement" }
    }
  };

  function exportAcademicContext() {
    const ctx = global.IMIS_EXAM_ACADEMIC_CONTEXT;
    if (ctx?.getContext) return ctx.getContext();
    if (ctx?.readContext) return ctx.readContext();
    return {
      academic_year: global.dashboardSummaryAcademicYear || "",
      term: global.dashboardSummaryTerm || "",
      grade: global.dashboardSummaryGrade || ""
    };
  }

  async function renderExternalSubmoduleEmbed(mod, config, options = {}) {
    const ctx = exportAcademicContext();
    const returnTab = config.options?.moduleReturn || mod.examTab;
    const inner = `<div class="imis-exam-external-embed">
      <header class="imis-exam-external-embed__head submodule-section-gold">
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="dashboard"><i class="fa-solid fa-arrow-left"></i> Exam Engine</button>
        <h4>${esc(config.label || mod.label)}</h4>
        <p class="small-note">Exam-scoped embed · ${esc(ctx.academic_year || "—")} / ${esc(ctx.term || "—")} / ${esc(ctx.grade || "All grades")}</p>
      </header>
      <div id="examExternalEmbedMount" class="imis-exam-external-embed__body"></div>
      <footer class="imis-exam-external-embed__foot">
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-external-open-full><i class="fa-solid fa-up-right-from-square"></i> Open full workspace</button>
      </footer>
    </div>`;
    const CATALOG = global.IMIS_EXAM_WORKSPACE_CATALOG;
    const SHELL = global.IMIS_EXAM_WORKSPACE_SHELL;
    const overview = await loadExamOverview().catch(() => ({}));
    const spec = CATALOG?.getSpec ? CATALOG.getSpec(mod.examTab, REG()) : { title: mod.label, sections: ["Embed"], role: "", filters: [], actions: [], archive: {} };
    const formArea = mountExamOsShell(mod, SHELL?.renderShell ? SHELL.renderShell(spec, { overview, mainHtml: inner }) : inner);
    const mount = formArea.querySelector("#examExternalEmbedMount");
    const embedOpts = { ...config.options, ...options, academicContext: ctx, embedMount: mount, embedded: true, scope: "exam-engine" };
    formArea.querySelector("[data-external-open-full]")?.addEventListener("click", () => {
      if (typeof global.openModule === "function") {
        void global.openModule(config.target, embedOpts);
      }
    });
    if (mount) {
      if (config.target === "timetable-hub" && typeof global.renderTimetableEnterpriseHub === "function") {
        await global.renderTimetableEnterpriseHub(embedOpts);
      } else if (config.target === "communication-announcements" && typeof global.renderCommunicationAnnouncementsHub === "function") {
        await global.renderCommunicationAnnouncementsHub(embedOpts);
      } else if (config.target === "parents-results" && typeof global.loadParentOrBomResults === "function") {
        await global.loadParentOrBomResults(embedOpts);
      } else if (typeof global.openModule === "function") {
        await global.openModule(config.target, embedOpts);
      }
    }
    activeExamTab = returnTab;
    publishExamEvent("EXTERNAL_EMBED_LOADED", { module: mod.examTab, target: config.target });
    return formArea;
  }

  /* ── Workspace renderers ────────────────────────────────────────────────── */
  const WORKSPACE_CONFIG = {
    "curriculum-mapping": { title: "Curriculum Mapping", legacyTab: "curriculum", cbcCascade: true },
    "exam-generation": {
      title: "Exam Paper Generation",
      legacyTab: "exam-generation",
      autoGenerateApi: "/api/academic/exams/auto-generate",
      factoryApi: "/api/exam-engine/factory/generate",
      downloadPrint: true,
      openLegacyPrimary: true
    },
    "report-cards": {
      title: "Report Card Engine",
      legacyTab: "assessment-reports",
      downloadPrint: true,
      downloadApi: "/api/academic/reports/export",
      cbcBands: true
    },
    promotion: { title: "Promotion Engine", api: "/api/exam-engine/promotion", fields: ["grade", "learner_id", "decision", "remarks"] },
    graduation: { title: "Graduation Engine", api: "/api/exam-engine/graduation", fields: ["grade", "learner_id", "eligible", "remarks"] },
    marketplace: { title: "Assessment Factory Marketplace", api: "/api/exam-engine/marketplace/list", postOnly: true },
    "version-control": { title: "Exam Version Control", api: null, examIdField: true },
    "dependency-engine": { title: "Assessment Dependency Engine", api: "/api/exam-engine/dependencies", weights: true },
    "paper-balancing": { title: "Smart Paper Balancing", checks: ["Difficulty", "Bloom", "Competency", "Strand", "Sub-Strand", "Marks"] },
    "exposure-control": { title: "Question Exposure Control", periods: ["Week", "Month", "Year", "Grade", "Institution"] },
    "response-analytics": { title: "Learner Response Analytics", metrics: ["Most missed", "Most difficult", "Misconceptions", "Weak competencies"] },
    "item-analysis": { title: "Item Analysis Engine", metrics: ["Difficulty index", "Discrimination", "Success rate", "Reliability"] },
    "quality-assurance": { title: "Exam Quality Assurance", checks: ["Spelling", "Grammar", "Duplicates", "Mark allocation", "Numbering"] },
    "security-classification": { title: "Exam Security Classification", levels: ["Public", "Internal", "Confidential", "Restricted", "Highly Restricted"] },
    collaboration: { title: "Assessment Collaboration Engine", actions: ["Co-create", "Review", "Moderate", "Comment"] },
    "digital-exam": { title: "Digital Examination Engine", cbt: true },
    "county-analytics": { title: "County Analytics Center", countyRollup: true },
    "national-analytics": { title: "National Analytics Center", nationalRollup: true },
    "question-bank": { title: "Question Bank Moderation", questionModeration: true },
    randomization: { title: "Question Randomization Engine", papers: ["Paper A", "Paper B", "Paper C", "Paper D"] },
    intervention: { title: "Academic Intervention Engine", outputs: ["Remedial lists", "Enrichment lists", "Parent guidance", "Recovery plans"] },
    "comment-bank": { title: "Comment Bank Engine", categories: ["Teacher comments", "CBC comments", "AI comments"] },
    "event-bus": { title: "Examination Event Bus", viewer: true },
    workflow: { title: "Workflow Governance Center", governance: true },
    "operations-center": { title: "Examination Operations Center", operations: true },
    "workflow-orchestration": { title: "Workflow Orchestration Engine", orchestration: true },
    "approval-matrix": { title: "Approval Matrix Engine", approvalMatrix: true },
    "assessment-lifecycle": { title: "Assessment Lifecycle Engine", lifecycle: true },
    "competency-evidence": { title: "Competency Evidence Engine", evidence: true },
    "intervention-management": { title: "Intervention Management Engine", interventionMgmt: true },
    "learner-growth": { title: "Learner Growth Engine", learnerGrowth: true },
    "report-templates": { title: "Report Template Engine", reportTemplates: true },
    "document-generation": { title: "Document Generation Engine", docGeneration: true, printMgmt: true },
    "print-management": { title: "Print Management Center", printMgmt: true },
    benchmarks: { title: "Performance Benchmarks", benchmarks: true },
    "enterprise-search": { title: "Enterprise Search Engine", enterpriseSearch: true },
    "data-quality": { title: "Data Quality Engine", dataQuality: true },
    "audit-center": { title: "Examination Audit Center", auditCommand: true },
    marking: { title: "Marking Center", resultsWorkflow: "validate", stepLabel: "Validate marks" },
    moderation: { title: "Moderation Center", resultsWorkflow: "moderate", stepLabel: "Moderate batch" },
    verification: { title: "Verification Center", resultsWorkflow: "verify", stepLabel: "Verify batch" },
    "results-processing": {
      title: "Results Processing Center",
      resultsWorkflow: "process",
      stepLabel: "Process results",
      alsoRelease: true,
      downloadPrint: true,
      cbcBands: true,
      downloadApi: "/api/exam-engine/results/export"
    },
    "exam-entry": { title: "Mark Entry Center", resultsWorkflow: "create", stepLabel: "Create batch from marks" }
  };

  function workspaceBody(mod, cfg) {
    const tab = mod.examTab;
    const c = cfg || WORKSPACE_CONFIG[tab] || {};
    const title = c.title || mod.label;
    let inner = `<p class="small-note">${esc(mod.label)} — enterprise workspace (${esc(mod.group)}).</p>`;

    if (c.checks) {
      inner += `<div class="imis-exam-workspace-grid">${c.checks.map((ch) =>
        `<article class="imis-exam-workspace-card"><h5>${esc(ch)}</h5><p class="small-note">Validation pending — run from Exam Generation or Assessment Factory.</p><button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-ws-action="validate" data-ws-check="${escAttr(ch)}">Validate</button></article>`
      ).join("")}</div>`;
    } else if (c.weights) {
      inner += `<form class="imis-exam-deps-form" id="examDepsForm">
        <p class="small-note">Configure CAT / project / end-term weights (must total 100%).</p>
        <div class="imis-exam-deps-grid">
          <label>CAT 1 %<input type="number" name="cat_1" min="0" max="100" value="10" /></label>
          <label>CAT 2 %<input type="number" name="cat_2" min="0" max="100" value="10" /></label>
          <label>Project %<input type="number" name="project" min="0" max="100" value="20" /></label>
          <label>End Term %<input type="number" name="end_term" min="0" max="100" value="60" /></label>
        </div>
        <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Save weights</button>
      </form><div id="depsResult" class="small-note"></div>`;
    } else if (c.cbcBands || tab === "verification") {
      inner += `<section class="imis-exam-cbc-bands-preview submodule-section-gold">
        <h5>CBC Achievement Bands</h5>
        <div class="imis-exam-outcome-bands">${["EE", "ME", "AE", "BE", "EM"].map((code) => {
          const color = ACHIEVEMENT_COLORS[code] || "#64748b";
          const meta = ACHIEVEMENT_META[code] || {};
          return `<span class="imis-exam-outcome-band" style="--band-color:${escAttr(color)}"><strong>${esc(code)}</strong> ${esc(meta.label || "")}</span>`;
        }).join("")}</div>
        <p class="small-note">Bands applied during results processing and report card generation.</p>
      </section>`;
      if (c.resultsWorkflow) {
        inner += `<section class="imis-exam-results-workflow submodule-section-gold">
          <p class="small-note">Marks → Validate → Moderate → Verify → Process → Release. Each step is gated and audited.</p>
          <form id="resultsBatchCreateForm" class="imis-exam-results-form">
            <label>Grade<input type="text" name="grade" placeholder="Grade 8" /></label>
            <label>Stream<input type="text" name="stream" placeholder="Optional" /></label>
            <label>Subject<input type="text" name="subject" placeholder="Learning area" /></label>
            <label>Exam type<input type="text" name="exam_type" placeholder="CAT / End Term" /></label>
            <label>Term<input type="text" name="term" placeholder="Term Two" /></label>
            <label>Year<input type="number" name="year" value="${new Date().getFullYear()}" /></label>
          </form>
          <div id="resultsBatchList" class="imis-exam-workspace-grid"><p class="small-note">Loading batches…</p></div>
          <p class="small-note">Run: <strong>${esc(c.stepLabel || c.resultsWorkflow)}</strong></p>
        </section>`;
      }
    } else if (c.resultsWorkflow) {
      inner += `<section class="imis-exam-results-workflow submodule-section-gold">
        <p class="small-note">Marks → Validate → Moderate → Verify → Process → Release. Each step is gated and audited.</p>
        <form id="resultsBatchCreateForm" class="imis-exam-results-form">
          <label>Grade<input type="text" name="grade" placeholder="Grade 8" /></label>
          <label>Stream<input type="text" name="stream" placeholder="Optional" /></label>
          <label>Subject<input type="text" name="subject" placeholder="Learning area" /></label>
          <label>Exam type<input type="text" name="exam_type" placeholder="CAT / End Term" /></label>
          <label>Term<input type="text" name="term" placeholder="Term Two" /></label>
          <label>Year<input type="number" name="year" value="${new Date().getFullYear()}" /></label>
          ${c.resultsWorkflow === "create" ? `<button type="submit" class="ax-btn ax-btn--generate ax-btn--sm">Create results batch</button>` : ""}
        </form>
        <div id="resultsBatchList" class="imis-exam-workspace-grid"><p class="small-note">Loading batches…</p></div>
        ${c.resultsWorkflow !== "create" ? `<p class="small-note">Select a batch below, then run: <strong>${esc(c.stepLabel || c.resultsWorkflow)}</strong></p>` : ""}
      </section>`;
    } else if (c.operations) {
      inner += `<div id="examOpsPipeline" class="imis-exam-workspace-grid"><p class="small-note">Loading operations pipeline…</p></div>
        <div id="examOpsPending" class="imis-exam-ops-pending"></div>`;
    } else if (c.orchestration) {
      inner += `<div id="examOrchestrationLog" class="imis-exam-orchestration-log"><p class="small-note">Workflow orchestration log — every transition registered.</p><ul id="examOrchList"></ul></div>`;
    } else if (c.approvalMatrix) {
      inner += `<form id="approvalMatrixForm" class="imis-exam-approval-matrix">
        <label>Assessment type<select name="assessment_type"><option>Homework</option><option>CAT</option><option>End Term</option><option>County Exam</option></select></label>
        <label>Chain<input type="text" name="chain" placeholder="Teacher → HOD → Principal" value="Teacher → HOD → Principal" /></label>
        <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Save approval chain</button>
      </form><div id="approvalMatrixList" class="imis-exam-workspace-grid"></div>`;
    } else if (c.enterpriseSearch) {
      inner += `<form id="examSearchForm" class="imis-exam-search-form">
        <input type="search" name="q" placeholder="Search learner, assessment, question, report…" required />
        <button type="submit" class="ax-btn ax-btn--view ax-btn--sm">Search</button>
      </form><div id="examSearchResults" class="imis-exam-workspace-grid"></div>`;
    } else if (c.dataQuality) {
      inner += `<div id="examDataQuality" class="imis-exam-workspace-grid"><button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="runDataQualityBtn">Run data quality scan</button></div>`;
    } else if (c.countyRollup) {
      inner += `<section class="imis-exam-county-rollup submodule-section-gold">
        <label>Filter county<input type="text" id="countyFilterInput" placeholder="Optional county name" /></label>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="loadCountyRollupBtn">Load county rollup</button>
        <div id="countyRollupResults" class="imis-exam-workspace-grid"><p class="small-note">Click load to fetch county performance aggregates.</p></div>
      </section>`;
    } else if (c.nationalRollup) {
      inner += `<section class="imis-exam-national-rollup submodule-section-gold">
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" id="loadNationalRollupBtn">Load national rollup</button>
        <div id="nationalRollupResults" class="imis-exam-workspace-grid"><p class="small-note">National scope — institutions aggregated by county.</p></div>
      </section>`;
    } else if (c.questionModeration) {
      inner += `<section class="imis-exam-question-moderation submodule-section-gold">
        <p class="small-note">Pipeline: DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED → RETIRED</p>
        <form id="questionModerationForm" class="imis-exam-moderation-form">
          <label>Question ID<input type="number" name="question_id" required placeholder="exam_question_bank ID" /></label>
          <label>Action<select name="action"><option value="submit">Submit</option><option value="review">Review</option><option value="approve">Approve</option><option value="publish">Publish</option><option value="reject">Reject</option><option value="retire">Retire</option></select></label>
          <label>Remarks<input type="text" name="remarks" placeholder="Moderation note" /></label>
          <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Run moderation action</button>
        </form>
        <div id="questionModerationEvents" class="imis-exam-workspace-grid"><p class="small-note">Moderation events load after action.</p></div>
      </section>`;
    } else if (c.evidence) {
      inner += `<section class="imis-exam-evidence submodule-section-gold">
        <form id="competencyEvidenceForm" class="imis-exam-evidence-form" enctype="multipart/form-data">
          <label>Learner ID<input type="number" name="learner_id" required /></label>
          <label>Competency ID<input type="text" name="competency_id" required placeholder="CBC competency ref" /></label>
          <label>Evidence file<input type="file" name="file" required accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" /></label>
          <button type="submit" class="ax-btn ax-btn--generate ax-btn--sm">Upload evidence</button>
        </form>
        <div id="competencyEvidenceList" class="imis-exam-workspace-grid"><p class="small-note">Loading uploads…</p></div>
      </section>`;
    } else if (c.printMgmt) {
      inner += `<section class="imis-exam-print-jobs submodule-section-gold">
        <form id="printJobForm" class="imis-exam-print-job-form">
          <label>Job type<select name="job_type"><option value="report">Report</option><option value="report_card">Report card</option><option value="exam_paper">Exam paper</option><option value="transcript">Transcript</option></select></label>
          <label>Title<input type="text" name="title" placeholder="Job title" /></label>
          <button type="submit" class="ax-btn ax-btn--generate ax-btn--sm">Queue print job</button>
        </form>
        <div id="printJobList" class="imis-exam-workspace-grid"><p class="small-note">Loading print queue…</p></div>
      </section>`;
    } else if (c.auditCommand) {
      inner += `<div id="examAuditCommand" class="imis-exam-audit-command"><p class="small-note">Full examination audit command — all mutations logged.</p><ul id="examAuditCommandList"></ul></div>`;
    } else if (c.governance) {
      inner += `<section class="imis-exam-governance submodule-section-gold">
        <p class="small-note">Workflow-driven governance — gates block invalid progression. Every transition is audited.</p>
        <div class="imis-exam-governance__gates" id="workflowGatePanel"><p class="small-note">Loading workflow gates…</p></div>
        <form id="workflowTransitionForm" class="imis-exam-workflow-form">
          <h5>Status transition</h5>
          <label>Assessment / Exam ID<input type="text" name="assessment_id" required placeholder="academic_exams ID" /></label>
          <label>From status<select name="from_status" id="wfFromStatus"></select></label>
          <label>To status<select name="to_status" id="wfToStatus"></select></label>
          <label>Reason<input type="text" name="reason" placeholder="Approval / moderation note" /></label>
          <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Record transition</button>
        </form>
        <div id="workflowOwnership" class="imis-exam-workspace-grid"></div>
      </section>`;
    } else if (c.viewer) {
      inner += `<div class="imis-exam-event-log" id="examEventLog"><p class="small-note">Live event stream — exam actions trigger dashboard refresh.</p><ul id="examEventLogList"></ul></div>
        <button type="button" class="ax-btn ax-btn--generate ax-btn--sm" id="examEventTestBtn">Publish test event</button>`;
    } else if (tab === "promotion" || tab === "graduation") {
      inner += `<div class="imis-exam-workspace-split">
        <form class="imis-exam-decision-form" id="examDecisionForm">
          <label>Grade<select id="decGrade" name="grade"><option value="">All</option></select></label>
          <label>Learner ID<input type="text" name="learner_id" placeholder="Admission / ID" /></label>
          ${tab === "promotion" ? `<label>Decision<select name="decision"><option value="promoted">Promoted</option><option value="retained">Retained</option><option value="conditional">Conditional</option><option value="transferred">Transferred</option></select></label>` : `<label><input type="checkbox" name="eligible" checked /> Eligible for graduation</label>`}
          <label>Remarks<textarea name="remarks" rows="2"></textarea></label>
          <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Save decision</button>
        </form>
        <div id="decisionList" class="imis-exam-decision-list"><p class="small-note">Loading…</p></div>
      </div>`;
    } else if (c.postOnly) {
      inner += `<form id="marketplaceForm" class="imis-exam-marketplace-form">
        <label>Title<input type="text" name="title" required placeholder="Assessment title" /></label>
        <label>Learning Area<input type="text" name="learning_area" /></label>
        <label>Grade<input type="text" name="grade" /></label>
        <label>Price (KES)<input type="number" name="price" min="0" value="0" /></label>
        <label><input type="checkbox" name="share" checked /> Share with network</label>
        <button type="submit" class="ax-btn ax-btn--generate ax-btn--sm">List on marketplace</button>
      </form><div id="marketplaceList" class="imis-exam-workspace-grid"></div>`;
    } else if (c.cbt) {
      inner += `<section class="imis-exam-cbt-runtime submodule-section-gold">
        <h4>Digital CBT Runtime</h4>
        <p class="small-note">Start a secure computer-based test session linked to an exam in your library. Secure-browser mode validates lockdown headers server-side.</p>
        <form id="cbtStartForm" class="imis-exam-cbt-form">
          <label>Exam ID<input type="number" name="exam_id" required placeholder="academic_exams ID" /></label>
          <label>Learner ID<input type="text" name="learner_id" placeholder="Admission / learner ID" /></label>
          <label>Mode<select name="mode" id="cbtModeSelect"><option value="cbt">CBT</option><option value="online">Online</option><option value="mobile">Mobile</option><option value="tablet">Tablet</option><option value="secure-browser">Secure browser</option></select></label>
          <label>Time limit (min)<input type="number" name="time_limit_minutes" min="15" max="180" value="60" /></label>
          <p class="small-note" id="cbtSecureHint" hidden>Secure-browser requires same-origin context. Session sends X-IMIS-Secure-Browser header when supported.</p>
          <button type="submit" class="ax-btn ax-btn--generate ax-btn--sm">Start session</button>
        </form>
        <div id="cbtSessionPanel" class="imis-exam-cbt-panel" hidden>
          <p class="small-note" id="cbtSessionMeta"></p>
          <p class="small-note" id="cbtLockdownFlags"></p>
          <div id="cbtExamPreview" class="imis-exam-cbt-preview"></div>
          <label>Score (0–100)<input type="number" id="cbtScore" min="0" max="100" /></label>
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="cbtSubmitBtn">Submit session</button>
        </div>
      </section>`;
    } else if (c.examIdField) {
      inner += `<form id="versionForm" class="imis-exam-version-form">
        <label>Exam ID<input type="number" name="exam_id" required placeholder="Exam library ID" /></label>
        <button type="submit" class="ax-btn ax-btn--view ax-btn--sm">Load versions</button>
      </form><div id="versionList" class="imis-exam-workspace-grid"></div>`;
    } else if (tab === "configuration") {
      inner += `<div id="examConfigCatalog" class="imis-exam-session-catalog"><p class="small-note">Loading session catalog…</p></div>`;
    } else if (tab === "assessment-framework") {
      inner += `<form id="examFrameworkForm" class="imis-exam-framework-form submodule-section-gold">
        <p class="small-note">Define assessment categories and weightings for your institution.</p>
        <div class="imis-exam-framework-grid">
          <label>CAT weight %<input type="number" name="cat_weight" min="0" max="100" value="30" /></label>
          <label>Project weight %<input type="number" name="project_weight" min="0" max="100" value="20" /></label>
          <label>End Term weight %<input type="number" name="end_term_weight" min="0" max="100" value="50" /></label>
          <label>Framework name<input type="text" name="framework_name" placeholder="CBC Standard Framework" /></label>
        </div>
        <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Save framework</button>
      </form>
      <div id="examFrameworkPreview" class="imis-exam-workspace-grid"></div>`;
    } else if (tab === "settings") {
      inner += `<form id="examSettingsForm" class="imis-exam-settings-form submodule-section-gold">
        <p class="small-note">Examination module behaviour, notifications, and API settings.</p>
        <label><input type="checkbox" name="auto_publish" checked /> Auto-publish approved assessments</label>
        <label><input type="checkbox" name="parent_portal_sync" checked /> Sync results to parent portal</label>
        <label><input type="checkbox" name="cbc_bands_enabled" checked /> Enable CBC achievement bands</label>
        <label>Archive retention (years)<input type="number" name="archive_years" min="1" max="99" value="7" /></label>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save settings</button>
      </form>`;
    } else if (tab === "dashboard-integration") {
      inner += `<section class="imis-exam-integration-list submodule-section-gold">
        <p class="small-note">Dashboard integration targets — examination data syncs silently to each portal.</p>
        <ul id="examIntegrationList" class="imis-exam-integration-targets">
          <li>Enterprise Dashboard</li><li>Institution Dashboard</li><li>Teacher Portal</li>
          <li>Parent Portal</li><li>MOE Portal</li><li>TSC Portal</li>
          <li>Finance Dashboard</li><li>BOM Portal</li><li>County Analytics</li>
        </ul>
        <div id="examIntegrationLog" class="small-note">Loading sync log…</div>
      </section>`;
    } else if (c.cbcCascade || tab === "curriculum-mapping") {
      inner += `<div class="imis-exam-workspace-grid">
        <article class="imis-exam-workspace-card"><h5>CBC Curriculum Cascade</h5>
          <p class="small-note">Use the cascade bar above to select Grade → Learning Area → Strand → Sub-strand → Competency → Values.</p></article>
        <article class="imis-exam-workspace-card"><h5>Coverage</h5><p class="small-note" id="examCbcCoverageHint">Apply context and load demo data to preview mapping coverage.</p></article>
      </div>`;
    } else if (c.levels || c.papers || c.outputs || c.categories || c.metrics || c.periods || c.actions) {
      const items = c.levels || c.modes || c.papers || c.outputs || c.categories || c.metrics || c.periods || c.actions;
      inner += `<div class="imis-exam-workspace-grid">${items.map((item) =>
        `<article class="imis-exam-workspace-card"><h5>${esc(item)}</h5><p class="small-note">Configured via institution settings and exam engine APIs.</p></article>`
      ).join("")}</div>`;
    } else {
      inner += `<div class="imis-exam-workspace-grid">
        <article class="imis-exam-workspace-card"><h5>Overview</h5><p class="small-note">Functional shell with API integration. Use quick links for related live modules.</p></article>
        <article class="imis-exam-workspace-card"><h5>Actions</h5>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="assessment-factory">Assessment Factory</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="exam-entry">Mark Entry</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-exam-engine-module="analytics">Analytics</button>
        </article>
      </div>`;
    }
    return { title, inner };
  }

  async function wireWorkspace(formArea, mod) {
    const tab = mod.examTab;
    const cfg = WORKSPACE_CONFIG[tab];

    if (tab === "configuration") {
      const catalogEl = formArea.querySelector("#examConfigCatalog");
      if (catalogEl) {
        try {
          const payload = await apiGet(`/api/exam-engine/sessions${instQueryPrefix()}`);
          const sessions = payload.items || payload.catalog || [];
          const sessionGroups = sessions.reduce((acc, item) => {
            const g = item.group || "Other";
            if (!acc[g]) acc[g] = [];
            acc[g].push(item);
            return acc;
          }, {});
          catalogEl.innerHTML = `<p class="small-note">${fmtNum(sessions.length)} assessment session types configured.</p>
            ${Object.entries(sessionGroups).map(([group, items]) =>
              `<section><h5>${esc(group)}</h5><ul>${items.map((i) => `<li>${esc(i.label || i.id)}</li>`).join("")}</ul></section>`
            ).join("")}`;
        } catch (_) {
          catalogEl.innerHTML = `<p class="small-note">Session catalog unavailable — load demo data to populate.</p>`;
        }
      }
    }

    if (tab === "assessment-framework") {
      formArea.querySelector("#examFrameworkForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const payload = {
          cat_weight: Number(form.cat_weight?.value || 0),
          project_weight: Number(form.project_weight?.value || 0),
          end_term_weight: Number(form.end_term_weight?.value || 0),
          framework_name: String(form.framework_name?.value || "").trim()
        };
        try {
          await apiPost(`/api/exam-engine/demo-data${instQueryPrefix()}`, { tab: "assessment-framework", payload });
          examNotify("Assessment framework saved.", "success");
          const preview = formArea.querySelector("#examFrameworkPreview");
          if (preview) {
            preview.innerHTML = `<article class="imis-exam-workspace-card"><h5>${esc(payload.framework_name || "Framework")}</h5>
              <p>CAT ${payload.cat_weight}% · Project ${payload.project_weight}% · End Term ${payload.end_term_weight}%</p></article>`;
          }
        } catch (err) {
          examNotify(err.message || "Could not save framework.", "error");
        }
      });
    }

    if (tab === "settings") {
      formArea.querySelector("#examSettingsForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          await apiPost(`/api/exam-engine/context${instQueryPrefix()}`, {
            auto_publish: Boolean(form.auto_publish?.checked),
            parent_portal_sync: Boolean(form.parent_portal_sync?.checked),
            cbc_bands_enabled: Boolean(form.cbc_bands_enabled?.checked),
            archive_years: Number(form.archive_years?.value || 7)
          });
          examNotify("Settings saved.", "success");
        } catch (err) {
          examNotify(err.message || "Could not save settings.", "error");
        }
      });
    }

    if (tab === "dashboard-integration") {
      const logEl = formArea.querySelector("#examIntegrationLog");
      if (logEl) {
        try {
          const data = await apiGet(`/api/exam-engine/orchestration/log${instQueryPrefix()}`);
          const rows = (data.entries || data.log || []).slice(0, 8);
          logEl.innerHTML = rows.length
            ? `<ul>${rows.map((r) => `<li>${esc(r.action || r.event || r.type)} · ${esc(r.at || r.created_at || "")}</li>`).join("")}</ul>`
            : `<p class="small-note">No sync events yet — load demo data to simulate dashboard integration.</p>`;
        } catch (_) {
          logEl.textContent = "Integration log unavailable — load demo data.";
        }
      }
    }

    if (cfg?.weights) {
      formArea.querySelector("#examDepsForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const weights = {
          cat_1: Number(form.cat_1?.value || 0),
          cat_2: Number(form.cat_2?.value || 0),
          project: Number(form.project?.value || 0),
          end_term: Number(form.end_term?.value || 0)
        };
        try {
          const res = await apiPost(`/api/exam-engine/dependencies${instQueryPrefix()}`, { weights });
          formArea.querySelector("#depsResult").textContent = res.message || "Weights saved.";
          publishExamEvent("DEPENDENCIES_UPDATED", weights);
        } catch (err) {
          alert(err.message || "Could not save weights.");
        }
      });
    }

    if (tab === "promotion" || tab === "graduation") {
      const api = cfg.api;
      const listEl = formArea.querySelector("#decisionList");
      const loadList = async () => {
        try {
          const data = await apiGet(`${api}${instQueryPrefix()}`);
          const rows = data.decisions || data.records || [];
          listEl.innerHTML = rows.length
            ? `<table class="imis-exam-table"><thead><tr><th>Learner</th><th>Grade</th><th>Status</th><th>Remarks</th></tr></thead><tbody>${rows.map((r) =>
              `<tr><td>${esc(r.learner_name || r.learner_id)}</td><td>${esc(r.grade)}</td><td>${esc(r.decision || (r.eligible ? "Eligible" : "Not eligible"))}</td><td>${esc(r.remarks || "")}</td></tr>`
            ).join("")}</tbody></table>`
            : `<p class="small-note">No decisions recorded yet.</p>`;
        } catch (_) {
          listEl.innerHTML = `<p class="small-note">Could not load decisions.</p>`;
        }
      };
      await loadList();
      formArea.querySelector("#examDecisionForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const body = {
          grade: form.grade?.value || form.querySelector("[name=grade]")?.value,
          learner_id: form.learner_id?.value,
          remarks: form.remarks?.value
        };
        if (tab === "promotion") body.decision = form.decision?.value;
        else body.eligible = Boolean(form.eligible?.checked);
        try {
          await apiPost(`${api}${instQueryPrefix()}`, body);
          publishExamEvent(tab === "promotion" ? "PROMOTION_DECISION" : "GRADUATION_DECISION", body);
          await loadList();
          alert("Decision saved.");
        } catch (err) {
          alert(err.message || "Could not save decision.");
        }
      });
    }

    if (cfg?.postOnly && tab === "marketplace") {
      const listEl = formArea.querySelector("#marketplaceList");
      formArea.querySelector("#marketplaceForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const body = {
          title: form.title.value,
          learning_area: form.learning_area.value,
          grade: form.grade.value,
          price: Number(form.price.value || 0),
          share: Boolean(form.share?.checked)
        };
        try {
          const res = await apiPost(`/api/exam-engine/marketplace/list${instQueryPrefix()}`, body);
          listEl.innerHTML = (res.listings || []).map((l) =>
            `<article class="imis-exam-workspace-card"><h5>${esc(l.title)}</h5><p>${esc(l.grade)} · ${esc(l.learning_area)} · KES ${esc(l.price)}</p></article>`
          ).join("");
          publishExamEvent("MARKETPLACE_LISTED", body);
        } catch (err) {
          alert(err.message || "Could not list assessment.");
        }
      });
    }

    if (cfg?.cbt) {
      let activeSessionId = "";
      formArea.querySelector("#cbtModeSelect")?.addEventListener("change", (e) => {
        const hint = formArea.querySelector("#cbtSecureHint");
        if (hint) hint.hidden = e.target.value !== "secure-browser";
      });
      formArea.querySelector("#cbtStartForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const mode = form.mode.value;
        const token = String(localStorage.getItem("token") || "").trim();
        const headers = { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
        if (mode === "secure-browser") {
          headers["X-IMIS-Secure-Browser"] = "1";
        }
        try {
          const res = await fetch(`/api/exam-engine/cbt/sessions${instQueryPrefix()}`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              exam_id: Number(form.exam_id.value),
              learner_id: form.learner_id.value,
              mode,
              time_limit_minutes: Number(form.time_limit_minutes.value || 60)
            })
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body.error || res.statusText || "Could not start CBT session.");
          activeSessionId = body.session?.session_id || "";
          const panel = formArea.querySelector("#cbtSessionPanel");
          const meta = formArea.querySelector("#cbtSessionMeta");
          const lockdown = formArea.querySelector("#cbtLockdownFlags");
          const preview = formArea.querySelector("#cbtExamPreview");
          if (panel) panel.hidden = false;
          if (meta) {
            meta.textContent = `Session ${activeSessionId} · ${body.session?.mode || "cbt"} · ${body.session?.time_limit_minutes || 60} min`;
          }
          if (lockdown && body.session?.lockdown) {
            lockdown.textContent = `Lockdown active: ${JSON.stringify(body.session.lockdown_flags || {})}`;
          }
          if (preview) {
            const text = String(body.exam?.generated_exam_text || "").slice(0, 4000);
            preview.innerHTML = `<pre class="imis-exam-cbt-preview__text">${esc(text || "No exam content.")}</pre>`;
          }
          publishExamEvent("CBT_STARTED", { session_id: activeSessionId, exam_id: body.session?.exam_id, lockdown: body.session?.lockdown });
        } catch (err) {
          alert(err.message || "Could not start CBT session.");
        }
      });
      formArea.querySelector("#cbtSubmitBtn")?.addEventListener("click", async () => {
        if (!activeSessionId) return;
        const score = Number(formArea.querySelector("#cbtScore")?.value);
        try {
          await apiPost(`/api/exam-engine/cbt/sessions/${encodeURIComponent(activeSessionId)}/submit${instQueryPrefix()}`, {
            score: Number.isFinite(score) ? score : null,
            learner_id: formArea.querySelector('[name="learner_id"]')?.value
          });
          publishExamEvent("CBT_SUBMITTED", { session_id: activeSessionId, score });
          alert("CBT session submitted. Marks recorded when learner ID and score provided.");
        } catch (err) {
          alert(err.message || "Could not submit CBT session.");
        }
      });
    }

    if (cfg?.examIdField) {
      let loadedExamId = "";
      formArea.querySelector("#versionForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const examId = formArea.querySelector('[name="exam_id"]')?.value;
        if (!examId) return;
        loadedExamId = examId;
        try {
          const data = await apiGet(`/api/exam-engine/versions/${examId}${instQueryPrefix()}`);
          formArea.querySelector("#versionList").innerHTML = (data.versions || []).map((v) =>
            `<article class="imis-exam-workspace-card">
              <h5>v${esc(v.version)}</h5>
              <p>${esc(v.editor || "—")} · ${esc(v.changed_at || "")}</p>
              <p class="small-note">${esc(v.reason || "")}</p>
              <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-restore-version="${escAttr(v.version)}">Restore</button>
            </article>`
          ).join("") || `<p class="small-note">No versions found.</p>`;
          formArea.querySelectorAll("[data-restore-version]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const ver = btn.getAttribute("data-restore-version");
              if (!ver || !confirm(`Restore exam ${loadedExamId} to version ${ver}?`)) return;
              try {
                const res = await apiPost(
                  `/api/exam-engine/versions/${loadedExamId}/restore${instQueryPrefix()}`,
                  { version: ver }
                );
                publishExamEvent("EXAM_RESTORED", { exam_id: loadedExamId, version: ver });
                alert(res.message || "Version restored.");
              } catch (err) {
                alert(err.message || "Restore failed.");
              }
            });
          });
        } catch (err) {
          alert(err.message || "Could not load versions.");
        }
      });
    }

    if (cfg?.resultsWorkflow) {
      const listEl = formArea.querySelector("#resultsBatchList");
      const statusFilter =
        cfg.resultsWorkflow === "validate"
          ? "entered"
          : cfg.resultsWorkflow === "moderate"
            ? "validated"
            : cfg.resultsWorkflow === "verify"
              ? "moderated"
              : cfg.resultsWorkflow === "process"
                ? "verified"
                : null;
      const loadBatches = async () => {
        try {
          const q = statusFilter && !cfg.alsoRelease ? `&workflow_status=${encodeURIComponent(statusFilter)}` : "";
          const data = await apiGet(`/api/exam-engine/results/batches?days=30${instQuery()}${q}`);
          let batches = data.batches || [];
          if (cfg.alsoRelease) {
            batches = batches.filter((b) => ["verified", "processed"].includes(b.workflow_status));
          } else if (statusFilter) {
            batches = batches.filter((b) => b.workflow_status === statusFilter);
          }
          listEl.innerHTML = batches.length
            ? batches
                .map((b) => {
                  const action =
                    cfg.alsoRelease && b.workflow_status === "processed"
                      ? "release"
                      : cfg.resultsWorkflow !== "create" && b.workflow_status === statusFilter
                        ? cfg.resultsWorkflow
                        : "";
                  const actionLabel =
                    action === "release" ? "Release to parents" : cfg.stepLabel || cfg.resultsWorkflow;
                  return `<article class="imis-exam-workspace-card" data-batch-id="${escAttr(b.id)}">
                      <h5>${esc(b.title || `Batch #${b.id}`)}</h5>
                      <p class="small-note">${esc(b.workflow_status)} · ${fmtNum(b.marks_count)} marks · mean ${esc(b.mean_percentage ?? "—")}%</p>
                      ${action ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-batch-action="${escAttr(action)}">${esc(actionLabel)}</button>` : ""}
                      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-batch-view="${escAttr(b.id)}">View</button>
                    </article>`;
                })
                .join("")
            : `<p class="small-note">No batches at status '${statusFilter || "any"}'. Create one from Mark Entry or enter marks first.</p>`;
          listEl.querySelectorAll("[data-batch-action]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const card = btn.closest("[data-batch-id]");
              const batchId = card?.getAttribute("data-batch-id");
              const action = btn.getAttribute("data-batch-action");
              if (!batchId || !action) return;
              try {
                const res = await apiPost(
                  `/api/exam-engine/results/batches/${encodeURIComponent(batchId)}/${action}${instQueryPrefix()}`,
                  { remarks: `${cfg.title} — ${action}` }
                );
                publishExamEvent("RESULTS_BATCH_UPDATED", { batch_id: batchId, action, status: res.batch?.workflow_status });
                alert(res.message || `${action} complete.`);
                await loadBatches();
              } catch (err) {
                alert(err.message || `${action} blocked.`);
              }
            });
          });
          listEl.querySelectorAll("[data-batch-view]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const batchId = btn.getAttribute("data-batch-view");
              try {
                const data = await apiGet(`/api/exam-engine/results/batches/${encodeURIComponent(batchId)}${instQueryPrefix()}`);
                alert(
                  `Batch ${batchId}: ${data.batch?.workflow_status}\nMarks: ${(data.marks || []).length}\nEvents: ${(data.events || []).length}`
                );
              } catch (err) {
                alert(err.message || "Could not load batch.");
              }
            });
          });
        } catch (_) {
          listEl.innerHTML = `<p class="small-note">Could not load results batches.</p>`;
        }
      };
      await loadBatches();
      formArea.querySelector("#resultsBatchCreateForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          const res = await apiPost(`/api/exam-engine/results/batches${instQueryPrefix()}`, {
            grade: form.grade?.value,
            stream: form.stream?.value,
            subject: form.subject?.value,
            exam_type: form.exam_type?.value,
            term: form.term?.value,
            year: Number(form.year?.value || new Date().getFullYear())
          });
          publishExamEvent("RESULTS_BATCH_CREATED", res.batch || {});
          alert(res.message || "Batch created.");
          await loadBatches();
        } catch (err) {
          alert(err.message || "Could not create batch.");
        }
      });
    }

    if (cfg?.operations) {
      const pipeEl = formArea.querySelector("#examOpsPipeline");
      const pendEl = formArea.querySelector("#examOpsPending");
      try {
        const data = await apiGet(`/api/exam-engine/operations/overview${instQueryPrefix()}`);
        const pipe = data.pipeline || [];
        if (pipeEl) {
          pipeEl.innerHTML = pipe
            .map((p) => `<article class="imis-exam-workspace-card"><h5>${esc(p.stage)}</h5><p class="small-note">${fmtNum(p.count)} assessments</p></article>`)
            .join("");
        }
        if (pendEl) {
          pendEl.innerHTML = `<h5>Pending Actions</h5><ul>${(data.pending || [])
            .map((p) => `<li>${esc(p.label)}: <strong>${fmtNum(p.count)}</strong></li>`)
            .join("")}</ul>`;
        }
      } catch (_) {
        if (pipeEl) pipeEl.innerHTML = `<p class="small-note">Operations data unavailable.</p>`;
      }
    }

    if (cfg?.orchestration) {
      try {
        const data = await apiGet(`/api/exam-engine/orchestration/log${instQueryPrefix()}`);
        const list = formArea.querySelector("#examOrchList");
        if (list) {
          list.innerHTML = (data.events || [])
            .map((e) => `<li>${esc(e.action)} · ${esc(e.from_status)} → ${esc(e.to_status)} · ${esc(e.at || "")}</li>`)
            .join("") || `<li class="small-note">No orchestration events yet.</li>`;
        }
      } catch (_) { /* noop */ }
    }

    if (cfg?.approvalMatrix) {
      const loadMatrix = async () => {
        try {
          const data = await apiGet(`/api/exam-engine/approval-matrix${instQueryPrefix()}`);
          formArea.querySelector("#approvalMatrixList").innerHTML = (data.chains || [])
            .map((c) => `<article class="imis-exam-workspace-card"><h5>${esc(c.assessment_type)}</h5><p>${esc(c.chain)}</p></article>`)
            .join("") || `<p class="small-note">No chains configured.</p>`;
        } catch (_) { /* noop */ }
      };
      await loadMatrix();
      formArea.querySelector("#approvalMatrixForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          await apiPost(`/api/exam-engine/approval-matrix${instQueryPrefix()}`, {
            assessment_type: form.assessment_type.value,
            chain: form.chain.value
          });
          publishExamEvent("APPROVAL_MATRIX_UPDATED", {});
          await loadMatrix();
          alert("Approval chain saved.");
        } catch (err) {
          alert(err.message || "Save failed.");
        }
      });
    }

    if (cfg?.enterpriseSearch) {
      formArea.querySelector("#examSearchForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const q = e.target.q.value;
        try {
          const data = await apiGet(`/api/exam-engine/search?q=${encodeURIComponent(q)}${instQuery()}`);
          formArea.querySelector("#examSearchResults").innerHTML = (data.results || [])
            .map((r) => `<article class="imis-exam-workspace-card"><h5>${esc(r.type)}</h5><p>${esc(r.label)}</p><span class="small-note">${esc(r.ref || "")}</span></article>`)
            .join("") || `<p class="small-note">No results.</p>`;
        } catch (err) {
          alert(err.message || "Search failed.");
        }
      });
    }

    if (cfg?.dataQuality) {
      formArea.querySelector("#runDataQualityBtn")?.addEventListener("click", async () => {
        try {
          const data = await apiGet(`/api/exam-engine/data-quality/scan${instQueryPrefix()}`);
          formArea.querySelector("#examDataQuality").innerHTML = (data.issues || [])
            .map((i) => `<article class="imis-exam-workspace-card${i.severity === "high" ? " imis-exam-workspace-card--error" : ""}"><h5>${esc(i.code)}</h5><p>${esc(i.message)}</p></article>`)
            .join("") || `<p class="small-note">No data quality issues detected.</p>`;
        } catch (err) {
          alert(err.message || "Scan failed.");
        }
      });
    }

    if (cfg?.auditCommand) {
      try {
        const overview = await loadExamOverview();
        const list = formArea.querySelector("#examAuditCommandList");
        if (list) {
          list.innerHTML = (overview.recent_audit || [])
            .map((r) => `<li><strong>${esc(r.action)}</strong> · ${esc(r.entity_name)} · ${esc(r.created_at)}</li>`)
            .join("") || `<li class="small-note">No audit records.</li>`;
        }
      } catch (_) { /* noop */ }
    }

    if (cfg?.governance) {
      const gatePanel = formArea.querySelector("#workflowGatePanel");
      const ownershipEl = formArea.querySelector("#workflowOwnership");
      const fromSel = formArea.querySelector("#wfFromStatus");
      const toSel = formArea.querySelector("#wfToStatus");
      try {
        const catalog = await apiGet("/api/exam-engine/workflow/catalog");
        const statuses = catalog.assessment_statuses || [];
        if (fromSel) fromSel.innerHTML = statuses.map((s) => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("");
        if (toSel) toSel.innerHTML = statuses.map((s) => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("");
        const overview = await apiGet(`/api/exam-engine/overview?days=30${instQuery()}`);
        const gates = overview.workflow?.gate_snapshot || [];
        if (gatePanel) {
          gatePanel.innerHTML = gates.map((g) =>
            `<article class="imis-exam-workspace-card imis-exam-gate-card${g.allowed ? " is-open" : " is-blocked"}">
              <h5>${esc(g.label || g.gate_id)}</h5>
              <p class="small-note">${g.allowed ? "Gate open" : `Blocked: ${(g.blocked_reasons || []).join("; ")}`}</p>
              <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-validate-gate="${escAttr(g.gate_id)}">Re-validate</button>
            </article>`
          ).join("");
        }
        if (ownershipEl && catalog.ownership_matrix) {
          ownershipEl.innerHTML = Object.entries(catalog.ownership_matrix).map(([, row]) =>
            `<article class="imis-exam-workspace-card"><h5>${esc(row.label)}</h5><p class="small-note">${esc((row.actions || []).join(" · "))}</p></article>`
          ).join("");
        }
        gatePanel?.querySelectorAll("[data-validate-gate]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const gateId = btn.getAttribute("data-validate-gate");
            try {
              const res = await apiPost(`/api/exam-engine/workflow/validate-gate${instQueryPrefix()}`, { gate_id: gateId });
              alert(res.allowed ? `${gateId}: OPEN` : `${gateId}: BLOCKED — ${(res.blocked_reasons || []).join("; ")}`);
            } catch (err) {
              alert(err.message || "Validation failed.");
            }
          });
        });
      } catch (_) {
        if (gatePanel) gatePanel.innerHTML = `<p class="small-note">Could not load workflow catalog.</p>`;
      }
      formArea.querySelector("#workflowTransitionForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          const res = await apiPost(`/api/exam-engine/workflow/transition${instQueryPrefix()}`, {
            assessment_id: form.assessment_id.value,
            from_status: form.from_status.value,
            to_status: form.to_status.value,
            reason: form.reason.value
          });
          publishExamEvent("WORKFLOW_TRANSITION", res.record || {});
          alert(res.message || "Transition recorded.");
        } catch (err) {
          alert(err.message || "Transition blocked.");
        }
      });
    }

    if (cfg?.countyRollup) {
      formArea.querySelector("#loadCountyRollupBtn")?.addEventListener("click", async () => {
        const county = formArea.querySelector("#countyFilterInput")?.value || "";
        const q = county ? `?county=${encodeURIComponent(county)}` : "";
        try {
          const data = await apiGet(`/api/exam-engine/analytics/county-rollup${q}`);
          const el = formArea.querySelector("#countyRollupResults");
          el.innerHTML = (data.counties || [])
            .map((c) => `<article class="imis-exam-workspace-card"><h5>${esc(c.county)}</h5>
              <p class="small-note">${fmtNum(c.institutions)} institutions · ${fmtNum(c.learners)} learners · ${fmtNum(c.marks_records)} marks</p>
              <p class="small-note">Mean ${esc(c.mean_percentage ?? "—")}%</p></article>`)
            .join("") || `<p class="small-note">No county data found.</p>`;
        } catch (err) {
          alert(err.message || "Could not load county rollup.");
        }
      });
    }

    if (cfg?.nationalRollup) {
      formArea.querySelector("#loadNationalRollupBtn")?.addEventListener("click", async () => {
        try {
          const data = await apiGet("/api/exam-engine/analytics/national-rollup");
          const el = formArea.querySelector("#nationalRollupResults");
          const t = data.totals || {};
          el.innerHTML = `<article class="imis-exam-workspace-card"><h5>National totals</h5>
            <p class="small-note">${fmtNum(t.institutions)} institutions · ${fmtNum(t.learners)} learners · mean ${esc(t.mean_percentage ?? "—")}%</p></article>
            ${(data.by_county || []).map((c) => `<article class="imis-exam-workspace-card"><h5>${esc(c.county)}</h5>
              <p class="small-note">${fmtNum(c.institutions)} institutions · mean ${esc(c.mean_percentage ?? "—")}%</p></article>`).join("")}`;
        } catch (err) {
          alert(err.message || "Could not load national rollup.");
        }
      });
    }

    if (cfg?.questionModeration) {
      const loadEvents = async (questionId) => {
        const qParts = [];
        if (instQueryPrefix()) qParts.push(instQueryPrefix().slice(1));
        if (questionId) qParts.push(`question_id=${encodeURIComponent(questionId)}`);
        const q = qParts.length ? `?${qParts.join("&")}` : "";
        try {
          const data = await apiGet(`/api/exam-engine/question-moderation/events${q}`);
          formArea.querySelector("#questionModerationEvents").innerHTML = (data.events || [])
            .map((ev) => `<article class="imis-exam-workspace-card"><h5>${esc(ev.action)}</h5>
              <p class="small-note">Q#${esc(ev.question_id)} · ${esc(ev.from_status)} → ${esc(ev.to_status)} · ${esc(ev.created_at || "")}</p>
              <p class="small-note">${esc(ev.remarks || "")}</p></article>`)
            .join("") || `<p class="small-note">No moderation events yet.</p>`;
        } catch (_) { /* noop */ }
      };
      formArea.querySelector("#questionModerationForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const action = form.action.value;
        const questionId = Number(form.question_id.value);
        try {
          const res = await apiPost(`/api/exam-engine/question-moderation/${encodeURIComponent(action)}${instQueryPrefix()}`, {
            question_id: questionId,
            remarks: form.remarks.value
          });
          publishExamEvent("QUESTION_MODERATED", { question_id: questionId, action, status: res.to_status });
          alert(res.message || "Moderation action complete.");
          await loadEvents(questionId);
        } catch (err) {
          alert(err.message || "Moderation action failed.");
        }
      });
    }

    if (cfg?.evidence) {
      const listEl = formArea.querySelector("#competencyEvidenceList");
      const loadEvidence = async () => {
        try {
          const data = await apiGet(`/api/exam-engine/competency-evidence${instQueryPrefix()}`);
          listEl.innerHTML = (data.uploads || [])
            .map((u) => `<article class="imis-exam-workspace-card"><h5>${esc(u.competency_id)}</h5>
              <p class="small-note">Learner ${esc(u.learner_id)} · ${esc(u.status)} · ${esc(u.created_at || "")}</p>
              <p class="small-note">${esc(u.file_path || "")}</p></article>`)
            .join("") || `<p class="small-note">No evidence uploads yet.</p>`;
        } catch (_) {
          listEl.innerHTML = `<p class="small-note">Could not load evidence list.</p>`;
        }
      };
      await loadEvidence();
      formArea.querySelector("#competencyEvidenceForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const fd = new FormData();
        fd.append("learner_id", form.learner_id.value);
        fd.append("competency_id", form.competency_id.value);
        fd.append("file", form.file.files[0]);
        try {
          await apiPostForm("/api/exam-engine/competency-evidence/upload", fd);
          publishExamEvent("COMPETENCY_EVIDENCE_UPLOADED", { learner_id: form.learner_id.value });
          form.reset();
          await loadEvidence();
          alert("Evidence uploaded.");
        } catch (err) {
          alert(err.message || "Upload failed.");
        }
      });
    }

    if (cfg?.printMgmt) {
      const listEl = formArea.querySelector("#printJobList");
      const loadJobs = async () => {
        try {
          const data = await apiGet(`/api/exam-engine/print-jobs${instQueryPrefix()}`);
          listEl.innerHTML = (data.jobs || [])
            .map((j) => `<article class="imis-exam-workspace-card" data-job-id="${escAttr(j.id)}">
              <h5>${esc(j.job_type)} #${esc(j.id)}</h5>
              <p class="small-note">${esc(j.status)} · ${esc(j.created_at || "")}</p>
              ${j.status === "queued" ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-print-job-process="${escAttr(j.id)}">Mark processing</button>` : ""}
              ${j.status === "processing" ? `<button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-print-job-complete="${escAttr(j.id)}">Mark completed</button>` : ""}
            </article>`)
            .join("") || `<p class="small-note">No print jobs queued.</p>`;
          listEl.querySelectorAll("[data-print-job-process]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const jobId = btn.getAttribute("data-print-job-process");
              try {
                await apiPatch(`/api/exam-engine/print-jobs/${encodeURIComponent(jobId)}${instQueryPrefix()}`, { status: "processing" });
                await loadJobs();
              } catch (err) {
                alert(err.message || "Update failed.");
              }
            });
          });
          listEl.querySelectorAll("[data-print-job-complete]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const jobId = btn.getAttribute("data-print-job-complete");
              try {
                await apiPatch(`/api/exam-engine/print-jobs/${encodeURIComponent(jobId)}${instQueryPrefix()}`, { status: "completed" });
                await loadJobs();
              } catch (err) {
                alert(err.message || "Update failed.");
              }
            });
          });
        } catch (_) {
          listEl.innerHTML = `<p class="small-note">Could not load print jobs.</p>`;
        }
      };
      await loadJobs();
      formArea.querySelector("#printJobForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          await apiPost(`/api/exam-engine/print-jobs${instQueryPrefix()}`, {
            job_type: form.job_type.value,
            payload: { title: form.title.value }
          });
          publishExamEvent("PRINT_JOB_QUEUED", { job_type: form.job_type.value });
          form.reset();
          await loadJobs();
          alert("Print job queued.");
        } catch (err) {
          alert(err.message || "Could not queue print job.");
        }
      });
    }

    if (cfg?.viewer) {
      const list = formArea.querySelector("#examEventLogList");
      const append = (ev) => {
        const li = document.createElement("li");
        li.textContent = `${ev.type} · ${ev.at}`;
        list?.prepend(li);
      };
      subscribeExamEvent("*", append);
      formArea.querySelector("#examEventTestBtn")?.addEventListener("click", () => {
        publishExamEvent("TEST_EVENT", { source: "event-bus-viewer" });
      });
    }

    formArea.querySelectorAll("[data-ws-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        publishExamEvent("WORKSPACE_ACTION", { check: btn.dataset.wsCheck, module: tab });
        alert(`Validation queued: ${btn.dataset.wsCheck}`);
      });
    });
  }

  async function renderOutcomeEngineWorkspace() {
    activeExamTab = "outcome-engine";
    wireContextRefresh();
    let levels = {};
    let specialCodes = {};
    try {
      const payload = await apiGet(`/api/exam-engine/achievement-levels${instQueryPrefix()}`);
      levels = payload.levels || {};
      specialCodes = payload.special_codes || {};
    } catch (_) { /* defaults */ }
    const mod = registryModule("outcome-engine") || { id: "exam-outcome-engine", examTab: "outcome-engine", label: "Achievement Level Engine", group: "Core" };
    const inner = `${renderAchievementLevelForm(levels, specialCodes)}${renderAuditTrailSection([])}`;
    const CATALOG = global.IMIS_EXAM_WORKSPACE_CATALOG;
    const SHELL = global.IMIS_EXAM_WORKSPACE_SHELL;
    const overview = await loadExamOverview();
    const spec = CATALOG?.getSpec ? CATALOG.getSpec("outcome-engine", REG()) : { title: mod.label, sections: [], role: "", filters: [], actions: [], archive: {} };
    const refresh = () => renderOutcomeEngineWorkspace();
    const formArea = mountExamOsShell(mod, SHELL?.renderShell ? SHELL.renderShell(spec, { overview, mainHtml: inner }) : inner);
    SHELL?.wireShell?.(formArea, spec, buildWorkspaceShellHooks(mod, spec, refresh));
    formArea.querySelector("#examEngineOutcomeForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      const bands = ["EE", "ME", "AE", "BE", "EM"];
      const payload = { levels: {}, special_codes: {} };
      bands.forEach((code) => {
        payload.levels[code] = {
          min: Number(form.elements[`${code}_min`]?.value || 0),
          max: Number(form.elements[`${code}_max`]?.value || 0),
          label: String(form.elements[`${code}_label`]?.value || "").trim(),
          description: String(form.elements[`${code}_description`]?.value || "").trim()
        };
      });
      SPECIAL_CODES.forEach((code) => {
        payload.special_codes[code] = {
          label: String(form.elements[`special_${code}_label`]?.value || "").trim(),
          description: String(form.elements[`special_${code}_description`]?.value || "").trim(),
          countable: Boolean(form.elements[`special_${code}_countable`]?.checked)
        };
      });
      try {
        await apiPut(`/api/exam-engine/achievement-levels${instQueryPrefix()}`, payload);
        publishExamEvent("ACHIEVEMENT_LEVELS_UPDATED", payload);
        alert("Achievement levels saved.");
      } catch (err) {
        alert(err.message || "Could not save achievement levels.");
      }
    });
    if (typeof global.resetDataTable === "function") global.resetDataTable("Achievement Level Engine loaded.");
    return formArea;
  }

  function getPhaseModule(tab) {
    if (global.IMIS_EXAM_PLANNING_CURRICULUM?.hasTab?.(tab)) return global.IMIS_EXAM_PLANNING_CURRICULUM;
    if (global.IMIS_EXAM_PLANNING_CURRICULUM_DB?.hasTab?.(tab)) return global.IMIS_EXAM_PLANNING_CURRICULUM_DB;
    if (global.IMIS_EXAM_WORKFLOW?.hasTab?.(tab)) return global.IMIS_EXAM_WORKFLOW;
    if (global.IMIS_EXAM_REGISTRATION?.hasTab?.(tab)) return global.IMIS_EXAM_REGISTRATION;
    if (global.IMIS_EXAM_CREATION_HUB?.hasTab?.(tab)) return global.IMIS_EXAM_CREATION_HUB;
    const mods = [
      global.IMIS_EXAM_PLANNING,
      global.IMIS_EXAM_MARKING,
      global.IMIS_EXAM_CREATION_EXTENDED,
      global.IMIS_EXAM_RESULTS,
      global.IMIS_EXAM_CBC,
      global.IMIS_EXAM_ANALYTICS,
      global.IMIS_EXAM_AI,
      global.IMIS_EXAM_COMM,
      global.IMIS_EXAM_ARCHIVES
    ];
    return mods.find((m) => m?.hasTab?.(tab));
  }

  function buildRoleSpecificMainHtml(mod, spec, sectionIdx = 0) {
    const tab = mod.examTab;
    let phase = getPhaseModule(tab);
    if (!phase && WORKFLOW_STANDALONE_TABS.has(tab) && global.IMIS_EXAM_WORKFLOW) {
      phase = global.IMIS_EXAM_WORKFLOW;
    }
    if (phase?.render) {
      return `<div class="imis-exam-phase-module" data-phase-tab="${tab}">${phase.render(tab)}</div>`;
    }
    if (WORKFLOW_STANDALONE_TABS.has(tab)) {
      return `<div class="imis-exam-phase-module" data-phase-tab="${tab}"><p class="ex-wf-loading"><i class="fa fa-spinner fa-spin"></i> Loading examination workflow…</p></div>`;
    }
    const modSpec = getModuleSpec(mod);
    const RENDER = global.IMIS_EXAM_MODULE_RENDERER;
    if (modSpec && RENDER?.renderModuleWorkspace) {
      return RENDER.renderModuleWorkspace(modSpec, sectionIdx);
    }
    const { inner } = workspaceBody(mod);
    return inner;
  }

  function mergeSpecWithCatalog(mod, catalogSpec) {
    const modSpec = getModuleSpec(mod);
    if (!modSpec) return catalogSpec;
    return {
      ...catalogSpec,
      role: modSpec.purpose || catalogSpec.role,
      sections: modSpec.sections || catalogSpec.sections,
      moduleSpec: modSpec,
      productionTab: modSpec.productionTab,
      openLegacyPrimary: modSpec.openLegacyPrimary,
      archetype: modSpec.archetype,
      flows: modSpec.flows
    };
  }

  const PHASE_STANDALONE_TABS = new Set(["exam-planning-curriculum", "exam-planning-curriculum-database"]);

  /** Workflow tabs that must bypass enterprise filter shell even if IMIS_EXAM_WORKFLOW is late-loading. */
  const WORKFLOW_STANDALONE_TABS = new Set([
    "assessment-mapping",
    "batch-number-database", "exam-timetabling", "exam-ai-auto-timetable", "timetabling-database", "room-seating", "room-seating-database",
    "exam-marking-authorization", "mark-exam-auth-database", "marking-auth-database",
    "exam-entry-authorization", "entry-auth-database",
    "exam-registration", "session-setup-database",
    "exam-learners-registration", "exam-nominal-roll",
    "question-bank-database", "answer-sheet-bank",
    "ai-exam-generator",
    "marking-scheme", "exam-paper-design", "exam-paper-design-biodata",
    "exam-malpractice", "exam-entry", "moderation", "verification",
    "batch-status",
    "merit-list", "final-merit-list", "transcripts"
  ]);

  function shouldRenderStandalonePhase(mod) {
    const tab = String(mod?.examTab || "").trim();
    if (!tab) return false;
    if (PHASE_STANDALONE_TABS.has(tab)) return true;
    if (WORKFLOW_STANDALONE_TABS.has(tab)) return true;
    return Boolean(global.IMIS_EXAM_WORKFLOW?.hasTab?.(tab));
  }

  function resolveStandalonePhase(tab) {
    const key = normalizeTab(tab);
    if (!shouldRenderStandalonePhase({ examTab: key })) return null;
    return getPhaseModule(key) || (WORKFLOW_STANDALONE_TABS.has(key) ? global.IMIS_EXAM_WORKFLOW : null);
  }

  async function renderPhaseStandaloneWorkspace(mod, options = {}) {
    activeExamTab = mod.examTab;
    wireContextRefresh();
    const mainHtml = buildRoleSpecificMainHtml(mod, {}, 0);
    const formArea = mountExamOsShell(
      mod,
      `<div class="imis-exam-phase-standalone imis-exam-phase-standalone--${escAttr(mod.examTab)} imis-exam-phase-standalone--workflow" id="examOsMainBody">${mainHtml}</div>`
    );
    if (typeof global.resetDataTable === "function" && !PHASE_STANDALONE_TABS.has(mod.examTab)) {
      global.resetDataTable(`${mod.label} loaded.`);
    }
    const refresh = async () => { await renderPhaseStandaloneWorkspace(mod, options); };
    const modRoot = formArea.querySelector(".imis-exam-phase-standalone") || formArea;
    await wireRoleSpecificModule(modRoot, mod, {}, refresh, options);
    return formArea;
  }

  async function renderEnterpriseOsWorkspace(mod, options = {}) {
    if (shouldRenderStandalonePhase(mod)) {
      return renderPhaseStandaloneWorkspace(mod, options);
    }
    activeExamTab = mod.examTab;
    wireContextRefresh();
    const CATALOG = global.IMIS_EXAM_WORKSPACE_CATALOG;
    const SHELL = global.IMIS_EXAM_WORKSPACE_SHELL;
    const overview = await loadExamOverview();
    let spec = CATALOG?.getSpec ? CATALOG.getSpec(mod.examTab, REG()) : { title: mod.label, examTab: mod.examTab, sections: [], role: "", filters: [], actions: [], archive: {} };
    spec = mergeSpecWithCatalog(mod, spec);
    if (overview.kpis) spec.kpis = CATALOG?.defaultKpis ? CATALOG.defaultKpis(mod, overview) : spec.kpis;

    const mainHtml = buildRoleSpecificMainHtml(mod, spec, 0);
    const shellHtml = SHELL?.renderShell
      ? SHELL.renderShell(spec, { overview, mainHtml, sectionIdx: 0 })
      : `<div class="imis-platform-hub">${mainHtml}</div>`;

    const formArea = mountExamOsShell(mod, shellHtml);
    if (typeof global.resetDataTable === "function") global.resetDataTable(`${mod.label} enterprise workspace loaded.`);

    const refresh = async () => { await renderEnterpriseOsWorkspace(mod, options); };
    const shellHooks = {
      ...buildWorkspaceShellHooks(mod, spec, refresh),
      onSectionChange: (idx, body) => {
        if (!body) return;
        body.innerHTML = buildRoleSpecificMainHtml(mod, spec, idx);
        wireRoleSpecificModule(body, mod, spec, refresh, options);
      },
      wireCbcCascade: (root) => wireCbcCascadeBar(root)
    };
    SHELL?.wireShell?.(formArea, spec, shellHooks);

    const modRoot = formArea.querySelector("#examOsMainBody");
    if (modRoot) wireRoleSpecificModule(modRoot, mod, spec, refresh, options);

    if (global.IMIS_EXAM_ENTERPRISE_LAYER?.wireModuleEnterprise) {
      global.IMIS_EXAM_ENTERPRISE_LAYER.wireModuleEnterprise(formArea, getModuleSpec(mod));
    }

    await wireWorkspace(formArea, mod);

    const HUB = global.IMIS_EXAM_WORKSPACE_HUB;
    if (HUB?.injectHubIntoWorkspace && !getPhaseModule(mod.examTab)) {
      HUB.injectHubIntoWorkspace(formArea, mod, options);
    }

    return formArea;
  }

  function wireRoleSpecificModule(root, mod, spec, refresh, wireOpts = {}) {
    const tab = mod.examTab;
    let phase = getPhaseModule(tab);
    if (!phase && WORKFLOW_STANDALONE_TABS.has(tab)) {
      phase = global.IMIS_EXAM_WORKFLOW;
    }
    if (phase?.wire) {
      const host = root.querySelector(".imis-exam-phase-module") || root;
      const wired = phase.wire(host, tab, wireOpts);
      if (wired && typeof wired.then === "function") {
        return wired;
      }
      return;
    }
    if (WORKFLOW_STANDALONE_TABS.has(tab) && !global.IMIS_EXAM_WORKFLOW) {
      const host = root.querySelector(".imis-exam-phase-module") || root;
      let tries = 0;
      const poll = () => {
        if (global.IMIS_EXAM_WORKFLOW?.wire) {
          host.innerHTML = global.IMIS_EXAM_WORKFLOW.render(tab);
          const w = global.IMIS_EXAM_WORKFLOW.wire(host, tab, wireOpts);
          if (w && typeof w.then === "function") return w;
          return;
        }
        if (++tries < 50) setTimeout(poll, 80);
        else if (host.querySelector(".ex-wf-loading")) {
          host.innerHTML = `<p class="form-notice error">Workflow module failed to load. Hard refresh (Ctrl+F5) or check the browser console for errors.</p>`;
        }
      };
      poll();
      return;
    }
    const modSpec = getModuleSpec(mod);
    const RENDER = global.IMIS_EXAM_MODULE_RENDERER;
    if (RENDER?.wireModuleRenderer && modSpec) {
      RENDER.wireModuleRenderer(root, modSpec, {
        onOpenProduction: () => {
          const tab = modSpec.productionTab || resolveLegacyTab(mod);
          if (tab) void openLegacyExamTab({ ...mod, legacyTab: tab, handler: "legacy" });
        },
        onRunWorkflow: () => {
          const cfg = WORKSPACE_CONFIG[mod.examTab];
          if (cfg?.resultsWorkflow) publishExamEvent("WORKFLOW_STEP_REQUESTED", { step: cfg.resultsWorkflow, module: mod.examTab });
        }
      });
    }
    if (modSpec?.cbcCascade) {
      wireCbcCascadeBar(root.closest(".imis-exam-os") || root);
    }
  }

  async function renderWorkspace(mod) {
    return renderEnterpriseOsWorkspace(mod);
  }

  async function routeSubmodule(tab, options = {}) {
    global.IMIS_EXAM_WORKSPACE_REGISTRY?.refreshModuleTabs?.();
    const key = normalizeTab(tab);
    const standalonePhase = !options._skipPhase ? resolveStandalonePhase(key) : null;
    if (standalonePhase) {
      const mod = registryModule(key) || { examTab: key, label: key, handler: "workspace" };
      await renderPhaseStandaloneWorkspace(mod, options);
      return { handled: true, phase: true, standalone: true };
    }
    const phase = getPhaseModule(key);
    if (phase && !options._skipPhase) {
      const mod = registryModule(key) || { examTab: key, label: key, handler: "workspace" };
      await renderEnterpriseOsWorkspace(mod, options);
      return { handled: true, phase: true };
    }
    const legacyPrimary = LEGACY_PRIMARY_ROUTE[key];
    if (legacyPrimary && !options._skipLegacy) {
      const legacyMod = registryModule(key) || { examTab: key, label: key, handler: "legacy" };
      return openLegacyExamTab({ ...legacyMod, legacyTab: legacyPrimary, handler: "legacy" }, options);
    }
    const mod = registryModule(key);

    if (mod?.handler === "external" && mod.externalModule) {
      const embedCfg = EXTERNAL_EMBED_MAP[key];
      if (embedCfg) {
        await renderExternalSubmoduleEmbed(mod, embedCfg, options);
        return { handled: true };
      }
      if (typeof global.openModule === "function") {
        await global.openModule(mod.externalModule, {
          ...options,
          examTab: key,
          scope: "exam-engine",
          moduleReturn: key,
          academicContext: exportAcademicContext()
        });
      }
      return { handled: true };
    }

    if (key === "exam-registration" || key === "exam-nominal-roll") {
      const regMod = registryModule(key) || { examTab: key, label: key, handler: "workspace" };
      await renderPhaseStandaloneWorkspace(regMod, options);
      return { handled: true };
    }

    const CREATION_HUB_TABS = global.IMIS_EXAM_CREATION_HUB?.HUB_SECTIONS;
    if (CREATION_HUB_TABS?.has?.(key)) {
      const mod = registryModule(key) || { examTab: key, label: key, handler: "workspace" };
      await renderEnterpriseOsWorkspace(mod, options);
      return { handled: true };
    }

    if (shouldAutoOpenProduction(mod)) {
      const check = validateBeforeAction(mod, "open", options);
      if (!check.valid && !options._forceOpen) {
        publishExamEvent("DEPENDENCY_VALIDATION_FAILED", { module: key, missing: check.missing });
      }
      return openLegacyExamTab(mod, options);
    }

    if (mod?.handler === "legacy") {
      return openLegacyExamTab(mod, options);
    }

    if (mod?.handler === "factory" || key === "assessment-factory") {
      if (global.IMIS_EXAM_CREATION_HUB?.hasTab?.("assessment-factory")) {
        const hubMod = registryModule(key) || { examTab: key, label: "Assessment Factory", handler: "workspace" };
        await renderEnterpriseOsWorkspace(hubMod, options);
        return { handled: true };
      }
      await renderAssessmentFactory(options);
      return { handled: true };
    }

    if (!key || key === "__empty__" || key === "exam-empty") {
      await renderExamModuleEmptyState(options);
      return { handled: true };
    }

    if (key === "dashboard") {
      if (options.forceDashboard) {
        await renderExamEngineDashboard(options);
      } else {
        await renderExamModuleEmptyState(options);
      }
      return { handled: true };
    }

    if (["outcome-engine", "cbc-competency-dashboard", "examination-analytics-dashboard", "assessment-analytics-dashboard", "exam-command-center"].includes(key)) {
      await renderRev305Dashboard(key, options);
      return { handled: true };
    }

    if (key === "assessment-intelligence-centre") {
      const mod = registryModule(key) || { examTab: key, label: "Assessment Intelligence Centre", handler: "workspace" };
      activeExamTab = key;
      wireContextRefresh();
      const host = document.createElement("div");
      host.id = "assessmentIntelligenceHost";
      const formArea = mountExamOsShell(mod, host.outerHTML);
      const slot = formArea.querySelector("#assessmentIntelligenceHost") || formArea;
      if (global.IMIS_ASSESSMENT_INTELLIGENCE_CENTRE?.render) {
        await global.IMIS_ASSESSMENT_INTELLIGENCE_CENTRE.render(slot);
      } else {
        slot.innerHTML = `<p class="small-note">Assessment Intelligence Centre script not loaded. Hard refresh (Ctrl+Shift+R).</p>`;
      }
      wireShell(formArea);
      return { handled: true };
    }

    if (mod) {
      await renderEnterpriseOsWorkspace(mod, options);
      return { handled: true };
    }

    await renderExamModuleEmptyState(options);
    return { handled: true };
  }

  global.IMIS_EXAM_EVENT_BUS = {
    publish: publishExamEvent,
    subscribe: subscribeExamEvent
  };

  global.IMIS_EXAM_ENGINE = {
    version: "rev404-restore",
    shouldRenderStandalonePhase,
    resolveStandalonePhase,
    WORKFLOW_STANDALONE_TABS,
    validateBeforeAction,
    renderExamModuleEmptyState,
    renderExamEngineDashboard,
    renderRev305Dashboard,
    renderAssessmentFactory,
    renderOutcomeEngineShell,
    renderOutcomeEngineWorkspace,
    renderConfigurationShell,
    renderWizardShell,
    renderAuditTrailSection,
    renderWorkspace,
    renderEnterpriseOsWorkspace,
    routeSubmodule,
    getPhaseModule,
    openLegacyExamTab,
    handleWorkspaceToolbarAction,
    refreshActiveExamModule,
    seedExamSubmoduleDemo,
    publishExamEvent,
    subscribeExamEvent,
    wireCbcCascadeBar,
    WIZARD_STEPS,
    ACHIEVEMENT_COLORS,
    get wiredLegacyTabs() { return wiredLegacyTabs(); },
    WIRED_LEGACY_TABS: wiredLegacyTabs()
  };
})(typeof window !== "undefined" ? window : globalThis);
