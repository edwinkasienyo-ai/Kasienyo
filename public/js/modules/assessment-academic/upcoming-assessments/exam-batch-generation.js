/**
 * IMIS Assessment & Academic — Exam Batch Generation (native rebuild)
 */
(function (global) {
  "use strict";

  const REV = "611-aa-planning-perf";
  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;

  const state = {
    catalog: null,
    selectedGrades: new Set(),
    laCache: new Map(),
    variantCache: new Map(),
    picks: {},
    preview: null
  };

  async function ensureDeps() {
    AA().injectStyles?.();
    if (!INST()?.resolveInstId) {
      await AA().loadScript("/js/modules/assessment-academic/aa-institution-scope.js?v=584-aa-amendments");
    }
  }

  function instQ() {
    return INST().instQ(INST().resolveInstId()) || "";
  }

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  function resetPicks() {
    state.picks = {};
    state.preview = null;
  }

  async function loadCatalog() {
    const q = instQ();
    state.catalog = await AA().withTimeout(
      AA().fetchJson(`/api/assessment-academic/catalog/batch-generation?${q.replace(/^&/, "")}`),
      AA().SCOPED_LOAD_TIMEOUT_MS,
      "Batch generation catalog"
    );
    return state.catalog;
  }

  async function loadLearningAreas(grade) {
    const key = String(grade || "").trim();
    if (state.laCache.has(key)) return state.laCache.get(key);
    const q = instQ();
    const data = await AA().fetchJson(
      `/api/assessment-academic/catalog/learning-areas?grade=${encodeURIComponent(key)}&${q.replace(/^&/, "")}`
    );
    const las = Array.isArray(data.learning_areas) ? data.learning_areas : [];
    state.laCache.set(key, las);
    return las;
  }

  async function loadVariants(grade, la) {
    const key = `${grade}::${la}`;
    if (state.variantCache.has(key)) return state.variantCache.get(key);
    const data = await AA().fetchJson(
      `/api/assessment-academic/catalog/structure-variants?grade=${encodeURIComponent(grade)}&learning_area=${encodeURIComponent(la)}`
    );
    const variants = Array.isArray(data.variants) ? data.variants : [];
    state.variantCache.set(key, variants);
    return variants;
  }

  function ensureGradePick(grade) {
    if (!state.picks[grade]) state.picks[grade] = {};
    return state.picks[grade];
  }

  function renderForm(catalog) {
    const years = catalog.academic_years || [];
    const terms = catalog.terms || ["Term 1", "Term 2", "Term 3"];
    const sessions = catalog.exam_sessions || [];
    const def = catalog.defaults || {};
    const yearOpts = years
      .map((y) => `<option value="${esc(y)}"${y === def.academic_year ? " selected" : ""}>${esc(y)}</option>`)
      .join("");
    const termOpts = terms
      .map((t) => `<option value="${esc(t)}"${t === def.term ? " selected" : ""}>${esc(t)}</option>`)
      .join("");
    const sessionOpts = sessions.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("");
    const grades = ["__selected__", ...(catalog.institution_grades || [])];
    const gradeChips = grades
      .map((g) => {
        const label = g === "__selected__" ? "Selected (all grades + streams)" : g;
        return `<label class="aa-grade-chip"><input type="checkbox" data-aa-grade-pick value="${esc(g)}" /> ${esc(label)}</label>`;
      })
      .join("");
    const defYear = String(def.academic_year || "").trim();
    const defTerm = String(def.term || "").trim();
    return `
      <div class="aa-batch-form-row" data-aa-batch-form>
        <label>Academic year<select data-aa-batch-year required><option value="">Select…</option>${yearOpts}</select></label>
        <label>Term<select data-aa-batch-term required disabled><option value="">Select…</option>${termOpts}</select></label>
        <label>Assessment session<select data-aa-batch-session required disabled><option value="">Select…</option>${sessionOpts}</select></label>
        <label>Grade / scope<select data-aa-batch-grade-scope disabled><option value="">Multi-select below</option><option value="__selected__">Selected (all grades)</option>${(catalog.institution_grades || []).map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("")}</select></label>
      </div>
      <h4 class="aa-subhead aa-subhead--gold">Grades &amp; learning areas</h4>
      <p class="small-note">Select grade(s) or <strong>Selected</strong> for all grades with streams — learning areas expand below.</p>
      <div class="aa-grade-multiselect" data-aa-grade-multiselect>${gradeChips || "<em>No grades configured for this institution.</em>"}</div>
      <div data-aa-grade-blocks></div>
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="ax-btn ax-btn--process" data-aa-batch-confirm-preview disabled><i class="fa fa-check-circle"></i> Confirm selection</button>
        <button type="button" class="ax-btn ax-btn--process" data-aa-batch-generate disabled style="display:none"><i class="fa fa-barcode"></i> Generate assessment batch</button>
      </div>
      <div data-aa-batch-preview-wrap></div>
      <div data-aa-batch-list-wrap style="margin-top:20px"></div>`;
  }

  function renderBatchList(batches) {
    if (!batches?.length) {
      return `<h4 class="aa-subhead aa-subhead--gold">Existing batches</h4><p class="small-note"><em>No batches yet — generate one above.</em></p>`;
    }
    const rows = batches
      .map(
        (b) =>
          `<tr data-batch-id="${b.id}">
            <td><code>${esc(b.batch_number)}</code></td>
            <td>${esc(b.academic_year)}</td>
            <td>${esc(b.term)}</td>
            <td>${esc(b.exam_session)}</td>
            <td>${esc(b.grade)}</td>
            <td>${esc(b.status)}</td>
            <td>${esc(b.created_at ? new Date(b.created_at).toLocaleDateString() : "—")}</td>
            <td>
              <button type="button" class="ax-btn ax-btn--xs" data-aa-batch-edit title="Edit batch"><i class="fa fa-pen"></i></button>
              <button type="button" class="ax-btn ax-btn--xs" data-aa-batch-del title="Delete batch"><i class="fa fa-trash"></i></button>
            </td>
          </tr>`
      )
      .join("");
    return `<h4 class="aa-subhead aa-subhead--gold">Generated batches (newest first)</h4>
      <table class="dashboard-table aa-mini-table">
        <thead><tr><th>Batch number</th><th>Year</th><th>Term</th><th>Session</th><th>Scope</th><th>Status</th><th>Created</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="small-note">Batch format: <code>042-CS-001-26-27-02-A-ET-SEL</code> — institution · academic year · term (01|02|03) · district letter · session · grade scope.</p>`;
  }

  async function loadBatchList(host) {
    const wrap = host.closest("[data-aa-batch-root]")?.querySelector("[data-aa-batch-list-wrap]");
    if (!wrap) return;
    try {
      const q = instQ();
      const data = await AA().fetchJson(`/api/assessment-academic/batches?batch_status=all&${q.replace(/^&/, "")}`);
      wrap.innerHTML = renderBatchList(data.batches || []);
      wrap.querySelectorAll("[data-aa-batch-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.closest("tr")?.dataset.batchId;
          if (!id || !confirm("Delete this batch? Marks data will be removed.")) return;
          btn.disabled = true;
          try {
            const q2 = instQ();
            await AA().fetchAuth(`/api/assessment-academic/batches/${id}?force=1&${q2.replace(/^&/, "")}`, {
              method: "DELETE",
              body: "{}"
            });
            await loadBatchList(host);
          } catch (err) {
            alert(err.message || String(err));
            btn.disabled = false;
          }
        });
      });
    } catch (err) {
      wrap.innerHTML = `<div class="aa-error">${esc(err.message || String(err))}</div>`;
    }
  }

  function renderLaTable(grade, las, variantsByLa) {
    const gradePick = ensureGradePick(grade);
    const rows = las
      .map((la) => {
        const variants = variantsByLa[la] || [];
        const defaultKey = variants[0]?.key || "structured_ab";
        const pick = gradePick[la] || { enabled: false, variant: defaultKey };
        const opts = variants
          .map(
            (v) =>
              `<option value="${esc(v.key)}"${pick.variant === v.key ? " selected" : ""}>${esc(v.label)}</option>`
          )
          .join("");
        return `<tr data-aa-la-row data-grade="${esc(grade)}" data-la="${esc(la)}">
          <td><input type="checkbox" data-aa-la-enable ${pick.enabled ? "checked" : ""} /></td>
          <td>${esc(la)}</td>
          <td><select data-aa-la-structure ${pick.enabled ? "" : "disabled"}>${opts}</select></td>
        </tr>`;
      })
      .join("");
    return `<table class="aa-la-table dashboard-table">
      <thead><tr><th></th><th>Learning area</th><th>Structure</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  async function paintGradeBlock(host, grade) {
    const blocks = host.querySelector("[data-aa-grade-blocks]");
    if (!blocks) return;
    let block = blocks.querySelector(`[data-aa-grade-block="${CSS.escape(grade)}"]`);
    if (!block) {
      block = document.createElement("details");
      block.className = "aa-grade-block";
      block.dataset.aaGradeBlock = grade;
      block.open = true;
      block.innerHTML = `<summary>${esc(grade)}</summary><div data-aa-la-host><div class="aa-loading">Loading learning areas…</div></div>`;
      blocks.appendChild(block);
    }
    const laHost = block.querySelector("[data-aa-la-host]");
    try {
      const las = await loadLearningAreas(grade);
      const variantsByLa = {};
      await Promise.all(
        las.map(async (la) => {
          variantsByLa[la] = await loadVariants(grade, la);
          const gp = ensureGradePick(grade);
          if (!gp[la]) gp[la] = { enabled: false, variant: variantsByLa[la][0]?.key || "structured_ab" };
        })
      );
      laHost.innerHTML = las.length
        ? renderLaTable(grade, las, variantsByLa)
        : `<p class="small-note">No learning areas for ${esc(grade)}.</p>`;
    } catch (err) {
      laHost.innerHTML = `<div class="aa-error">${esc(err.message || String(err))}</div>`;
    }
  }

  async function syncGradeBlocks(host) {
    const blocks = host.querySelector("[data-aa-grade-blocks]");
    if (!blocks) return;
    const selected = [...state.selectedGrades];
    blocks.querySelectorAll("[data-aa-grade-block]").forEach((el) => {
      if (!selected.includes(el.dataset.aaGradeBlock)) el.remove();
    });
    for (const grade of selected) {
      await paintGradeBlock(host, grade);
    }
    updateGenerateBtn(host);
  }

  function collectPayload(host) {
    const form = host.querySelector("[data-aa-batch-form]");
    const academic_year = form?.querySelector("[data-aa-batch-year]")?.value || "";
    const term = form?.querySelector("[data-aa-batch-term]")?.value || "";
    const exam_session = form?.querySelector("[data-aa-batch-session]")?.value || "";
    const grades_catalog = [];
    const selected_grades = [];
    for (const grade of state.selectedGrades) {
      const las = [];
      const gp = state.picks[grade] || {};
      Object.keys(gp).forEach((la) => {
        const pick = gp[la];
        if (!pick?.enabled) return;
        const variants = state.variantCache.get(`${grade}::${la}`) || [];
        const variant = variants.find((v) => v.key === pick.variant) || variants[0] || {};
        las.push({
          learning_area: la,
          grade,
          enabled: true,
          variant_key: pick.variant,
          structure: variant.structure || "structured",
          sub_structure: variant.sub_structure || "ab",
          structure_label: variant.label || "",
          section_marks: {},
          total_marks: variant.structure === "unified" ? 100 : 80
        });
      });
      if (las.length) {
        grades_catalog.push({ grade, streams: [], learning_areas: las });
        selected_grades.push({ grade, streams: [] });
      }
    }
    return { academic_year, term, exam_session, grade: "__selected__", selected_grades, grades_catalog };
  }

  function validatePayload(payload) {
    if (!payload.academic_year) return "Select academic year.";
    if (!payload.term) return "Select term.";
    if (!payload.exam_session) return "Select exam session.";
    if (!payload.grades_catalog.length) return "Select at least one grade and one learning area.";
    return "";
  }

  function renderPreview(payload) {
    const rows = payload.grades_catalog
      .map((row) => {
        const las = row.learning_areas
          .map((la) => `<li>${esc(la.learning_area)} — ${esc(la.structure_label || la.variant_key)}</li>`)
          .join("");
        return `<li><strong>${esc(row.grade)}</strong><ul>${las}</ul></li>`;
      })
      .join("");
    return `
      <div class="aa-batch-preview" data-aa-batch-preview>
        <h4>Preview — confirm batch</h4>
        <ul>
          <li><strong>Academic year:</strong> ${esc(payload.academic_year)}</li>
          <li><strong>Term:</strong> ${esc(payload.term)}</li>
          <li><strong>Exam session:</strong> ${esc(payload.exam_session)}</li>
          <li><strong>Grades &amp; learning areas:</strong><ul>${rows}</ul></li>
        </ul>
        <p class="small-note">Confirming creates the batch and stores scope in <code>exam_batch_scope</code>. Cancel returns without creating a batch.</p>
        <div class="aa-batch-preview-actions">
          <button type="button" class="ax-btn ax-btn--process" data-aa-batch-confirm>Confirm &amp; create</button>
          <button type="button" class="ax-btn" data-aa-batch-cancel-preview>Cancel</button>
        </div>
      </div>`;
  }

  function updateGenerateBtn(host) {
    const confirmBtn = host.querySelector("[data-aa-batch-confirm-preview]");
    const genBtn = host.querySelector("[data-aa-batch-generate]");
    const payload = collectPayload(host);
    const err = validatePayload(payload);
    if (confirmBtn) confirmBtn.disabled = Boolean(err);
    if (genBtn) genBtn.disabled = Boolean(err);
  }

  async function expandSelectedAllGrades(host, catalog) {
    state.selectedGrades.clear();
    (catalog.institution_grades || []).forEach((g) => state.selectedGrades.add(g));
    await syncGradeBlocks(host);
  }

  function updateBatchFormCascade(host) {
    const form = host.querySelector("[data-aa-batch-form]");
    if (!form) return;
    const year = form.querySelector("[data-aa-batch-year]");
    const term = form.querySelector("[data-aa-batch-term]");
    const session = form.querySelector("[data-aa-batch-session]");
    const scope = form.querySelector("[data-aa-batch-grade-scope]");
    const gradeWrap = host.querySelector("[data-aa-grade-multiselect]");
    const yearOk = Boolean(String(year?.value || "").trim());
    const termOk = yearOk && Boolean(String(term?.value || "").trim());
    const sessionOk = termOk && Boolean(String(session?.value || "").trim());
    if (term) term.disabled = !yearOk;
    if (session) session.disabled = !termOk;
    if (scope) scope.disabled = !sessionOk;
    if (gradeWrap) {
      gradeWrap.classList.toggle("aa-grade-multiselect--disabled", !sessionOk);
      gradeWrap.querySelectorAll("input").forEach((inp) => {
        inp.disabled = !sessionOk;
      });
    }
  }

  function wireEvents(host) {
    updateBatchFormCascade(host);
    host.querySelector("[data-aa-batch-form]")?.addEventListener("change", (e) => {
      if (e.target.matches("[data-aa-batch-year], [data-aa-batch-term], [data-aa-batch-session]")) {
        updateBatchFormCascade(host);
        updateGenerateBtn(host);
      }
    });

    host.querySelector("[data-aa-batch-grade-scope]")?.addEventListener("change", async (e) => {
      const val = e.target.value;
      if (val === "__selected__") {
        const catalog = state.catalog || (await loadCatalog());
        await expandSelectedAllGrades(host, catalog);
        host.querySelectorAll("[data-aa-grade-pick]").forEach((cb) => {
          cb.checked = cb.value === "__selected__" || state.selectedGrades.has(cb.value);
        });
      } else if (val) {
        state.selectedGrades.clear();
        state.selectedGrades.add(val);
        await syncGradeBlocks(host);
      }
      updateGenerateBtn(host);
    });

    host.querySelector("[data-aa-grade-multiselect]")?.addEventListener("change", async (e) => {
      const cb = e.target.closest("[data-aa-grade-pick]");
      if (!cb) return;
      const grade = cb.value;
      if (grade === "__selected__") {
        if (cb.checked) {
          const catalog = state.catalog || (await loadCatalog());
          await expandSelectedAllGrades(host, catalog);
          host.querySelectorAll("[data-aa-grade-pick]").forEach((c) => {
            if (c.value !== "__selected__") c.checked = true;
          });
        } else {
          state.selectedGrades.clear();
          host.querySelectorAll("[data-aa-grade-pick]").forEach((c) => { c.checked = false; });
          host.querySelector("[data-aa-grade-blocks]").innerHTML = "";
        }
      } else if (cb.checked) state.selectedGrades.add(grade);
      else {
        state.selectedGrades.delete(grade);
        delete state.picks[grade];
      }
      void syncGradeBlocks(host);
    });

    host.querySelector("[data-aa-batch-confirm-preview]")?.addEventListener("click", () => {
      const payload = collectPayload(host);
      const err = validatePayload(payload);
      if (err) {
        alert(err);
        return;
      }
      state.preview = payload;
      const wrap = host.querySelector("[data-aa-batch-preview-wrap]");
      if (wrap) wrap.innerHTML = renderPreview(payload);
      const genBtn = host.querySelector("[data-aa-batch-generate]");
      if (genBtn) genBtn.style.display = "";
    });

    host.addEventListener("change", (e) => {
      const laRow = e.target.closest("[data-aa-la-row]");
      if (!laRow) return;
      const grade = laRow.dataset.grade;
      const la = laRow.dataset.la;
      const gp = ensureGradePick(grade);
      if (e.target.matches("[data-aa-la-enable]")) {
        gp[la] = gp[la] || { enabled: false, variant: "structured_ab" };
        gp[la].enabled = e.target.checked;
        const sel = laRow.querySelector("[data-aa-la-structure]");
        if (sel) sel.disabled = !e.target.checked;
      }
      if (e.target.matches("[data-aa-la-structure]")) {
        gp[la] = gp[la] || { enabled: true, variant: e.target.value };
        gp[la].variant = e.target.value;
      }
      updateGenerateBtn(host);
    });

    host.querySelector("[data-aa-batch-generate]")?.addEventListener("click", () => {
      const payload = collectPayload(host);
      const err = validatePayload(payload);
      if (err) {
        alert(err);
        return;
      }
      state.preview = payload;
      const wrap = host.querySelector("[data-aa-batch-preview-wrap]");
      if (wrap) wrap.innerHTML = renderPreview(payload);
    });

    host.addEventListener("click", async (e) => {
      if (e.target.matches("[data-aa-batch-cancel-preview]")) {
        state.preview = null;
        const wrap = host.querySelector("[data-aa-batch-preview-wrap]");
        if (wrap) wrap.innerHTML = "";
        return;
      }
      if (!e.target.matches("[data-aa-batch-confirm]")) return;
      if (!state.preview) return;
      const btn = e.target;
      btn.disabled = true;
      btn.textContent = "Creating…";
      try {
        const q = instQ();
        const res = await AA().fetchAuth(`/api/assessment-academic/batches/manual-generate?${q.replace(/^&/, "")}`, {
          method: "POST",
          body: JSON.stringify(state.preview)
        });
        const wrap = host.querySelector("[data-aa-batch-preview-wrap]");
        if (wrap) {
          wrap.innerHTML = `<div class="aa-panel" style="border-left:4px solid #C9A227;padding:12px;margin-top:12px">
            <strong>Batch created:</strong> ${esc(res.batch_number || res.id)}<br/>
            <span class="small-note">${esc(res.message || "")} Scope rows: ${esc(res.scope_rows ?? "—")}</span>
          </div>`;
        }
        state.preview = null;
        resetPicks();
        state.selectedGrades.clear();
        host.querySelector("[data-aa-grade-multiselect]")
          ?.querySelectorAll("[data-aa-grade-pick]")
          .forEach((cb) => { cb.checked = false; });
        host.querySelector("[data-aa-grade-blocks]").innerHTML = "";
        await loadBatchList(host);
      } catch (err) {
        alert(err.message || String(err));
        btn.disabled = false;
        btn.textContent = "Confirm & create";
      }
    });

    host.querySelectorAll("[data-aa-batch-form-row] select, [data-aa-batch-form] select").forEach((sel) => {
      sel.addEventListener("change", () => updateGenerateBtn(host));
    });
  }

  async function mount(container, options = {}) {
    if (!container) return;
    await ensureDeps();
    INST().renderScopeRequiredBanner?.(container);
    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold" data-aa-batch-root>
        <h3>Assessment Batch Generation</h3>
        <p class="small-note">Generate assessment batches per academic year, term, session and grade. Only selected learning areas appear in marks entry and reports.</p>
        <div data-aa-batch-out><div class="aa-loading">Loading catalog…</div></div>
      </div>`;
    const root = container.querySelector("[data-aa-batch-root]");
    const out = root.querySelector("[data-aa-batch-out]");
    try {
      const catalog = await loadCatalog();
      resetPicks();
      state.selectedGrades.clear();
      out.innerHTML = renderForm(catalog);
      wireEvents(out);
      await loadBatchList(out);
    } catch (err) {
      out.innerHTML = `<div class="aa-error">${esc(err.message || String(err))}</div>`;
    }
  }

  global.IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_BATCH_GENERATION = { mount, sectionId: "exam-batch-generation", REV };
})(typeof window !== "undefined" ? window : globalThis);
