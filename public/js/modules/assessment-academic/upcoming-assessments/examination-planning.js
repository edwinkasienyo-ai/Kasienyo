/** Examination Planning — strands, question bank, timetabling, reporting */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;
  const REV = "618-aa-qbank-consolidate";

  const NATIVE_TABS = {
    "strands-substrands": {
      script: "/js/modules/assessment-academic/upcoming-assessments/strands-substrands-editor.js",
      globalKey: "IMIS_AA_STRANDS_SUBSTRANDS_EDITOR"
    },
    "exam-learners-registration": {
      script: "/js/modules/assessment-academic/upcoming-assessments/learner-reporting.js",
      globalKey: "IMIS_AA_LEARNER_REPORTING"
    }
  };

  const TABS = [
    { examTab: "strands-substrands", label: "Strands & Sub-strands", icon: "fa-sitemap", native: true },
    { examTab: "exam-timetabling", label: "Timetabling", icon: "fa-clock" },
    { examTab: "timetabling-database", label: "Marking Timetable", icon: "fa-calendar-days" },
    { examTab: "exam-entry-authorization", label: "Entry Authorization", icon: "fa-keyboard" },
    { examTab: "entry-auth-database", label: "Entry Auth Database", icon: "fa-database" },
    { examTab: "exam-learners-registration", label: "Learner Reporting", icon: "fa-user-plus", native: true },
    { examTab: "exam-nominal-roll", label: "Learners Nominal Roll", icon: "fa-list-ol" }
  ];

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  async function mountSection(content, tab, options) {
    const tabDef = typeof tab === "string" ? TABS.find((t) => t.examTab === tab) || { examTab: tab } : tab;
    if (tabDef.native && NATIVE_TABS[tabDef.examTab]) {
      const def = NATIVE_TABS[tabDef.examTab];
      if (!global[def.globalKey]?.mount) {
        await AA().loadScript(`${def.script}?v=${REV}`);
      }
      const inner = document.createElement("div");
      inner.className = "aa-planning-section-host";
      content.innerHTML = "";
      content.appendChild(inner);
      await global[def.globalKey].mount(inner, options);
      return;
    }
    if (!BRIDGE()?.mountLegacyWorkflowTab) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV}`);
    }
    const inner = document.createElement("div");
    inner.className = "aa-planning-section-host";
    content.innerHTML = "";
    content.appendChild(inner);
    await BRIDGE().mountLegacyWorkflowTab(inner, tabDef.examTab || tabDef, options, {
      title: "",
      description: "",
      embedMode: "section-only"
    });
  }

  async function mount(container, options = {}) {
    if (!container) return;
    if (!global.IMIS_AA_INST_SCOPE) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${REV}`);
    }
    BRIDGE()?.syncInstitutionScope?.(options);
    AA().showLoadingSpinner(container);

    if (!BRIDGE()?.ensureLegacyExamDeps) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV}`);
    }
    await BRIDGE().ensureLegacyExamDeps();

    const sessionKey = "imis_aa_exam_planning_tab";
    let active = TABS[0].examTab;
    try {
      active = sessionStorage.getItem(sessionKey) || active;
    } catch (_) { /* ignore */ }
    if (!TABS.some((t) => t.examTab === active)) active = TABS[0].examTab;
    if (active === "question-bank" || active === "question-bank-database") {
      active = TABS[0].examTab;
      try {
        sessionStorage.setItem(sessionKey, active);
        sessionStorage.setItem("imis_aa_exam_generation_tab", "question-bank");
      } catch (_) { /* ignore */ }
    }

    container.innerHTML = `
      <div class="aa-planning-embed submodule-section-gold">
        <div class="module-header-card">
          <h3>Examination Planning</h3>
          <p class="small-note">Strands registration, timetabling, entry authorization and learner reporting. Add exam questions under <strong>Exam Generation → Question Bank</strong>.</p>
        </div>
        <div class="aa-horiz-subbar" role="tablist"></div>
        <div class="aa-horiz-content"></div>
      </div>`;

    const subBar = container.querySelector(".aa-horiz-subbar");
    const content = container.querySelector(".aa-horiz-content");

    TABS.forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "aa-horiz-tab" + (tab.examTab === active ? " active" : "");
      btn.innerHTML = `<i class="fa ${tab.icon}"></i> ${esc(tab.label)}`;
      btn.dataset.examTab = tab.examTab;
      btn.addEventListener("click", async () => {
        if (btn.classList.contains("active")) return;
        subBar.querySelectorAll(".aa-horiz-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          sessionStorage.setItem(sessionKey, tab.examTab);
        } catch (_) { /* ignore */ }
        content.innerHTML = `<div class="aa-loading">Loading ${esc(tab.label)}…</div>`;
        try {
          await mountSection(content, tab, options);
        } catch (err) {
          AA().showTabError(content, tab.label, err?.message || String(err));
        }
      });
      subBar.appendChild(btn);
    });

    const initial = TABS.find((t) => t.examTab === active) || TABS[0];
    content.innerHTML = `<div class="aa-loading">Loading ${esc(initial.label)}…</div>`;
    try {
      await mountSection(content, initial, options);
    } catch (err) {
      AA().showTabError(content, initial.label, err?.message || String(err));
    }
  }

  global.IMIS_AA_UPCOMING_ASSESSMENTS_EXAMINATION_PLANNING = { mount, sectionId: "examination-planning", REV };
})(typeof window !== "undefined" ? window : globalThis);
