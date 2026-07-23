/**
 * IMIS Examination Engine — Functional forms (rev239).
 * Exam-generation-style horizontal forms for every workspace submodule.
 */
(function (global) {
  const FLOW_STEPS = [
    { id: "core", label: "Core", icon: "fa-gauge-high", tabs: ["dashboard", "configuration", "settings", "workflow", "approval-matrix", "operations-center"] },
    { id: "curriculum", label: "Curriculum", icon: "fa-book", tabs: ["curriculum-mapping", "assessment-framework", "outcome-engine"] },
    { id: "plan", label: "Plan", icon: "fa-calendar-days", tabs: ["exam-registration", "exam-planning", "timetabling", "room-seating", "invigilation", "exam-administration"] },
    { id: "content", label: "Content", icon: "fa-file-lines", tabs: ["assessment-factory", "exam-generation", "question-bank", "marking-scheme", "teacher-notes", "learner-notes"] },
    { id: "assess", label: "Assess", icon: "fa-clipboard-check", tabs: ["homework", "continuous-assessment", "cbc-center", "competency-tracking", "practical-mgmt", "project-mgmt"] },
    { id: "process", label: "Process", icon: "fa-gears", tabs: ["exam-attendance", "exam-scripts", "exam-entry", "marking", "moderation", "verification", "results-processing"] },
    { id: "results", label: "Results", icon: "fa-chart-column", tabs: ["gradebook", "ranking", "report-cards", "transcripts", "promotion", "graduation", "certificates"] },
    { id: "analytics", label: "Analytics", icon: "fa-chart-line", tabs: ["analytics", "cbc-analytics", "competency-analytics", "institutional-analytics", "county-analytics", "national-analytics"] },
    { id: "enterprise", label: "Enterprise+", icon: "fa-building", tabs: ["digital-exam", "version-control", "marketplace", "item-analysis", "print-management"] }
  ];

  const MODULE_ICONS = {
    "curriculum-mapping": "fa-globe",
    "exam-generation": "fa-wand-magic-sparkles",
    "question-bank": "fa-database",
    "exam-entry": "fa-keyboard",
    gradebook: "fa-table",
    "report-cards": "fa-id-card",
    marking: "fa-pen",
    moderation: "fa-scale-balanced",
    analytics: "fa-chart-pie",
    "outcome-engine": "fa-medal",
    configuration: "fa-sliders",
    dashboard: "fa-gauge-high"
  };

  const SECTION_FIELDS = {
    "curriculum-mapping": {
      "Learning Areas": ["learning_area_name", "grade", "pathway", "status"],
      Strands: ["strand", "learning_area", "grade"],
      "Sub-Strands": ["sub_strand", "strand", "expected_outcomes"],
      Competencies: ["competency", "sub_strand", "indicator"],
      Values: ["value", "pci", "notes"],
      "Assessment Mapping Matrix": ["learning_area", "strand", "assessment_type", "weight_pct"],
      "Coverage Analytics": ["grade", "learning_area", "coverage_pct"],
      "Gap Analytics": ["grade", "strand", "gap_type"],
      "Curriculum Completeness Checker": ["grade", "term", "completeness_pct"]
    },
    "exam-entry": {
      "Batch Selection": ["grade", "stream", "learning_area", "exam_type"],
      "Mark Capture": ["learner_id", "score", "max_score", "remarks"],
      "Validation": ["grade", "stream", "subject"],
      "Submit to Moderation": ["batch_id", "submitted_by"]
    },
    marking: {
      "Marking Queue": ["exam_id", "grade", "subject", "scripts_count"],
      "Rubric Application": ["criterion", "max_marks", "score"],
      "CBC Band Assignment": ["learner_id", "score", "band"],
      "Forward to Moderation": ["batch_id"]
    },
    "report-cards": {
      "Learner Selection": ["grade", "stream", "term", "year"],
      "CBC Bands": ["learner_id", "EE", "ME", "AE", "BE"],
      "Teacher Comments": ["learner_id", "comment"],
      "Parent Guidance": ["learner_id", "guidance"],
      "Print / Release": ["grade", "stream", "release_date"]
    },
    configuration: {
      "Assessment Sessions": ["session_type", "label", "weight"],
      "Assessment Types": ["type", "category", "max_score"],
      "Grading Rules": ["grade", "min_pct", "max_pct", "letter"],
      "CBC Levels": ["band", "min", "max", "descriptor"],
      "Promotion Rules": ["grade", "min_avg", "min_subjects"],
      "Graduation Rules": ["form", "min_credits", "competency_req"]
    }
  };

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function getContext() {
    return global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.() || global.IMIS_EXAM_ACADEMIC_CONTEXT || {};
  }

  function instQ() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return inst ? `&institution_id=${inst}` : "";
  }

  async function apiGet(path) {
    if (typeof request === "function") return request(path);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function renderFlowStepper(examTab) {
    const active = FLOW_STEPS.find((s) => s.tabs.includes(examTab)) || FLOW_STEPS[0];
    return `<nav class="imis-exam-flow-stepper" aria-label="Examination flow">
      ${FLOW_STEPS.map((s) =>
        `<button type="button" class="imis-exam-flow-stepper__step${s.id === active.id ? " is-active" : ""}" data-flow-step="${escAttr(s.id)}" title="${esc(s.label)}">
          <i class="fa-solid ${escAttr(s.icon)}" aria-hidden="true"></i><span>${esc(s.label)}</span>
        </button>`
      ).join('<span class="imis-exam-flow-stepper__arrow" aria-hidden="true">→</span>')}
    </nav>`;
  }

  function renderAcademicSelectorRow(ctx = {}) {
    const c = { ...ctx };
    const years = [];
    for (let y = 2017; y <= 2069; y += 1) years.push(`${y}/${y + 1}`);
    const yearOpts = years.map((y) => `<option value="${escAttr(y)}"${y === (c.academic_year || "2026/2027") ? " selected" : ""}>${esc(y)}</option>`).join("");
    const sessions = ["Head Start", "CATS", "Midterm", "End Term", "Joint", "Mock", "KNEC", "Inter-Schools", "Inter-County", "Other"];
    return `<form class="exam-gen-pane-gold imis-exam-func-form" id="examFuncAcademicForm">
      <div class="exam-gen-row exam-gen-row--5">
        <label><span>Examination Session</span><select name="session" id="examFuncSession"><option value="">Select session</option>${sessions.map((s) => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("")}</select></label>
        <label><span>Academic Year</span><select name="academic_year" id="examFuncYear">${yearOpts}</select></label>
        <label><span>Term</span><select name="term" id="examFuncTerm" disabled><option value="">Select term</option></select></label>
        <label><span>Grade/Form</span><select name="grade" id="examFuncGrade" disabled><option value="">Select Grade/Form</option></select></label>
        <label><span>Stream</span><select name="stream" id="examFuncStream" disabled><option value="">Select stream</option></select></label>
      </div>
      <div class="exam-gen-row exam-gen-row--4">
        <label><span>Stream (manual)</span><input type="text" name="stream_manual" id="examFuncStreamManual" placeholder="If missing" /></label>
        <label><span>Learning Area</span><select name="learning_area" id="examFuncLA" disabled><option value="">Select learning area</option></select></label>
        <label><span>Week</span><select name="week" id="examFuncWeek" disabled><option value="">Select week</option></select></label>
        <label><span>Assessment Type</span><select name="assessment_type" id="examFuncType"><option value="">Select type</option><option>CAT</option><option>End Term</option><option>Homework</option><option>Project</option><option>Practical</option></select></label>
      </div>
    </form>`;
  }

  function renderStrandPanels() {
    return `<div class="exam-gen-row exam-gen-row--strands">
      <section class="exam-gen-strand-col">
        <div class="exam-gen-strand-head"><strong>Strands</strong><button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-func-select-all="strands">Select all</button></div>
        <div class="exam-gen-strand-scroll" id="examFuncStrands"><p class="small-note">Select grade and learning area first.</p></div>
      </section>
      <section class="exam-gen-strand-col">
        <div class="exam-gen-strand-head"><strong>Sub-strands</strong><button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-func-select-all="substrands">Select all</button></div>
        <div class="exam-gen-strand-scroll" id="examFuncSubStrands"><p class="small-note">No sub-strand selected.</p></div>
      </section>
    </div>`;
  }

  function renderCbcBandsPreview() {
    const bands = [
      { code: "EE", label: "Exceeding Expectations", color: "#059669" },
      { code: "ME", label: "Meeting Expectations", color: "#2563eb" },
      { code: "AE", label: "Approaching Expectations", color: "#d97706" },
      { code: "BE", label: "Below Expectations", color: "#dc2626" },
      { code: "EM", label: "Emerging", color: "#7c3aed" }
    ];
    return `<div class="imis-exam-cbc-bands-preview">${bands.map((b) =>
      `<span class="imis-exam-cbc-band" style="--band-color:${b.color}"><strong>${esc(b.code)}</strong> ${esc(b.label)}</span>`
    ).join("")}</div>`;
  }

  function renderActionToolbar(mod) {
    const icon = MODULE_ICONS[mod.examTab] || "fa-folder";
    return `<div class="imis-exam-func-toolbar">
      <h5 class="imis-exam-func-toolbar__title"><i class="fa-solid ${escAttr(icon)}" aria-hidden="true"></i> ${esc(mod.label || mod.examTab)}</h5>
      <div class="imis-exam-func-toolbar__actions">
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-func-action="view" title="View"><i class="fa-solid fa-eye"></i> View</button>
        <button type="button" class="ax-btn ax-btn--edit ax-btn--sm" data-func-action="edit" title="Edit"><i class="fa-solid fa-pen"></i> Edit</button>
        <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-func-action="save" title="Save"><i class="fa-solid fa-floppy-disk"></i> Save</button>
        <button type="button" class="ax-btn ax-btn--delete ax-btn--sm" data-func-action="delete" title="Delete"><i class="fa-solid fa-trash"></i> Delete</button>
        <button type="button" class="ax-btn ax-btn--download ax-btn--sm" data-func-action="download" title="Download"><i class="fa-solid fa-download"></i> Download</button>
        <button type="button" class="ax-btn ax-btn--print ax-btn--sm" data-func-action="print" title="Print"><i class="fa-solid fa-print"></i> Print</button>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-func-action="process" title="Process"><i class="fa-solid fa-gears"></i> Process</button>
        <button type="button" class="ax-btn ax-btn--generate ax-btn--sm" data-func-open-legacy title="Open production workspace"><i class="fa-solid fa-arrow-up-right-from-square"></i> Production</button>
      </div>
    </div>`;
  }

  function renderSectionFields(mod, sectionName) {
    const fields = SECTION_FIELDS[mod.examTab]?.[sectionName];
    if (!fields?.length) {
      return `<div class="exam-gen-row exam-gen-row--4">
        <label><span>Record reference</span><input type="text" name="ref" placeholder="ID or reference" /></label>
        <label><span>Status</span><select name="status"><option>Draft</option><option>Active</option><option>Archived</option></select></label>
        <label><span>Notes</span><input type="text" name="notes" placeholder="Optional notes" /></label>
        <label><span>Effective date</span><input type="date" name="effective_date" /></label>
      </div>`;
    }
    return `<div class="exam-gen-row exam-gen-row--${Math.min(fields.length, 5)}">${fields.map((f) =>
      `<label><span>${esc(f.replace(/_/g, " "))}</span><input type="text" name="${escAttr(f)}" placeholder="${esc(f)}" /></label>`
    ).join("")}</div>`;
  }

  function renderModuleBody(mod, sectionIdx, sections) {
    const section = sections[sectionIdx] || sections[0] || "Overview";
    const showStrands = ["curriculum-mapping", "assessment-framework", "exam-generation", "question-bank", "assessment-factory"].includes(mod.examTab);
    const showBands = ["outcome-engine", "gradebook", "report-cards", "results-processing", "cbc-analytics", "cbc-center"].includes(mod.examTab);
    return `${renderActionToolbar(mod)}
      ${renderAcademicSelectorRow(getContext())}
      ${showStrands ? renderStrandPanels() : ""}
      <section class="exam-gen-pane-gold imis-exam-func-section">
        <h4>${esc(section)}</h4>
        ${renderSectionFields(mod, section)}
        ${showBands ? renderCbcBandsPreview() : ""}
        <div class="imis-exam-func-output" id="examFuncOutput" hidden></div>
      </section>`;
  }

  function renderFunctionalForm(mod, sectionIdx, sections) {
    return `${renderFlowStepper(mod.examTab)}
      <div class="imis-exam-func-wrap" data-exam-func-tab="${escAttr(mod.examTab)}">
        ${renderModuleBody(mod, sectionIdx, sections)}
      </div>`;
  }

  async function hydrateAcademicSelectors(root) {
    const yearEl = root.querySelector("#examFuncYear");
    const termEl = root.querySelector("#examFuncTerm");
    const gradeEl = root.querySelector("#examFuncGrade");
    const weekEl = root.querySelector("#examFuncWeek");
    const ctx = getContext();
    if (yearEl && ctx.academic_year) yearEl.value = ctx.academic_year;
    try {
      const cal = await apiGet(`/api/exam-engine/academic-calendar?academic_year=${encodeURIComponent(yearEl?.value || ctx.academic_year || "2026/2027")}${instQ()}`);
      if (termEl) {
        termEl.innerHTML = `<option value="">Select term</option>${(cal.terms || []).map((t) => `<option value="${escAttr(t)}">${esc(t)}</option>`).join("")}`;
        termEl.disabled = false;
        if (ctx.term) termEl.value = ctx.term;
      }
      if (weekEl) {
        weekEl.innerHTML = `<option value="">Select week</option>${(cal.weeks || []).map((w) => `<option value="${escAttr(w)}">${esc(w)}</option>`).join("")}`;
        if (ctx.week) weekEl.value = ctx.week;
      }
    } catch (_) { /* noop */ }
    try {
      const opts = await apiGet(`/api/exam-engine/context/options${instQ() ? `?${instQ().slice(1)}` : ""}`);
      if (gradeEl) {
        gradeEl.innerHTML = `<option value="">Select Grade/Form</option>${(opts.grades || []).map((g) => `<option value="${escAttr(g)}">${esc(g)}</option>`).join("")}`;
        gradeEl.disabled = false;
        if (ctx.grade) gradeEl.value = ctx.grade;
      }
    } catch (_) { /* noop */ }
  }

  async function loadStrands(root) {
    const grade = root.querySelector("#examFuncGrade")?.value;
    const la = root.querySelector("#examFuncLA")?.value;
    const strandBox = root.querySelector("#examFuncStrands");
    const subBox = root.querySelector("#examFuncSubStrands");
    if (!grade || !la || !strandBox) return;
    try {
      const data = await apiGet(`/api/meta/lesson-plan-cascade?grade=${encodeURIComponent(grade)}&learning_area=${encodeURIComponent(la)}${instQ()}`);
      const strands = data.strands || [];
      strandBox.innerHTML = strands.length
        ? strands.map((s) => `<label class="exam-gen-strand-chip"><input type="checkbox" name="strand" value="${escAttr(typeof s === "string" ? s : s.name || s.label)}" /> ${esc(typeof s === "string" ? s : s.name || s.label)}</label>`).join("")
        : `<p class="small-note">No strands for this learning area.</p>`;
      const subs = data.sub_strands || [];
      subBox.innerHTML = subs.length
        ? subs.map((s) => `<label class="exam-gen-strand-chip"><input type="checkbox" name="sub_strand" value="${escAttr(typeof s === "string" ? s : s.name || s.label)}" /> ${esc(typeof s === "string" ? s : s.name || s.label)}</label>`).join("")
        : `<p class="small-note">No sub-strand selected.</p>`;
    } catch (_) {
      strandBox.innerHTML = `<p class="small-note">Could not load strands.</p>`;
    }
  }

  function wireFunctionalForm(root, mod, hooks = {}) {
    if (!root || root.dataset.funcWired === "1") return;
    root.dataset.funcWired = "1";
    void hydrateAcademicSelectors(root);

    root.querySelector("#examFuncYear")?.addEventListener("change", () => void hydrateAcademicSelectors(root));
    root.querySelector("#examFuncGrade")?.addEventListener("change", async () => {
      const grade = root.querySelector("#examFuncGrade")?.value;
      const laEl = root.querySelector("#examFuncLA");
      const streamEl = root.querySelector("#examFuncStream");
      if (streamEl) streamEl.disabled = !grade;
      if (!grade || !laEl) return;
      try {
        const opts = await apiGet(`/api/exam-engine/context/options?grade=${encodeURIComponent(grade)}${instQ()}`);
        laEl.innerHTML = `<option value="">Select learning area</option>${(opts.learning_areas || []).map((a) => `<option value="${escAttr(a)}">${esc(a)}</option>`).join("")}`;
        laEl.disabled = false;
        if (streamEl) {
          streamEl.innerHTML = `<option value="">Select stream</option>${(opts.streams || []).map((s) => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("")}`;
        }
      } catch (_) { /* noop */ }
    });
    root.querySelector("#examFuncLA")?.addEventListener("change", () => void loadStrands(root));

    root.querySelectorAll("[data-flow-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = FLOW_STEPS.find((s) => s.id === btn.getAttribute("data-flow-step"));
        const tab = step?.tabs?.[0];
        if (tab && global.IMIS_EXAM_ENGINE?.routeSubmodule) void global.IMIS_EXAM_ENGINE.routeSubmodule(tab);
      });
    });

    root.querySelector("[data-func-open-legacy]")?.addEventListener("click", () => {
      if (hooks.onOpenLegacy) hooks.onOpenLegacy();
      else if (global.IMIS_EXAM_ENGINE?.openLegacyExamTab) void global.IMIS_EXAM_ENGINE.openLegacyExamTab(mod);
    });

    root.querySelectorAll("[data-func-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-func-action");
        const out = root.querySelector("#examFuncOutput");
        if (out) {
          out.hidden = false;
          out.innerHTML = `<p class="small-note">${esc(action)} — ${esc(mod.label)} (${esc(mod.examTab)})</p>`;
        }
        if (hooks.onAction) hooks.onAction(action, out);
        if (global.IMIS_EXAM_ENGINE?.handleWorkspaceToolbarAction) {
          global.IMIS_EXAM_ENGINE.handleWorkspaceToolbarAction(action, mod, {}, out, hooks.onRefresh);
        }
        if (action === "process" && mod.examTab === "exam-generation" && global.IMIS_EXAM_ENGINE?.openLegacyExamTab) {
          void global.IMIS_EXAM_ENGINE.openLegacyExamTab({ examTab: "exam-generation", legacyTab: "exam-generation", handler: "legacy" });
        }
        if (global.IMIS_EXAM_EVENT_BUS?.publish) {
          global.IMIS_EXAM_EVENT_BUS.publish("WORKSPACE_FUNC_ACTION", { action, module: mod.examTab });
        }
      });
    });

    root.querySelectorAll("[data-func-select-all]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.getAttribute("data-func-select-all");
        const box = kind === "strands" ? root.querySelector("#examFuncStrands") : root.querySelector("#examFuncSubStrands");
        box?.querySelectorAll('input[type="checkbox"]').forEach((cb) => { cb.checked = true; });
      });
    });
  }

  global.IMIS_EXAM_FUNCTIONAL_FORMS = {
    version: "rev239",
    FLOW_STEPS,
    MODULE_ICONS,
    renderFlowStepper,
    renderFunctionalForm,
    wireFunctionalForm,
    hydrateAcademicSelectors,
    loadStrands
  };
})(typeof window !== "undefined" ? window : globalThis);
