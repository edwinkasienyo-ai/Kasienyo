/**
 * IMIS Assessment & Academic — embed legacy Examination & Assessment workflow tabs
 * without navigating away from the AA module (avoids dashboard reload / merit-row storm).
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;

  function syncInstitutionScope(options = {}) {
    const instId = global.IMIS_AA_INST_SCOPE?.resolveInstId?.(options) || 0;
    if (instId) {
      global.dashboardSummaryInstitutionId = Number(instId);
      global.dashboardInstitutionOverride = Number(instId);
    }
    return instId;
  }

  async function ensureLegacyExamDeps() {
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    const loader = global.IMIS_MODULE_LOADER;
    if (loader?.ensureExamScriptsLoaded) await loader.ensureExamScriptsLoaded();
    if (AA()?.ensureCsrfToken) await AA().ensureCsrfToken();
  }

  function resolvePhaseModule(tab) {
    const key = String(tab || "").trim();
    if (global.IMIS_EXAM_PLANNING_CURRICULUM?.hasTab?.(key)) return global.IMIS_EXAM_PLANNING_CURRICULUM;
    if (global.IMIS_EXAM_PLANNING_CURRICULUM_DB?.hasTab?.(key)) return global.IMIS_EXAM_PLANNING_CURRICULUM_DB;
    if (global.IMIS_EXAM_WORKFLOW?.hasTab?.(key)) return global.IMIS_EXAM_WORKFLOW;
    if (global.IMIS_EXAM_REGISTRATION?.hasTab?.(key)) return global.IMIS_EXAM_REGISTRATION;
    if (global.IMIS_EXAM_CREATION_HUB?.hasTab?.(key)) return global.IMIS_EXAM_CREATION_HUB;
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
    return mods.find((m) => m?.hasTab?.(key)) || null;
  }

  async function renderAndWireTab(host, examTab, wireOpts = {}) {
    const tab = String(examTab || "").trim();
    const phase = resolvePhaseModule(tab);
    if (phase?.render) {
      host.innerHTML = `<div class="imis-exam-phase-module aa-legacy-workflow-host" data-phase-tab="${tab}">${phase.render(tab)}</div>`;
      const phaseHost = host.querySelector(".imis-exam-phase-module") || host;
      if (phase.wire) await Promise.resolve(phase.wire(phaseHost, tab, wireOpts));
      return;
    }
    const WF = global.IMIS_EXAM_WORKFLOW;
    if (!WF?.render) throw new Error("Exam workflow scripts not available. Hard refresh (Ctrl+Shift+R).");
    host.innerHTML = WF.render(tab);
    if (WF.wire) await Promise.resolve(WF.wire(host, tab, wireOpts));
  }

  async function mountLegacyWorkflowTab(container, examTab, options = {}, meta = {}) {
    if (!container) return;
    const tab = String(examTab || "").trim();
    const marksEntryTabs = new Set([
      "exam-entry",
      "emergency-marks-entry",
      "entry-trail",
      "generate-zonal-script",
      "bulk-marks-upload"
    ]);
    const planningClearedTabs = new Set([
      "exam-timetabling",
      "timetabling-database",
      "exam-entry-authorization",
      "entry-auth-database"
    ]);
    if (planningClearedTabs.has(tab) && (meta.embedMode === "section-only" || options.planningFresh === true)) {
      if (!global.IMIS_AA_REDESIGN_SHELL?.mountRedesignShell) {
        await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=611-aa-planning-perf");
      }
      const planningTitles = {
        "exam-timetabling": "Timetabling",
        "timetabling-database": "Marking Timetable",
        "exam-entry-authorization": "Entry Authorization",
        "entry-auth-database": "Entry Auth Database"
      };
      return global.IMIS_AA_REDESIGN_SHELL.mountRedesignShell(container, options, {
        title: meta.title || planningTitles[tab] || tab,
        description: meta.description || "",
        note:
          "Legacy timetable and entry-authorization data has been cleared. New codes and instructions will be configured here in the next release."
      });
    }
    if (marksEntryTabs.has(tab)) {
      if (!global.IMIS_AA_REDESIGN_SHELL?.mountRedesignShell) {
        await AA().loadScript("/js/modules/assessment-academic/aa-redesign-shell.js?v=aa-v14");
      }
      const titles = {
        "exam-entry": "Marks Entry",
        "emergency-marks-entry": "Emergency Marks Entry",
        "entry-trail": "Entry Trail",
        "generate-zonal-script": "Generate Zonal Script",
        "bulk-marks-upload": "Bulk Marks Upload"
      };
      return global.IMIS_AA_REDESIGN_SHELL.mountRedesignShell(container, options, {
        title: meta.title || titles[tab] || tab,
        description: meta.description || "",
        note: "Legacy marks entry UI has been cleared for redesign. Hard-refresh if you still see old content."
      });
    }
    syncInstitutionScope(options);

    if (!global.IMIS_AA_INST_SCOPE && AA()?.loadScript) {
      await AA().loadScript("/js/modules/assessment-academic/aa-institution-scope.js?v=584-aa-amendments");
    }

    const title = meta.title || examTab;
    const desc = meta.description || "";
    const hideOuterHeader = meta.embedMode === "batch-generation-only" || meta.embedMode === "section-only";
    container.innerHTML = hideOuterHeader
      ? `<div class="aa-legacy-workflow-wrap" data-aa-legacy-wrap>
          <div data-aa-legacy-wf-host class="imis-exam-phase-module aa-legacy-workflow-host"></div>
        </div>`
      : `<div class="aa-legacy-workflow-wrap submodule-section-gold">
        ${title ? `<div class="module-header-card"><h3>${AA().escapeHtml(title)}</h3>${desc ? `<p class="small-note">${desc}</p>` : ""}</div>` : ""}
        <div data-aa-legacy-wf-host class="imis-exam-phase-module aa-legacy-workflow-host"></div>
      </div>`;

    const host = container.querySelector("[data-aa-legacy-wf-host]");
    host.innerHTML = `<div class="aa-loading">Loading ${AA().escapeHtml(title)}…</div>`;

    try {
      await ensureLegacyExamDeps();
      global.IMIS_EXAM_WORKFLOW?.stopHeavyExamBackgroundWork?.("aa-legacy-tab-open");

      const tab = String(examTab || "").trim();
      global.IMIS_AA_LEGACY_EMBED = meta.embedMode || "";
      host.innerHTML = `<div class="aa-loading">Loading ${AA().escapeHtml(title || tab)}…</div>`;
      const wireOpts = {
        aaEmbed: true,
        aaEmbedMode: meta.embedMode || "",
        fresh: options.fresh === true,
        modMeritPanel: meta.modMeritPanel || options.modMeritPanel
      };
      await AA().withTimeout(
        renderAndWireTab(host, tab, wireOpts),
        AA().SCOPED_LOAD_TIMEOUT_MS || 90000,
        title || tab
      );
      const EXAM_GEN = global.IMIS_EXAM_WORKFLOW?.EXAM_GENERATION_TABS || [];
      if (EXAM_GEN.includes(tab) && global.IMIS_EXAM_WORKFLOW?.refreshTabData) {
        global.IMIS_EXAM_WORKFLOW.clearBatchesCacheStorage?.();
        await global.IMIS_EXAM_WORKFLOW.refreshTabData(tab, { fresh: true, aaEmbed: true }).catch(() => null);
        if (global.IMIS_EXAM_WORKFLOW.render && host.isConnected) {
          host.innerHTML = global.IMIS_EXAM_WORKFLOW.render(tab);
          await Promise.resolve(global.IMIS_EXAM_WORKFLOW.wire(host, tab, wireOpts));
        }
      }
    } catch (err) {
      host.innerHTML = `<div class="aa-error">${AA().escapeHtml(err.message || String(err))}</div>`;
    }
  }

  function createLegacyMount(examTab, meta = {}) {
    return async function mount(container, options = {}) {
      if (!AA()?.loadScript) {
        container.innerHTML = `<p class="aa-error">AA shared utilities not loaded.</p>`;
        return;
      }
      return mountLegacyWorkflowTab(container, examTab, options, meta);
    };
  }

  global.IMIS_AA_LEGACY_BRIDGE = {
    mountLegacyWorkflowTab,
    createLegacyMount,
    syncInstitutionScope,
    ensureLegacyExamDeps
  };
})(typeof window !== "undefined" ? window : globalThis);
