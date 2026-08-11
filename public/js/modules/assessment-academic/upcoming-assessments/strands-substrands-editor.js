/**

 * Strands & Sub-strands — register, edit, delete only (no questions/outcomes here)

 */

(function (global) {

  "use strict";



  const REV = "618-aa-qbank-consolidate";

  const AA = () => global.IMIS_AA_SHARED;

  const INST = () => global.IMIS_AA_INST_SCOPE;

  const CATALOG = () => global.IMIS_AA_PLANNING_CATALOG;



  const state = {

    grade: "",

    learning_area: "",

    grades: [],

    learningAreas: [],

    strands: [],

    source: "",

    viewMode: false,

    lasByGrade: {}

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

    if (!CATALOG()?.loadPlanningCatalog) {

      await AA().loadScript(`/js/modules/assessment-academic/aa-planning-catalog.js?v=${REV}`);

    }

  }



  function iconBtn(cls, icon, title, dataAttr, value) {

    const attr = dataAttr ? ` data-${dataAttr}="${esc(value ?? "")}"` : "";

    return `<button type="button" class="aa-icon-btn ${cls}" title="${esc(title)}"${attr}><i class="fa ${icon}"></i></button>`;

  }



  function renderStrandRows() {

    if (!state.strands.length) {

      return `<p class="aa-strands-empty">No strands registered for this grade and learning area. Use <strong>Add strand</strong> below.</p>`;

    }

    return state.strands

      .map(

        (strand, si) => `

      <div class="aa-strand-block" data-strand-index="${si}">

        <div class="aa-strand-block__head">

          <span class="aa-strand-block__label">Strand ${si + 1}</span>

          <input type="text" class="aa-strand-name" data-strand-name value="${esc(strand.name)}" placeholder="Strand name" ${state.viewMode ? "readonly" : ""} />

          ${state.viewMode ? "" : `${iconBtn("aa-icon-btn--edit", "fa-pen", "Edit strand", "strand-edit", si)}${iconBtn("aa-icon-btn--delete", "fa-trash", "Delete strand", "strand-del", si)}${iconBtn("aa-icon-btn--save", "fa-save", "Save strand", "strand-save", si)}`}

        </div>

        <div class="aa-substrand-list" data-substrand-list="${si}">

          <div class="aa-substrand-list__title">Sub-strands for this strand (${(strand.sub_strands || []).length})</div>

          ${(strand.sub_strands || [])

            .map(

              (sub, sj) => `

            <div class="aa-substrand-row" data-sub-index="${sj}">

              <span class="aa-substrand-row__num">${sj + 1}.</span>

              <input type="text" class="aa-sub-name" data-sub-name value="${esc(sub.name)}" placeholder="Sub-strand name" ${state.viewMode ? "readonly" : ""} />

              ${state.viewMode ? "" : `${iconBtn("aa-icon-btn--edit", "fa-pen", "Edit sub-strand", "sub-edit", `${si}-${sj}`)}${iconBtn("aa-icon-btn--delete", "fa-times", "Delete sub-strand", "sub-del", `${si}-${sj}`)}${iconBtn("aa-icon-btn--save", "fa-save", "Save sub-strand", "sub-save", `${si}-${sj}`)}`}

            </div>`

            )

            .join("")}

          ${state.viewMode ? "" : `<button type="button" class="aa-text-btn" data-sub-add="${si}"><i class="fa fa-plus"></i> Add sub-strand</button>`}

        </div>

      </div>`

      )

      .join("");

  }



  function gradeOptions() {

    const opts = [`<option value=""${!state.grade ? " selected" : ""}>— select grade —</option>`];

    (state.grades || []).forEach((g) => {

      opts.push(`<option value="${esc(g)}"${state.grade === g ? " selected" : ""}>${esc(g)}</option>`);

    });

    return opts.join("");

  }



  function laOptions() {

    const opts = [`<option value=""${!state.learning_area ? " selected" : ""}>— select learning area —</option>`];

    (state.learningAreas || []).forEach((la) => {

      opts.push(`<option value="${esc(la)}"${state.learning_area === la ? " selected" : ""}>${esc(la)}</option>`);

    });

    return opts.join("");

  }



  function renderPanel() {

    const disabled = state.viewMode ? "disabled" : "";

    const scopeNote = !INST().resolveInstId()

      ? `<p class="aa-warn-banner">Select an institution on the Enterprise dashboard, then reload this tab.</p>`

      : "";

    return `

      <div class="aa-strands-editor aa-panel-readable" data-aa-strands-root>

        <div class="module-header-card">

          <h3><i class="fa fa-sitemap"></i> Strands &amp; Sub-strands Registration</h3>

          <p class="small-note">Register, amend or delete strands and sub-strands only. Each strand holds its own sub-strands. Add questions in <strong>Exam Generation → Question Bank</strong>.</p>

        </div>

        ${scopeNote}

        <div class="aa-inline-filter-row">

          <label>Grade<select data-strands-grade ${disabled}>${gradeOptions()}</select></label>

          <label>Learning area<select data-strands-la ${disabled}>${laOptions()}</select></label>

          <div class="aa-icon-toolbar">

            ${iconBtn("aa-icon-btn--load", "fa-sync", "Load", "strands-load")}

            ${state.viewMode ? iconBtn("aa-icon-btn--edit", "fa-pen", "Edit mode", "strands-edit") : iconBtn("aa-icon-btn--view", "fa-eye", "View mode", "strands-view")}

            ${state.viewMode ? "" : iconBtn("aa-icon-btn--save", "fa-save", "Save all", "strands-save-all")}

          </div>

        </div>

        <p class="small-note aa-strands-source">Source: ${esc(state.source || "—")}</p>

        <div class="aa-strands-body" data-strands-body>${renderStrandRows()}</div>

        ${state.viewMode ? "" : `<button type="button" class="aa-text-btn" data-strands-add><i class="fa fa-plus"></i> Add strand</button>`}

      </div>`;

  }



  function readStrandsFromDom(host) {

    const blocks = host.querySelectorAll("[data-strand-index]");

    const strands = [];

    blocks.forEach((block) => {

      const name = block.querySelector("[data-strand-name]")?.value?.trim();

      if (!name) return;

      const subs = [];

      block.querySelectorAll(".aa-substrand-row").forEach((row) => {

        const subName = row.querySelector("[data-sub-name]")?.value?.trim();

        if (subName) subs.push({ name: subName });

      });

      strands.push({ name, sub_strands: subs });

    });

    return strands;

  }



  async function loadCatalog(host) {

    const catalog = await CATALOG().loadPlanningCatalog();

    state.grades = catalog.grades || [];

    state.lasByGrade = catalog.lasByGrade || {};

    if (!state.grade && state.grades.length) state.grade = catalog.grade || state.grades[0];

    state.learningAreas = state.grade

      ? await CATALOG().fetchLearningAreas(state.grade, state.lasByGrade)

      : catalog.learningAreas || [];

    if (!state.learning_area && state.learningAreas.length) {

      state.learning_area = catalog.learning_area || state.learningAreas[0];

    }

    host.innerHTML = renderPanel();

    INST().renderInstitutionChip?.(host.querySelector("[data-aa-strands-root]") || host);

    wireEvents(host);

  }



  async function loadStrands(host, opts = {}) {

    const silent = Boolean(opts.silent);

    if (!state.grade || !state.learning_area) {

      state.strands = [];

      state.source = "—";

      const body = host.querySelector("[data-strands-body]");

      if (body) body.innerHTML = renderStrandRows();

      const src = host.querySelector(".aa-strands-source");

      if (src) src.textContent = "Source: —";

      if (!silent) {

        alert("Select grade and learning area, then click Load.");

      }

      return;

    }

    const q = instQ();

    const data = await AA().fetchJson(

      `/api/assessment-academic/curriculum/strands-editor?grade=${encodeURIComponent(state.grade)}&learning_area=${encodeURIComponent(state.learning_area)}&${q.replace(/^&/, "")}`

    );

    state.strands = Array.isArray(data.strands) ? data.strands : [];

    const lasRaw = data.allowed_learning_areas;

    if (Array.isArray(lasRaw) && lasRaw.length) state.learningAreas = lasRaw;

    state.source = data.source || "loaded";

    const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

    const srcEl = host.querySelector("[data-strands-source]") || host.querySelector(".aa-strands-source");
    if (srcEl) srcEl.textContent = `Source: ${state.source || "—"}`;

  }



  async function saveAll(host) {

    if (!state.grade || !state.learning_area) {

      alert("Select grade and learning area first.");

      return;

    }

    state.strands = readStrandsFromDom(host);

    const q = instQ();

    const result = await AA().fetchAuth(`/api/assessment-academic/curriculum/strands-editor/save?${q.replace(/^&/, "")}`, {

      method: "POST",

      body: JSON.stringify({ grade: state.grade, learning_area: state.learning_area, strands: state.strands })

    });

    alert(result.message || "Saved.");

    await loadStrands(host);

  }



  async function saveSubRow(host, si, sj) {

    const block = host.querySelector(`[data-strand-index="${si}"]`);

    const strandName = block?.querySelector("[data-strand-name]")?.value?.trim();

    const subRow = block?.querySelector(`[data-sub-index="${sj}"]`);

    const subName = subRow?.querySelector("[data-sub-name]")?.value?.trim();

    if (!strandName || !subName) {

      alert("Strand and sub-strand names are required.");

      return;

    }

    const q = instQ();

    const result = await AA().fetchAuth(`/api/assessment-academic/curriculum/strands-editor/entry?${q.replace(/^&/, "")}`, {

      method: "POST",

      body: JSON.stringify({

        grade: state.grade,

        learning_area: state.learning_area,

        strand: strandName,

        sub_strand: subName

      })

    });

    alert(result.message || "Saved.");

    await loadStrands(host);

  }



  async function deleteSubRow(host, si, sj) {

    if (!confirm("Delete this sub-strand?")) return;

    const block = host.querySelector(`[data-strand-index="${si}"]`);

    const strandName = block?.querySelector("[data-strand-name]")?.value?.trim();

    const subRow = block?.querySelector(`[data-sub-index="${sj}"]`);

    const subName = subRow?.querySelector("[data-sub-name]")?.value?.trim();

    const q = instQ();

    await AA().fetchAuth(`/api/assessment-academic/curriculum/strands-editor/entry/delete?${q.replace(/^&/, "")}`, {

      method: "POST",

      body: JSON.stringify({

        grade: state.grade,

        learning_area: state.learning_area,

        strand: strandName,

        sub_strand: subName

      })

    });

    state.strands = readStrandsFromDom(host);

    state.strands[si]?.sub_strands?.splice(sj, 1);

    const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

    wireEvents(host);

  }



  function wireEvents(host) {

    host.querySelector("[data-strands-grade]")?.addEventListener("change", async (e) => {

      state.grade = e.target.value;

      state.learning_area = "";

      state.strands = [];

      state.learningAreas = state.grade

        ? await CATALOG().fetchLearningAreas(state.grade, state.lasByGrade)

        : [];

      state.learning_area = state.learningAreas[0] || "";

      host.querySelector("[data-strands-la]").innerHTML = laOptions();

      const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

      if (state.grade && state.learning_area) await loadStrands(host, { silent: true });

    });

    host.querySelector("[data-strands-la]")?.addEventListener("change", async (e) => {

      state.learning_area = e.target.value;

      if (state.grade && state.learning_area) await loadStrands(host, { silent: true });

    });

    host.querySelector("[data-strands-load]")?.addEventListener("click", () => loadStrands(host).catch((err) => alert(err.message)));

    host.querySelector("[data-strands-view]")?.addEventListener("click", () => {

      state.viewMode = true;

      host.innerHTML = renderPanel();

      wireEvents(host);

      const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

    });

    host.querySelector("[data-strands-edit]")?.addEventListener("click", () => {

      state.viewMode = false;

      host.innerHTML = renderPanel();

      wireEvents(host);

      const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

    });

    host.querySelector("[data-strands-save-all]")?.addEventListener("click", () => saveAll(host).catch((err) => alert(err.message)));

    host.querySelector("[data-strands-add]")?.addEventListener("click", () => {

      state.strands = readStrandsFromDom(host);

      state.strands.push({ name: "", sub_strands: [{ name: "" }] });

      const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

      wireEvents(host);

    });

    host.addEventListener("click", (e) => {

      const addSub = e.target.closest("[data-sub-add]");

      if (addSub) {

        const si = Number(addSub.dataset.subAdd);

        state.strands = readStrandsFromDom(host);

        state.strands[si].sub_strands = state.strands[si].sub_strands || [];

        state.strands[si].sub_strands.push({ name: "" });

        const bodyEl = host.querySelector("[data-strands-body]");
    if (bodyEl) bodyEl.innerHTML = renderStrandRows();

        wireEvents(host);

        return;

      }

      const subSave = e.target.closest("[data-sub-save]");

      if (subSave) {

        const [si, sj] = String(subSave.dataset.subSave).split("-").map(Number);

        saveSubRow(host, si, sj).catch((err) => alert(err.message));

        return;

      }

      const subDel = e.target.closest("[data-sub-del]");

      if (subDel) {

        const [si, sj] = String(subDel.dataset.subDel).split("-").map(Number);

        deleteSubRow(host, si, sj).catch((err) => alert(err.message));

      }

    });

  }



  async function mount(container) {

    if (!container) return;

    await ensureDeps();

    INST().renderScopeRequiredBanner?.(container);

    state.viewMode = false;

    container.innerHTML = `<div class="aa-loading">Loading strands catalogue…</div>`;

    const wrap = document.createElement("div");

    container.innerHTML = "";

    container.appendChild(wrap);

    try {

      await loadCatalog(wrap);

      if (state.grade && state.learning_area) {

        await loadStrands(wrap, { silent: true });

      }

    } catch (err) {

      wrap.innerHTML = `<div class="aa-error">${esc(err.message)}</div>`;

    }

  }



  global.IMIS_AA_STRANDS_SUBSTRANDS_EDITOR = { mount, sectionId: "strands-substrands", REV };

})(typeof window !== "undefined" ? window : globalThis);


