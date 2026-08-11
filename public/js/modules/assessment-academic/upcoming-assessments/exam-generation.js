/** Exam Generation — question bank, exam database, paper design (horizontal layout) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;
  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "618-aa-qbank-consolidate";

  const NATIVE_TABS = {
    "question-bank": {
      script: "/js/modules/assessment-academic/upcoming-assessments/question-bank-editor.js",
      globalKey: "IMIS_AA_QUESTION_BANK_EDITOR"
    },
    "question-bank-database": {
      script: "/js/modules/assessment-academic/upcoming-assessments/question-bank-database.js",
      globalKey: "IMIS_AA_QUESTION_BANK_DATABASE"
    }
  };

  const TABS = [
    { examTab: "exam-generation", label: "Examination Generation", icon: "fa-wand-magic-sparkles" },
    { examTab: "question-bank", label: "Question Bank", icon: "fa-book" },
    { examTab: "question-bank-database", label: "Question Bank Database", icon: "fa-database" },
    { examTab: "exam-database", label: "Exam Database", icon: "fa-folder-open" },
    { examTab: "marking-scheme", label: "Marking Scheme", icon: "fa-list-check" }
  ];
  const VALID_TABS = new Set(TABS.map((t) => t.examTab));

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  async function patchExamGenGrades(host) {
    const levelEl = host?.querySelector("#examV2GenLevel");
    if (!levelEl) return;
    if (levelEl.options.length > 2) {
      wireExamGenCascade(host);
      return;
    }
    try {
      const instId = global.IMIS_AA_INST_SCOPE?.resolveInstId?.() || 0;
      const q = global.IMIS_AA_INST_SCOPE?.instQ?.(instId, false) || "";
      const cat = await AA().fetchJson(`/api/assessment-academic/catalog/exam-generation?${q}`);
      const grades = cat.grades || cat.grade_options || [];
      if (!grades.length && typeof global.getInstitutionScopedGradeFormLists === "function") {
        const scoped = global.getInstitutionScopedGradeFormLists();
        grades.push(...(scoped.gradeOptions || []), ...(scoped.formOptions || []));
      }
      levelEl.innerHTML = `<option value="">Select Grade/Form</option>${grades
        .map((g) => `<option value="${esc(g)}">${esc(g)}</option>`)
        .join("")}`;
    } catch (_) {
      /* optional catalog */
    }
    wireExamGenCascade(host);
  }

  function wireExamGenCascade(host) {
    const sessionEl = host?.querySelector("#examV2GenSession");
    const yearEl = host?.querySelector("#examV2GenYear");
    const termEl = host?.querySelector("#examV2GenTerm");
    const levelEl = host?.querySelector("#examV2GenLevel");
    const streamSel = host?.querySelector("#examV2GenStreamSelect");
    const streamManual = host?.querySelector("#examV2GenStreamManual");
    const areaEl = host?.querySelector("#examV2GenArea");
    if (!sessionEl || !yearEl || !termEl || !levelEl) return;

    const setEnabled = (el, on) => {
      if (el) el.disabled = !on;
    };

    const sync = () => {
      const sessionOk = Boolean(String(sessionEl.value || "").trim());
      const yearOk = sessionOk && Boolean(String(yearEl.value || "").trim());
      const termOk = yearOk && Boolean(String(termEl.value || "").trim());
      setEnabled(yearEl, sessionOk);
      setEnabled(termEl, yearOk);
      setEnabled(levelEl, termOk && levelEl.options.length > 1);
      setEnabled(streamSel, termOk && Boolean(String(levelEl.value || "").trim()));
      setEnabled(streamManual, termOk && Boolean(String(levelEl.value || "").trim()));
      setEnabled(areaEl, termOk && Boolean(String(levelEl.value || "").trim()));
    };

    if (!sessionEl.dataset.aaCascadeWired) {
      sessionEl.dataset.aaCascadeWired = "1";
      sessionEl.addEventListener("change", sync);
      yearEl.addEventListener("change", sync);
      termEl.addEventListener("change", sync);
      levelEl.addEventListener("change", sync);
    }

    if (sessionOkDefault(sessionEl) && !yearEl.value && yearEl.options.length > 1) {
      const def = [...yearEl.options].find((o) => o.selected && o.value) || yearEl.options[1];
      if (def?.value) yearEl.value = def.value;
    }
    if (sessionEl.value && yearEl.value && !termEl.value && termEl.options.length > 1) {
      termEl.value = termEl.options[1]?.value || "";
    }
    sync();
  }

  function sessionOkDefault(sessionEl) {
    return Boolean(String(sessionEl?.value || "").trim());
  }

  async function mountExamV2GenerationPanel(content, options) {
    AA().injectStyles();
    if (!document.querySelector('link[href*="enterprise-shell.css"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `/enterprise-shell.css?v=${REV()}`;
      document.head.appendChild(link);
    }
    content.innerHTML = '<div class="aa-exam-v2-gen-host submodule-section-gold"></div>';
    const inner = content.querySelector(".aa-exam-v2-gen-host");
    inner.innerHTML = '<div class="aa-loading">Loading examination generation form…</div>';

    if (typeof global.applyInstitutionScopedMeta === "function") {
      global.applyInstitutionScopedMeta();
    }
    if (typeof global.IMIS_EXAM_V2_GENERATION?.mount === "function") {
      await global.IMIS_EXAM_V2_GENERATION.mount(inner);
      await patchExamGenGrades(inner);
    } else if (typeof global.renderCbcCurriculumEditor === "function") {
      await global.renderCbcCurriculumEditor({
        examTab: "exam-generation",
        _aaEmbedOnly: true,
        _aaEmbedHost: inner,
        _fromExamEngine: true,
        ...options
      });
    } else {
      throw new Error("Exam generation engine not loaded — hard-refresh the dashboard (Ctrl+Shift+R).");
    }

    if (!inner.querySelector("#examV2GenSession")) {
      throw new Error("Examination Generation v2 form failed to mount. Hard-refresh (Ctrl+Shift+R) and retry.");
    }
  }

  async function mountSection(content, tab, options) {
    if (tab === "exam-generation") {
      await mountExamV2GenerationPanel(content, options);
      return;
    }
    if (NATIVE_TABS[tab]) {
      const def = NATIVE_TABS[tab];
      if (!global[def.globalKey]?.mount) {
        await AA().loadScript(`${def.script}?v=${REV()}`);
      }
      const inner = document.createElement("div");
      inner.className = "aa-exam-gen-section-host";
      content.innerHTML = "";
      content.appendChild(inner);
      await global[def.globalKey].mount(inner, options);
      return;
    }
    if (!BRIDGE()?.mountLegacyWorkflowTab) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV()}`);
    }
    const inner = document.createElement("div");
    inner.className = "aa-exam-gen-section-host";
    content.innerHTML = "";
    content.appendChild(inner);
    await BRIDGE().mountLegacyWorkflowTab(inner, tab, options, {
      title: "",
      description: "",
      embedMode: "section-only"
    });
  }

  async function mount(container, options = {}) {
    if (!container) return;
    if (!global.IMIS_AA_INST_SCOPE) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${REV()}`);
    }
    BRIDGE()?.syncInstitutionScope?.(options);
    AA().showLoadingSpinner(container);

    if (!BRIDGE()?.ensureLegacyExamDeps) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV()}`);
    }
    await BRIDGE().ensureLegacyExamDeps();

    let catalogNote = "";
    try {
      const instQ = global.IMIS_AA_INST_SCOPE?.instQ?.(global.IMIS_AA_INST_SCOPE.resolveInstId()) || "";
      const cat = await AA().fetchJson(`/api/assessment-academic/catalog/exam-generation?${instQ.replace(/^&/, "")}`);
      catalogNote = `${(cat.grades || []).length} grade(s) · ${(cat.exam_sessions || []).length} session(s) in exam database`;
    } catch (_) { /* optional */ }

    const sessionKey = "imis_aa_exam_generation_tab";
    let active = "exam-generation";
    try {
      const stored = sessionStorage.getItem(sessionKey);
      if (stored && VALID_TABS.has(stored)) active = stored;
      else if (stored === "exam-paper-design") {
        active = "exam-generation";
        sessionStorage.setItem(sessionKey, active);
      }
    } catch (_) { /* ignore */ }

    container.innerHTML = `
      <div class="aa-exam-gen-embed submodule-section-gold">
        <div class="module-header-card">
          <h3>Exam Generation</h3>
          <p class="small-note">Question bank, examination generation and exam database — modest horizontal layout.${catalogNote ? ` <em>${esc(catalogNote)}</em>` : ""}</p>
        </div>
        <div class="aa-horiz-subbar" role="tablist"></div>
        <div class="aa-horiz-content"></div>
      </div>`;

    const subBar = container.querySelector(".aa-horiz-subbar");
    const content = container.querySelector(".aa-horiz-content");

    let activeAssigned = false;
    TABS.forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const isActive = !activeAssigned && tab.examTab === active;
      if (isActive) activeAssigned = true;
      btn.className = "aa-horiz-tab" + (isActive ? " active" : "");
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
          await mountSection(content, tab.examTab, options);
        } catch (err) {
          AA().showTabError(content, tab.label, err?.message || String(err));
        }
      });
      subBar.appendChild(btn);
    });

    const initial = TABS.find((t) => t.examTab === active) || TABS[0];
    content.innerHTML = `<div class="aa-loading">Loading ${esc(initial.label)}…</div>`;
    try {
      await mountSection(content, initial.examTab, options);
    } catch (err) {
      AA().showTabError(content, initial.label, err?.message || String(err));
    }
  }

  global.IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_GENERATION = { mount, sectionId: "exam-generation", REV };
})(typeof window !== "undefined" ? window : globalThis);
