/**
 * Question Bank — paste questions per registered strand/sub-strand + structure
 */
(function (global) {
  "use strict";

  const REV = "618-aa-qbank-consolidate";
  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;
  const CATALOG = () => global.IMIS_AA_PLANNING_CATALOG;

  const STRUCTURES = [
    { id: "unified", label: "Unified" },
    { id: "pp1", label: "PP1" },
    { id: "pp2", label: "PP2" },
    { id: "pp3", label: "PP3" },
    { id: "section_a", label: "Sec A" },
    { id: "section_b", label: "Sec B" },
    { id: "section_c", label: "Sec C" },
    { id: "paper_1", label: "Paper 1" },
    { id: "paper_2", label: "Paper 2" },
    { id: "paper_3", label: "Paper 3" }
  ];

  const state = {
    grade: "",
    learning_area: "",
    strand: "",
    sub_strand: "",
    grades: [],
    learningAreas: [],
    strands: [],
    structures: new Set(["unified"]),
    questions_text: "",
    viewMode: false,
    count: 0,
    noStrandsMsg: ""
  };

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  function instQ() {
    return INST().instQ(INST().resolveInstId()) || "";
  }

  function iconBtn(cls, icon, title, dataAttr) {
    return `<button type="button" class="aa-icon-btn ${cls}" data-${dataAttr} title="${esc(title)}"><i class="fa ${icon}"></i></button>`;
  }

  async function ensureDeps() {
    AA().injectStyles?.();
    if (!INST()?.resolveInstId) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${REV}`);
    }
    if (!CATALOG()?.loadPlanningCatalog) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-planning-catalog.js?v=${REV}`);
    }
  }

  function applyPrefill() {
    try {
      const raw = sessionStorage.getItem("imis_aa_qbank_prefill");
      if (!raw) return;
      const pre = JSON.parse(raw);
      if (pre.grade) state.grade = pre.grade;
      if (pre.learning_area) state.learning_area = pre.learning_area;
      if (pre.strand) state.strand = pre.strand;
      if (pre.sub_strand) state.sub_strand = pre.sub_strand;
      if (Array.isArray(pre.structures)) state.structures = new Set(pre.structures);
      sessionStorage.removeItem("imis_aa_qbank_prefill");
    } catch (_) { /* ignore */ }
  }

  function structureChecks() {
    return STRUCTURES.map(
      (s) =>
        `<label class="aa-qbank-structure-chip"><input type="checkbox" data-qbank-structure value="${esc(s.id)}"${state.structures.has(s.id) ? " checked" : ""}${state.viewMode ? " disabled" : ""} /> ${esc(s.label)}</label>`
    ).join("");
  }

  function strandOptions() {
    if (!state.strands.length) return `<option value="">— none registered —</option>`;
    return [`<option value="">— select strand —</option>`]
      .concat(state.strands.map((s) => `<option value="${esc(s.name)}"${state.strand === s.name ? " selected" : ""}>${esc(s.name)}</option>`))
      .join("");
  }

  function subStrandOptions() {
    const strand = state.strands.find((s) => s.name === state.strand);
    const subs = strand?.sub_strands || [];
    if (!subs.length) return `<option value="">— select strand first —</option>`;
    return [`<option value="">— select sub-strand —</option>`]
      .concat(subs.map((sub) => `<option value="${esc(sub.name)}"${state.sub_strand === sub.name ? " selected" : ""}>${esc(sub.name)}</option>`))
      .join("");
  }

  function renderPanel() {
    const readOnly = state.viewMode ? "readonly" : "";
    const disabled = state.viewMode ? "disabled" : "";
    const gradeOpts = [`<option value=""${!state.grade ? " selected" : ""}>— select grade —</option>`]
      .concat((state.grades || []).map((g) => `<option value="${esc(g)}"${state.grade === g ? " selected" : ""}>${esc(g)}</option>`))
      .join("");
    const laOpts = [`<option value=""${!state.learning_area ? " selected" : ""}>— select learning area —</option>`]
      .concat((state.learningAreas || []).map((la) => `<option value="${esc(la)}"${state.learning_area === la ? " selected" : ""}>${esc(la)}</option>`))
      .join("");
    return `
      <div class="aa-qbank-editor aa-panel-readable" data-aa-qbank-root>
        <div class="module-header-card">
          <h3><i class="fa fa-book"></i> Question Bank</h3>
          <p class="small-note">Strands must be registered first under <strong>Strands &amp; Sub-strands</strong>. Unified pulls from Section A/B and PP structures when saved separately.</p>
        </div>
        <div class="aa-inline-filter-row">
          <label>Grade<select data-qbank-grade ${disabled}>${gradeOpts}</select></label>
          <label>Learning area<select data-qbank-la ${disabled}>${laOpts}</select></label>
          <label>Strand<select data-qbank-strand ${disabled}>${strandOptions()}</select></label>
          <label>Sub-strand<select data-qbank-sub ${disabled}>${subStrandOptions()}</select></label>
          <div class="aa-icon-toolbar">
            ${iconBtn("aa-icon-btn--load", "fa-sync", "Load questions", "qbank-load")}
            ${state.viewMode ? iconBtn("aa-icon-btn--edit", "fa-pen", "Edit", "qbank-edit") : iconBtn("aa-icon-btn--view", "fa-eye", "View", "qbank-view")}
            ${state.viewMode ? "" : iconBtn("aa-icon-btn--save", "fa-save", "Save questions", "qbank-save")}
          </div>
        </div>
        ${state.noStrandsMsg ? `<p class="aa-warn-banner">${esc(state.noStrandsMsg)}</p>` : ""}
        <div class="aa-qbank-structures">
          <span class="aa-qbank-structures__label">Structure</span>
          <div class="aa-qbank-structures__grid">${structureChecks()}</div>
        </div>
        <label class="aa-qbank-questions-label">Questions
          <textarea data-qbank-questions rows="16" spellcheck="true" placeholder="Paste unlimited questions. Use blank lines or numbering (1. 2. 3.). All spacing and keyboard input preserved." ${readOnly}>${esc(state.questions_text)}</textarea>
        </label>
        <p class="small-note aa-qbank-count">${state.count ? `${state.count} question(s) loaded` : ""}</p>
      </div>`;
  }

  async function loadCatalog(host) {
    const catalog = await CATALOG().loadPlanningCatalog();
    state.grades = catalog.grades || [];
    if (!state.grade && state.grades.length) state.grade = catalog.grade || state.grades[0];
    if (state.grade) {
      state.learningAreas = await CATALOG().fetchLearningAreas(state.grade, catalog.lasByGrade || {});
      if (!state.learning_area && state.learningAreas.length) {
        state.learning_area = catalog.learning_area || state.learningAreas[0];
      }
    }
  }

  async function loadStrands(host) {
    if (!state.grade || !state.learning_area) {
      state.strands = [];
      state.noStrandsMsg = "Select grade and learning area.";
      return;
    }
    const q = instQ();
    const data = await AA().fetchJson(
      `/api/assessment-academic/curriculum/strands-editor?grade=${encodeURIComponent(state.grade)}&learning_area=${encodeURIComponent(state.learning_area)}&${q.replace(/^&/, "")}`
    );
    state.strands = Array.isArray(data.strands) ? data.strands : [];
    state.noStrandsMsg = state.strands.length
      ? ""
      : "No strands/sub-strands registered for this grade and learning area — register them under Strands & Sub-strands first.";
    if (state.strand && !state.strands.some((s) => s.name === state.strand)) state.strand = "";
    if (state.sub_strand) {
      const st = state.strands.find((s) => s.name === state.strand);
      if (!st?.sub_strands?.some((sub) => sub.name === state.sub_strand)) state.sub_strand = "";
    }
    const strandEl = host.querySelector("[data-qbank-strand]");
    const subEl = host.querySelector("[data-qbank-sub]");
    if (strandEl) strandEl.innerHTML = strandOptions();
    if (subEl) subEl.innerHTML = subStrandOptions();
    const warn = host.querySelector(".aa-warn-banner");
    if (warn) warn.textContent = state.noStrandsMsg;
    else if (state.noStrandsMsg) {
      const banner = document.createElement("p");
      banner.className = "aa-warn-banner";
      banner.textContent = state.noStrandsMsg;
      host.querySelector(".aa-inline-filter-row")?.after(banner);
    }
  }

  function readStructuresFromDom(host) {
    const set = new Set();
    host.querySelectorAll("[data-qbank-structure]:checked").forEach((el) => set.add(el.value));
    return set;
  }

  async function loadPack(host) {
    if (!state.strand || !state.sub_strand) {
      alert("Strand and sub-strand are required.");
      return;
    }
    state.structures = readStructuresFromDom(host);
    if (!state.structures.size) {
      alert("Select at least one structure.");
      return;
    }
    const q = instQ();
    const structures = Array.from(state.structures).join(",");
    const data = await AA().fetchJson(
      `/api/assessment-academic/question-bank/pack?grade=${encodeURIComponent(state.grade)}&learning_area=${encodeURIComponent(state.learning_area)}&strand=${encodeURIComponent(state.strand)}&sub_strand=${encodeURIComponent(state.sub_strand)}&structures=${encodeURIComponent(structures)}&${q.replace(/^&/, "")}`
    );
    state.questions_text = String(data.questions_text || "");
    state.count = Number(data.count || 0);
    host.querySelector("[data-qbank-questions]").value = state.questions_text;
    const countEl = host.querySelector(".aa-qbank-count");
    if (countEl) countEl.textContent = state.count ? `${state.count} question(s) loaded` : "No saved questions for this selection";
  }

  async function savePack(host) {
    if (!state.strand || !state.sub_strand) {
      alert("Strand and sub-strand are required.");
      return;
    }
    state.structures = readStructuresFromDom(host);
    if (!state.structures.size) {
      alert("Select at least one structure.");
      return;
    }
    const questions_text = host.querySelector("[data-qbank-questions]")?.value || "";
    const q = instQ();
    const result = await AA().fetchAuth(`/api/assessment-academic/question-bank/pack?${q.replace(/^&/, "")}`, {
      method: "POST",
      body: JSON.stringify({
        grade: state.grade,
        learning_area: state.learning_area,
        strand: state.strand,
        sub_strand: state.sub_strand,
        structures: Array.from(state.structures),
        questions_text
      })
    });
    state.count = Number(result.inserted || 0);
    alert(result.message || `Saved ${state.count} question(s).`);
    await loadPack(host);
  }

  function wireEvents(host) {
    host.querySelector("[data-qbank-grade]")?.addEventListener("change", async (e) => {
      state.grade = e.target.value;
      state.learning_area = "";
      state.strand = "";
      state.sub_strand = "";
      state.learningAreas = state.grade ? await CATALOG().fetchLearningAreas(state.grade) : [];
      state.learning_area = state.learningAreas[0] || "";
      host.querySelector("[data-qbank-la]").innerHTML = [`<option value="">— select learning area —</option>`]
        .concat((state.learningAreas || []).map((la) => `<option value="${esc(la)}">${esc(la)}</option>`))
        .join("");
      await loadStrands(host);
    });
    host.querySelector("[data-qbank-la]")?.addEventListener("change", async (e) => {
      state.learning_area = e.target.value;
      state.strand = "";
      state.sub_strand = "";
      await loadStrands(host);
    });
    host.querySelector("[data-qbank-strand]")?.addEventListener("change", (e) => {
      state.strand = e.target.value;
      state.sub_strand = "";
      host.querySelector("[data-qbank-sub]").innerHTML = subStrandOptions();
    });
    host.querySelector("[data-qbank-sub]")?.addEventListener("change", (e) => {
      state.sub_strand = e.target.value;
    });
    host.querySelector("[data-qbank-load]")?.addEventListener("click", () => loadPack(host).catch((err) => alert(err.message)));
    host.querySelector("[data-qbank-view]")?.addEventListener("click", () => {
      state.viewMode = true;
      host.innerHTML = renderPanel();
      wireEvents(host);
    });
    host.querySelector("[data-qbank-edit]")?.addEventListener("click", () => {
      state.viewMode = false;
      host.innerHTML = renderPanel();
      wireEvents(host);
    });
    host.querySelector("[data-qbank-save]")?.addEventListener("click", () => savePack(host).catch((err) => alert(err.message)));
  }

  async function mount(container, options = {}) {
    if (!container) return;
    await ensureDeps();
    INST().renderScopeRequiredBanner?.(container);
    applyPrefill();
    if (options.prefill) Object.assign(state, options.prefill);
    state.viewMode = false;
    container.innerHTML = `<div class="aa-loading">Loading question bank…</div>`;
    const host = document.createElement("div");
    container.innerHTML = "";
    container.appendChild(host);
    try {
      await loadCatalog(host);
      host.innerHTML = renderPanel();
      wireEvents(host);
      INST().renderInstitutionChip?.(host.querySelector("[data-aa-qbank-root]") || host);
      await loadStrands(host);
      if (state.strand && state.sub_strand) await loadPack(host).catch(() => null);
    } catch (err) {
      host.innerHTML = `<div class="aa-error">${esc(err.message)}</div>`;
    }
  }

  global.IMIS_AA_QUESTION_BANK_EDITOR = { mount, sectionId: "question-bank", REV };
})(typeof window !== "undefined" ? window : globalThis);
