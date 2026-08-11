/**
 * IMIS Assessment & Academic — primary horizontal tab shell
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "619-perf-stabilize";

  const ASSESSMENT_ACADEMIC_TABS = [
    { id: "upcoming-assessments", label: "Upcoming Assessments" },
    { id: "marks-entry", label: "Marks Entry" },
    { id: "result-processing", label: "Result Processing" },
    { id: "academic-analytics", label: "Academic Analytics" },
    { id: "reports-centre", label: "Reports Centre" },
    { id: "academic-promotion", label: "Academic Promotion" },
    { id: "assignments-learning", label: "Assignments & Resources" },
    { id: "misconduct-discipline", label: "Misconduct & Discipline" }
  ];

  const AA = () => global.IMIS_AA_SHARED;

  function renderPrimaryTabBar(container, tabs, activeId, onSelect) {
    const bar = document.createElement("div");
    bar.className = "aa-horiz-subbar aa-primary-horiz-subbar";
    bar.setAttribute("role", "tablist");
    tabs.forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "aa-horiz-tab" + (tab.id === activeId ? " active" : "");
      btn.textContent = tab.label;
      btn.dataset.aaTab = tab.id;
      btn.setAttribute("role", "tab");
      btn.addEventListener("click", () => {
        if (btn.classList.contains("active")) return;
        bar.querySelectorAll(".aa-horiz-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        onSelect(tab.id);
      });
      bar.appendChild(btn);
    });
    container.appendChild(bar);
    return bar;
  }

  async function onTabSelect(tabId, contentHost, options = {}) {
    AA().showLoadingSpinner(contentHost);
    const t0 = Date.now();
    try {
      AA().setSessionTab(tabId);
      await AA().withTimeout(
        AA().loadAndMountPrimaryTab(tabId, contentHost, options),
        AA().DEFAULT_TIMEOUT_MS,
        `Tab "${tabId}"`
      );
    } catch (err) {
      AA().showTabError(contentHost, tabId, err?.message || String(err));
    } finally {
      console.debug(`[assessment-academic] ${tabId} loaded in ${Date.now() - t0}ms`);
    }
  }

  function mountShell(container, options = {}) {
    if (!container) return;
    AA().injectStyles();
    container.classList.add("aa-module-root");
    container.innerHTML = "";

    const header = document.createElement("div");
    header.className = "aa-module-header";
    header.dataset.aaModuleHeader = "1";
    container.appendChild(header);

    void AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${REV()}`).then(() => {
      global.IMIS_AA_INST_SCOPE?.renderInstitutionChip?.(header);
      if (!global.IMIS_AA_INST_SCOPE?.resolveInstId?.()) {
        global.IMIS_AA_INST_SCOPE?.renderScopeRequiredBanner?.(header);
      }
      if (!container.dataset.aaSsdShellListener) {
        container.dataset.aaSsdShellListener = "1";
        global.IMIS_AA_INST_SCOPE?.onInstitutionChanged?.(() => {
          if (!container.isConnected) return;
          header.innerHTML = "";
          global.IMIS_AA_INST_SCOPE?.renderInstitutionChip?.(header);
          if (!global.IMIS_AA_INST_SCOPE?.resolveInstId?.()) {
            global.IMIS_AA_INST_SCOPE?.renderScopeRequiredBanner?.(header);
          }
        });
      }
    });
    void AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scope-selector.js"));
    void AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-scoped-view.js"));

    const defaultTab =
      options.tab ||
      options.primaryTab ||
      AA().getSessionTab() ||
      ASSESSMENT_ACADEMIC_TABS[0].id;
    const validTab = ASSESSMENT_ACADEMIC_TABS.some((t) => t.id === defaultTab)
      ? defaultTab
      : ASSESSMENT_ACADEMIC_TABS[0].id;

    const workspace = document.createElement("div");
    workspace.className = "aa-primary-content";

    const tabBody = document.createElement("div");
    tabBody.className = "aa-primary-tab-body";

    renderPrimaryTabBar(workspace, ASSESSMENT_ACADEMIC_TABS, validTab, (tabId) => {
      void onTabSelect(tabId, tabBody, options);
    });
    workspace.appendChild(tabBody);
    container.appendChild(workspace);
    void onTabSelect(validTab, tabBody, options);
  }

  global.IMIS_ASSESSMENT_ACADEMIC = {
    mountShell,
    ASSESSMENT_ACADEMIC_TABS,
    onTabSelect,
    REV
  };
})(typeof window !== "undefined" ? window : globalThis);
