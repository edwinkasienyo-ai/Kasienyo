/**
 * Learner Reporting — year → term → session → batch cascade, then legacy registration UI
 */
(function (global) {
  "use strict";

  const REV = "615-aa-planning-v2";
  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;

  const state = {
    catalog: null,
    year: "",
    term: "",
    session: "",
    batchId: ""
  };

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  function instQ() {
    return INST().instQ(INST().resolveInstId()) || "";
  }

  async function ensureDeps() {
    AA().injectStyles?.();
    if (!INST()?.resolveInstId) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${REV}`);
    }
    if (!BRIDGE()?.ensureLegacyExamDeps) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${REV}`);
    }
    await BRIDGE().ensureLegacyExamDeps();
  }

  function batchesForSelection() {
    const batches = state.catalog?.batches || [];
    return batches.filter((b) => {
      const y = String(b.academic_year || b.year_label || "").trim();
      const t = String(b.term || "").trim();
      const s = String(b.exam_session || b.exam_type || "").trim();
      if (state.year && y && y !== state.year) return false;
      if (state.term && t && t !== state.term) return false;
      if (state.session && s && s !== state.session) return false;
      return true;
    });
  }

  function renderFilters() {
    const years = state.catalog?.academic_years || [];
    const terms = state.catalog?.terms || ["Term 1", "Term 2", "Term 3"];
    const sessions = state.catalog?.exam_sessions || [];
    const batches = batchesForSelection();
    const yearOpts = years.map((y) => `<option value="${esc(y)}"${state.year === y ? " selected" : ""}>${esc(y)}</option>`).join("");
    const termOpts = terms.map((t) => `<option value="${esc(t)}"${state.term === t ? " selected" : ""}>${esc(t)}</option>`).join("");
    const sessionOpts = sessions.map((s) => `<option value="${esc(s)}"${state.session === s ? " selected" : ""}>${esc(s)}</option>`).join("");
    const batchOpts = batches
      .map(
        (b) =>
          `<option value="${esc(b.id)}"${String(state.batchId) === String(b.id) ? " selected" : ""}>${esc(b.batch_number || b.id)} · ${esc(b.exam_session || "")}</option>`
      )
      .join("");
    return `
      <div class="aa-lreg-filters aa-panel-readable" data-lreg-filters>
        <div class="aa-inline-filter-row">
          <label>Academic year<select data-lreg-year ${state.year ? "" : " autofocus"}>${yearOpts}</select></label>
          <label>Term<select data-lreg-term ${!state.year ? "disabled" : ""}>${termOpts}</select></label>
          <label>Exam session<select data-lreg-session ${!state.term ? "disabled" : ""}>${sessionOpts}</select></label>
          <label>Batch<select data-lreg-batch ${!state.session ? "disabled" : ""}><option value="">— select batch —</option>${batchOpts}</select></label>
        </div>
      </div>`;
  }

  async function loadCatalog() {
    const q = instQ();
    const [cat, batchResp] = await Promise.all([
      AA().fetchJson(`/api/assessment-academic/catalog/batch-generation?${q.replace(/^&/, "")}`),
      AA().fetchJson(`/api/assessment-academic/batches?${q.replace(/^&/, "")}`).catch(() => ({ batches: [] }))
    ]);
    state.catalog = { ...cat, batches: batchResp.batches || batchResp.items || [] };
    const def = state.catalog?.defaults || {};
    state.year = state.year || def.academic_year || state.catalog?.academic_years?.[0] || "";
    state.term = state.term || def.term || "Term 1";
    state.session = state.session || state.catalog?.exam_sessions?.[0] || "";
  }

  async function mountLegacy(host) {
    const legacyHost = host.querySelector("[data-lreg-legacy]");
    if (!legacyHost) return;
    if (!BRIDGE()?.mountLegacyWorkflowTab) return;
    await BRIDGE().mountLegacyWorkflowTab(legacyHost, "exam-learners-registration", {}, {
      title: "",
      description: "",
      embedMode: "section-only",
      preselectedBatchId: state.batchId
    });
  }

  function wireFilters(host) {
    const yearEl = host.querySelector("[data-lreg-year]");
    const termEl = host.querySelector("[data-lreg-term]");
    const sessionEl = host.querySelector("[data-lreg-session]");
    const batchEl = host.querySelector("[data-lreg-batch]");

    const repaint = () => {
      const filters = host.querySelector("[data-lreg-filters]");
      if (filters) filters.outerHTML = renderFilters();
      wireFilters(host);
    };

    host.querySelector("[data-lreg-year]")?.addEventListener("change", (e) => {
      state.year = e.target.value;
      state.term = "";
      state.session = "";
      state.batchId = "";
      repaint();
    });
    host.querySelector("[data-lreg-term]")?.addEventListener("change", (e) => {
      state.term = e.target.value;
      state.session = "";
      state.batchId = "";
      repaint();
    });
    host.querySelector("[data-lreg-session]")?.addEventListener("change", (e) => {
      state.session = e.target.value;
      state.batchId = "";
      repaint();
    });
    host.querySelector("[data-lreg-batch]")?.addEventListener("change", async (e) => {
      state.batchId = e.target.value;
      if (state.batchId) await mountLegacy(host);
    });

    if (termEl) termEl.disabled = !state.year;
    if (sessionEl) sessionEl.disabled = !state.term;
    if (batchEl) batchEl.disabled = !state.session;
  }

  async function mount(container) {
    if (!container) return;
    await ensureDeps();
    INST().renderScopeRequiredBanner?.(container);
    container.innerHTML = `<div class="aa-loading">Loading learner reporting…</div>`;
    try {
      await loadCatalog();
      container.innerHTML = `
        <div class="aa-lreg-embed aa-panel-readable" data-lreg-root>
          ${renderFilters()}
          <div data-lreg-legacy class="aa-lreg-legacy-host"><p class="small-note">Select academic year, term, exam session and batch to load learner reporting.</p></div>
        </div>`;
      wireFilters(container);
      if (state.batchId) await mountLegacy(container);
    } catch (err) {
      container.innerHTML = `<div class="aa-error">${esc(err.message)}</div>`;
    }
  }

  global.IMIS_AA_LEARNER_REPORTING = { mount, sectionId: "exam-learners-registration", REV };
})(typeof window !== "undefined" ? window : globalThis);
