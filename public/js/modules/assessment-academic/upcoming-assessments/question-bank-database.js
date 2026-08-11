/**
 * Question Bank Database — browse, view, edit, delete saved question packs
 */
(function (global) {
  "use strict";

  const REV = "618-aa-qbank-consolidate";
  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;
  const CATALOG = () => global.IMIS_AA_PLANNING_CATALOG;

  const state = { grade: "", grades: [], packs: [] };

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
    if (!CATALOG()?.fetchGrades) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-planning-catalog.js?v=${REV}`);
    }
  }

  function iconBtn(cls, icon, title, dataAttr, val) {
    return `<button type="button" class="aa-icon-btn ${cls}" data-${dataAttr}="${esc(val)}" title="${esc(title)}"><i class="fa ${icon}"></i></button>`;
  }

  function packKey(p) {
    return [p.grade, p.learning_area, p.strand, p.sub_strand, p.structure_tag].join("\u001E");
  }

  function renderRows() {
    if (!state.packs.length) {
      return `<tr><td colspan="7" class="aa-empty-cell">No saved question packs${state.grade ? ` for ${esc(state.grade)}` : ""}.</td></tr>`;
    }
    return state.packs
      .map((p) => {
        const key = packKey(p);
        const structs = (p.structures || []).join(", ") || p.structure_tag;
        return `<tr>
          <td>${esc(p.grade)}</td>
          <td>${esc(p.learning_area)}</td>
          <td>${esc(p.strand)}</td>
          <td>${esc(p.sub_strand)}</td>
          <td>${esc(structs)}</td>
          <td>${esc(p.question_count)}</td>
          <td class="aa-icon-cell">
            ${iconBtn("aa-icon-btn--view", "fa-eye", "View in Question Bank", "qdb-edit", key)}
            ${iconBtn("aa-icon-btn--delete", "fa-trash", "Delete pack", "qdb-del", key)}
          </td>
        </tr>`;
      })
      .join("");
  }

  function renderPanel() {
    const gradeOpts = [`<option value="">All grades</option>`]
      .concat((state.grades || []).map((g) => `<option value="${esc(g)}"${state.grade === g ? " selected" : ""}>${esc(g)}</option>`))
      .join("");
    return `
      <div class="aa-qbank-db aa-panel-readable" data-aa-qbank-db-root>
        <div class="module-header-card">
          <h3><i class="fa fa-database"></i> Question Bank Database</h3>
          <p class="small-note">Saved questions per grade, learning area, strand, sub-strand and structure. Edit opens Question Bank with fields pre-filled.</p>
        </div>
        <div class="aa-inline-filter-row">
          <label>Grade filter<select data-qdb-grade>${gradeOpts}</select></label>
          ${iconBtn("aa-icon-btn--load", "fa-sync", "Refresh", "qdb-load", "1")}
        </div>
        <div class="aa-table-wrap">
          <table class="dashboard-table aa-mini-table">
            <thead><tr><th>Grade</th><th>Learning area</th><th>Strand</th><th>Sub-strand</th><th>Structure</th><th>Qs</th><th></th></tr></thead>
            <tbody data-qdb-body>${renderRows()}</tbody>
          </table>
        </div>
      </div>`;
  }

  async function loadGrades() {
    const { grades } = await CATALOG().fetchGrades();
    state.grades = grades || [];
  }

  async function loadPacks(host) {
    const q = instQ();
    if (!INST().resolveInstId()) {
      throw new Error("Institution required. Select an institution on the Enterprise dashboard, then retry.");
    }
    const gradeQ = state.grade ? `&grade=${encodeURIComponent(state.grade)}` : "";
    const data = await AA().fetchJson(`/api/assessment-academic/question-bank/database?${q.replace(/^&/, "")}${gradeQ}`);
    state.packs = Array.isArray(data.packs) ? data.packs : [];
    const body = host.querySelector("[data-qdb-body]");
    if (body) body.innerHTML = renderRows();
    wireRowEvents(host);
  }

  function findPack(key) {
    return state.packs.find((p) => packKey(p) === key);
  }

  function openInQuestionBank(pack) {
    sessionStorage.setItem(
      "imis_aa_qbank_prefill",
      JSON.stringify({
        grade: pack.grade,
        learning_area: pack.learning_area,
        strand: pack.strand,
        sub_strand: pack.sub_strand,
        structures: pack.structures || []
      })
    );
    sessionStorage.setItem("imis_aa_exam_generation_tab", "question-bank");
    const tabBtn = document.querySelector('.aa-exam-gen-embed .aa-horiz-tab[data-exam-tab="question-bank"]')
      || document.querySelector('.aa-horiz-tab[data-exam-tab="question-bank"]');
    if (tabBtn) tabBtn.click();
    else alert("Switch to Exam Generation → Question Bank to edit this pack.");
  }

  async function deletePack(pack) {
    if (!confirm(`Delete ${pack.question_count} question(s) for ${pack.sub_strand}?`)) return;
    const q = instQ();
    await AA().fetchAuth(`/api/assessment-academic/question-bank/database/delete?${q.replace(/^&/, "")}`, {
      method: "POST",
      body: JSON.stringify({
        grade: pack.grade,
        learning_area: pack.learning_area,
        strand: pack.strand,
        sub_strand: pack.sub_strand,
        structures: pack.structures || []
      })
    });
  }

  function wireRowEvents(host) {
    host.querySelectorAll("[data-qdb-edit]").forEach((btn) => {
      btn.onclick = () => {
        const pack = findPack(btn.dataset.qdbEdit);
        if (pack) openInQuestionBank(pack);
      };
    });
    host.querySelectorAll("[data-qdb-del]").forEach((btn) => {
      btn.onclick = () => {
        const pack = findPack(btn.dataset.qdbDel);
        if (!pack) return;
        deletePack(pack)
          .then(() => loadPacks(host))
          .catch((err) => alert(err.message));
      };
    });
  }

  function wireEvents(host) {
    host.querySelector("[data-qdb-grade]")?.addEventListener("change", (e) => {
      state.grade = e.target.value;
      loadPacks(host).catch((err) => alert(err.message));
    });
    host.querySelector("[data-qdb-load]")?.addEventListener("click", () => {
      loadPacks(host).catch((err) => alert(err.message));
    });
  }

  async function mount(container) {
    if (!container) return;
    await ensureDeps();
    INST().renderScopeRequiredBanner?.(container);
    container.innerHTML = `<div class="aa-loading">Loading question bank database…</div>`;
    const host = document.createElement("div");
    container.innerHTML = "";
    container.appendChild(host);
    try {
      await loadGrades();
      host.innerHTML = renderPanel();
      wireEvents(host);
      await loadPacks(host);
    } catch (err) {
      host.innerHTML = `<div class="aa-error">${esc(err.message)}</div>`;
    }
  }

  global.IMIS_AA_QUESTION_BANK_DATABASE = { mount, sectionId: "question-bank-database", REV };
})(typeof window !== "undefined" ? window : globalThis);
