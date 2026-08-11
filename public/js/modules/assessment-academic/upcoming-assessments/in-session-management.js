/**
 * Session Management — open / close / extend marks entry windows (native AA UI)
 */
(function (global) {
  "use strict";

  const REV = "592-session-full";
  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;

  const state = { filters: { academic_year: "", term: "", exam_session: "" }, selectedId: 0, meta: null };

  function esc(s) {
    return AA().escapeHtml(String(s ?? ""));
  }

  function instQ() {
    return INST().instQ(INST().resolveInstId()) || "";
  }

  function fmtDt(val) {
    if (!val) return "—";
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
  }

  function toInputLocal(val) {
    if (!val) return "";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function statusBadge(status) {
    const s = String(status || "inactive").toLowerCase();
    const cls = s === "active" ? "aa-badge--open" : s === "inactive" ? "aa-badge--closed" : "aa-badge--saved";
    return `<span class="aa-badge ${cls}">${esc(status)}</span>`;
  }

  function renderFilterRow(meta) {
    const years = meta?.academic_years || [];
    const terms = meta?.terms || ["Term 1", "Term 2", "Term 3"];
    const sessions = meta?.exam_sessions || [];
    const f = state.filters;
    const yearOpts = years.map((y) => `<option value="${esc(y)}"${y === f.academic_year ? " selected" : ""}>${esc(y)}</option>`).join("");
    const termOpts = terms.map((t) => `<option value="${esc(t)}"${t === f.term ? " selected" : ""}>${esc(t)}</option>`).join("");
    const sessionOpts = sessions.map((s) => `<option value="${esc(s)}"${s === f.exam_session ? " selected" : ""}>${esc(s)}</option>`).join("");
    return `
      <div class="aa-session-filter-row" data-aa-session-filters>
        <label>Academic year<select data-sess-year><option value="">All years</option>${yearOpts}</select></label>
        <label>Term<select data-sess-term><option value="">All terms</option>${termOpts}</select></label>
        <label>Exam session<select data-sess-session><option value="">All sessions</option>${sessionOpts}</select></label>
        <button type="button" class="ax-btn ax-btn--process" data-sess-apply-filter>Apply filter</button>
      </div>`;
  }

  function renderBatchRow(b, selectedId) {
    const win = b.entry_window || {};
    const sel = Number(b.id) === Number(selectedId);
    return `<tr data-batch-row data-id="${b.id}" class="${sel ? "aa-row-selected" : ""}">
      <td><input type="radio" name="aa-session-batch" value="${b.id}" ${sel ? "checked" : ""} aria-label="Select batch ${esc(b.batch_number)}" /></td>
      <td><code>${esc(b.batch_number)}</code></td>
      <td>${esc(b.academic_year)}</td>
      <td>${esc(b.term)}</td>
      <td>${esc(b.exam_session)}</td>
      <td>${statusBadge(b.status)}</td>
      <td>${fmtDt(win.start)}</td>
      <td>${fmtDt(win.end)}</td>
      <td class="aa-session-actions">
        <button type="button" class="ax-btn ax-btn--xs" data-act="activate" title="Activate batch">Activate</button>
        <button type="button" class="ax-btn ax-btn--xs" data-act="deactivate" title="Deactivate batch">Deactivate</button>
      </td>
    </tr>`;
  }

  function renderPanel(batches, selectedId) {
    const rows =
      (batches || []).map((b) => renderBatchRow(b, selectedId)).join("") ||
      `<tr><td colspan="9"><em>No batches for this institution — create one under Assessment Batch Generation.</em></td></tr>`;
    const sel = (batches || []).find((b) => Number(b.id) === Number(selectedId)) || batches[0];
    const win = sel?.entry_window || {};
    return `
      ${renderFilterRow(state.meta)}
      <div class="aa-session-list">
        <h4 class="aa-subhead aa-subhead--gold">Select a batch (click row or radio)</h4>
        <table class="dashboard-table aa-mini-table aa-batch-table">
          <thead><tr>
            <th></th><th>Batch number</th><th>Year</th><th>Term</th><th>Session</th><th>Status</th><th>Window start</th><th>Window end</th><th>Actions</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="aa-session-control" data-aa-session-control style="margin-top:14px">
        <h4 class="aa-subhead aa-subhead--gold">Assessment window</h4>
        ${sel ? `<p class="small-note">Selected: <strong>${esc(sel.batch_number)}</strong> (${esc(sel.status)})</p>` : `<p class="small-note">Select a batch from the table above.</p>`}
        <input type="hidden" data-session-batch-id value="${sel?.id || ""}" />
        <div class="aa-session-filter-row">
          <label>Assessment start<input type="datetime-local" data-session-start value="${toInputLocal(win.start)}" /></label>
          <label>Assessment end<input type="datetime-local" data-session-end value="${toInputLocal(win.end)}" /></label>
        </div>
        <div class="aa-session-btns">
          <button type="button" class="ax-btn ax-btn--process" data-session-open title="Open session window"><i class="fa fa-door-open"></i> Open window</button>
          <button type="button" class="ax-btn" data-session-close title="Close session"><i class="fa fa-door-closed"></i> Close session</button>
          <button type="button" class="ax-btn" data-session-extend title="Extend +7 days"><i class="fa fa-clock"></i> Extend session</button>
          <button type="button" class="ax-btn" data-session-reopen title="Reopen closed window"><i class="fa fa-rotate-left"></i> Reopen session</button>
          <button type="button" class="ax-btn" data-session-save title="Save dates only"><i class="fa fa-save"></i> Save dates</button>
        </div>
        <p class="small-note">When open, learners can be reported and appear for marks entry.</p>
        <div data-session-msg class="small-note" style="margin-top:8px"></div>
      </div>`;
  }

  async function loadMeta() {
    const q = instQ();
    state.meta = await AA().fetchJson(`/api/assessment-academic/catalog/meta?${q.replace(/^&/, "")}`);
    const def = state.meta?.defaults || {};
    if (!state.filters.academic_year) state.filters.academic_year = def.academic_year || "";
    if (!state.filters.term) state.filters.term = def.term || "";
    if (!state.filters.exam_session) state.filters.exam_session = def.exam_session || "";
  }

  async function loadBatches() {
    const q = instQ();
    const f = state.filters;
    const parts = ["batch_status=all"];
    if (f.academic_year) parts.push(`academic_year=${encodeURIComponent(f.academic_year)}`);
    if (f.term) parts.push(`term=${encodeURIComponent(f.term)}`);
    if (f.exam_session) parts.push(`exam_session=${encodeURIComponent(f.exam_session)}`);
    if (q) parts.push(q.replace(/^&/, ""));
    const data = await AA().fetchJson(`/api/assessment-academic/batches?${parts.join("&")}`);
    return (data.batches || []).map((b) => {
      let entry_window = {};
      try {
        const bj = typeof b.batch_json === "object" ? b.batch_json : JSON.parse(b.batch_json || "{}");
        entry_window = bj.entry_window || {};
      } catch (_) { /* skip */ }
      return { ...b, entry_window };
    });
  }

  async function postWindow(host, action, extra = {}) {
    const msg = host.querySelector("[data-session-msg]");
    const batchId = Number(host.querySelector("[data-session-batch-id]")?.value || 0);
    const start = host.querySelector("[data-session-start]")?.value || "";
    const end = host.querySelector("[data-session-end]")?.value || "";
    if (!batchId) {
      if (msg) msg.textContent = "Select a batch from the table first.";
      return;
    }
    if (msg) msg.textContent = "Saving…";
    try {
      const q = instQ();
      await AA().fetchAuth(`/api/assessment-academic/session/entry-window?${q.replace(/^&/, "")}`, {
        method: "POST",
        body: JSON.stringify({ batch_id: batchId, entry_start: start, entry_end: end, action, ...extra })
      });
      if (msg) msg.textContent = `Session ${action} saved successfully.`;
      await refresh(host, batchId);
    } catch (err) {
      if (msg) msg.textContent = err.message || String(err);
    }
  }

  async function batchAction(host, batchId, act) {
    const q = instQ();
    const path =
      act === "activate"
        ? `/api/assessment-academic/batches/${batchId}/activate`
        : `/api/assessment-academic/batches/${batchId}/deactivate`;
    await AA().fetchAuth(`${path}?${q.replace(/^&/, "")}`, { method: "POST", body: "{}" });
    await refresh(host, batchId);
  }

  function selectBatch(host, batches, id) {
    state.selectedId = Number(id || 0);
    const out = host.querySelector("[data-aa-session-out]");
    out.innerHTML = renderPanel(batches, state.selectedId);
    wireEvents(host, batches);
  }

  async function refresh(host, selectedId = null) {
    const out = host.querySelector("[data-aa-session-out]");
    out.innerHTML = `<div class="aa-loading">Loading batches…</div>`;
    try {
      if (!state.meta) await loadMeta();
      const batches = await loadBatches();
      const id = selectedId || state.selectedId || batches[0]?.id || 0;
      state.selectedId = Number(id);
      out.innerHTML = renderPanel(batches, state.selectedId);
      wireEvents(host, batches);
    } catch (err) {
      out.innerHTML = `<div class="aa-error">${esc(err.message || String(err))}</div>`;
    }
  }

  function wireEvents(host, batches) {
    host.querySelector("[data-sess-apply-filter]")?.addEventListener("click", () => {
      state.filters.academic_year = host.querySelector("[data-sess-year]")?.value || "";
      state.filters.term = host.querySelector("[data-sess-term]")?.value || "";
      state.filters.exam_session = host.querySelector("[data-sess-session]")?.value || "";
      state.selectedId = 0;
      void refresh(host);
    });

    host.querySelectorAll("[data-batch-row]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        selectBatch(host, batches, row.dataset.id);
      });
    });
    host.querySelectorAll('input[name="aa-session-batch"]').forEach((radio) => {
      radio.addEventListener("change", () => selectBatch(host, batches, radio.value));
    });

    host.querySelectorAll("[data-act]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const row = btn.closest("[data-batch-row]");
        const id = Number(row?.dataset.id || 0);
        btn.disabled = true;
        try {
          await batchAction(host, id, btn.dataset.act);
        } catch (err) {
          alert(err.message || String(err));
        } finally {
          btn.disabled = false;
        }
      });
    });

    host.querySelector("[data-session-open]")?.addEventListener("click", () => postWindow(host, "open", { open_window: true }));
    host.querySelector("[data-session-close]")?.addEventListener("click", () => postWindow(host, "close", { close_window: true }));
    host.querySelector("[data-session-extend]")?.addEventListener("click", () => {
      const endEl = host.querySelector("[data-session-end]");
      const cur = endEl?.value ? new Date(endEl.value) : new Date();
      cur.setDate(cur.getDate() + 7);
      if (endEl) endEl.value = toInputLocal(cur.toISOString());
      postWindow(host, "open", { open_window: true });
    });
    host.querySelector("[data-session-reopen]")?.addEventListener("click", () => postWindow(host, "open", { open_window: true, reopen: true }));
    host.querySelector("[data-session-save]")?.addEventListener("click", () => postWindow(host, "save"));
  }

  async function mount(container, options = {}) {
    if (!container) return;
    if (!INST()?.resolveInstId) {
      await AA().loadScript("/js/modules/assessment-academic/aa-institution-scope.js?v=592-ui");
    }
    INST().renderScopeRequiredBanner?.(container);
    state.selectedId = 0;
    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold" data-aa-session-root>
        <h3>Session Management</h3>
        <p class="small-note">Filter batches, select one, then open, close, extend or reopen the marks entry window.</p>
        <div data-aa-session-out><div class="aa-loading">Loading…</div></div>
      </div>`;
    await refresh(container);
  }

  global.IMIS_AA_UPCOMING_ASSESSMENTS_IN_SESSION_MANAGEMENT = { mount, sectionId: "in-session-management", REV };
})(typeof window !== "undefined" ? window : globalThis);
