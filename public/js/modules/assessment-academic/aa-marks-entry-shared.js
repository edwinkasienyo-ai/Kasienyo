/**
 * IMIS Assessment & Academic — shared marks entry grid (summative/formative/practical/project)
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const SCOPE = () => global.IMIS_AA_SCOPE;
  const VIEW = () => global.IMIS_AA_SCOPED_VIEW;

  async function ensureDeps() {
    if (!VIEW()?.mountScopedScreen) {
      await AA().loadScript("/js/modules/assessment-academic/aa-scoped-view.js?v=aa-v12");
    }
  }

  async function paintRowsChunked(tbody, learners, la, start = 0, chunk = 35) {
    const slice = learners.slice(start, start + chunk);
    const frag = document.createDocumentFragment();
    for (const row of slice) {
      const tr = document.createElement("tr");
      tr.dataset.learnerId = String(row.learner_id);
      const current = row.marks?.[la] != null && row.marks[la] !== "" ? String(row.marks[la]) : "";
      tr.innerHTML = `
        <td>${AA().escapeHtml(row.full_name || "—")}</td>
        <td>${AA().escapeHtml(row.stream || "—")}</td>
        <td><input type="number" min="0" max="100" step="0.01" class="aa-mark-input" data-la="${AA().escapeHtml(la)}" value="${AA().escapeHtml(current)}" /></td>
        <td><button type="button" class="ax-btn ax-btn--process aa-mark-save">Save</button></td>`;
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    if (start + chunk < learners.length) {
      await new Promise((r) => requestAnimationFrame(r));
      return paintRowsChunked(tbody, learners, la, start + chunk, chunk);
    }
  }

  async function saveMark(scope, learner, la, marks, btn) {
    const instQ = SCOPE().instQ(scope.institution_id);
    const body = {
      batch_id: scope.batch_id,
      learner_id: learner.learner_id,
      learning_area: la,
      marks,
      grade: scope.grade,
      stream: learner.stream || scope.stream,
      learner_name: learner.full_name,
      skip_moderation_sync: true
    };
    btn.disabled = true;
    const t0 = Date.now();
    const url = `/api/assessment-academic/marks/save?${instQ.replace(/^&/, "")}`;
    let res = await AA().fetchAuth(url, { method: "POST", body: JSON.stringify(body) }).then((d) => ({
      ok: !d.error,
      d
    }));
    if (!res.ok && res.d.use_edit) {
      body.edit_mode = true;
      body.edit_reason = "Assessment & Academic update";
      res = await AA().fetchAuth(url, { method: "POST", body: JSON.stringify(body) }).then((d) => ({
        ok: !d.error,
        d
      }));
    }
    if (!res.ok || res.d.error) throw new Error(res.d.error || "Save failed");
    console.debug(`[assessment-academic] marks/save ${Date.now() - t0}ms`);
    btn.textContent = "Saved";
    setTimeout(() => {
      btn.textContent = "Save";
      btn.disabled = false;
    }, 1200);
  }

  async function loadGrid(scope, contentEl, title) {
    const data = await VIEW().fetchScopedJson("/api/assessment-academic/marks", scope);
    const las = data.learning_areas || [];
    const learners = data.learners || [];
    if (!learners.length) {
      contentEl.innerHTML = `<div class="aa-error">No learners registered for batch ${AA().escapeHtml(String(scope.batch_id))}, grade ${AA().escapeHtml(scope.grade)}. Choose a batch with a nominal roll (e.g. ET-SEL-001).</div>`;
      return;
    }
    if (!las.length) {
      contentEl.innerHTML = `<div class="aa-error">${learners.length} learners registered but no learning areas resolved. Check curriculum catalog for ${AA().escapeHtml(scope.grade)}.</div>`;
      return;
    }
    const marked = data.learners_with_marks ?? learners.filter((l) => Object.keys(l.marks || {}).length).length;
    contentEl.innerHTML = `
      <div class="aa-summary-grid">
        <div class="aa-summary-card"><span class="aa-summary-label">Registered</span><strong>${data.count}</strong></div>
        <div class="aa-summary-card"><span class="aa-summary-label">With marks</span><strong>${marked}</strong></div>
        <div class="aa-summary-card"><span class="aa-summary-label">Learning areas</span><strong>${las.length}</strong></div>
      </div>
      <div class="aa-me-toolbar reg-inline-row reg-inline-row--single-line">
        <div class="reg-field"><label>Learning area</label>
          <select data-aa-me-la>${las.map((la) => `<option value="${AA().escapeHtml(la)}">${AA().escapeHtml(la)}</option>`).join("")}</select>
        </div>
        <div class="reg-field reg-field--actions"><span class="small-note">${title}: ${data.elapsed_ms || "—"}ms</span></div>
      </div>
      <div class="table-wrap"><table class="data-table aa-marks-table"><thead><tr><th>Learner</th><th>Stream</th><th>Mark</th><th></th></tr></thead><tbody data-aa-me-tbody></tbody></table></div>`;
    const laSel = contentEl.querySelector("[data-aa-me-la]");
    const tbody = contentEl.querySelector("[data-aa-me-tbody]");
    async function renderLa(la) {
      tbody.innerHTML = "";
      await paintRowsChunked(tbody, learners, la);
      tbody.querySelectorAll(".aa-mark-save").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const tr = btn.closest("tr");
          const lid = Number(tr?.dataset.learnerId || 0);
          const learner = learners.find((l) => Number(l.learner_id) === lid);
          const input = tr?.querySelector(".aa-mark-input");
          const laName = input?.dataset.la || la;
          const val = input?.value;
          if (!learner) return;
          try {
            await saveMark(scope, learner, laName, val === "" ? null : Number(val), btn);
            if (learner.marks) learner.marks[laName] = val;
          } catch (err) {
            alert(err.message || String(err));
          }
        });
      });
    }
    laSel.addEventListener("change", () => renderLa(laSel.value));
    await renderLa(laSel.value);
  }

  async function mountMarksEntry(container, options, title, description) {
    await ensureDeps();
    return VIEW().mountScopedScreen(container, options, {
      title,
      description,
      loadContent: (scope, el) => loadGrid(scope, el, title)
    });
  }

  global.IMIS_AA_MARKS_ENTRY_SHARED = { mountMarksEntry, loadGrid, saveMark, paintRowsChunked };
})(typeof window !== "undefined" ? window : globalThis);
