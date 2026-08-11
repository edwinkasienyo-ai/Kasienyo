/**
 * IMIS Assessment & Academic — shared Batch / Grade / Stream selector bar
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;

  function authHeaders() {
    return AA().authHeaders();
  }

  async function fetchJson(url) {
    return AA().fetchJson(url);
  }

  function resolveInstId(options = {}) {
    return INST()?.resolveInstId?.(options) || Number(options.institution_id || global.portalContext?.institution_id || 0) || 0;
  }

  function instQ(instId) {
    return INST()?.instQ?.(instId, true) || "";
  }

  function optionHtml(value, label, selected) {
    const sel = String(selected) === String(value) ? " selected" : "";
    return `<option value="${AA().escapeHtml(String(value))}"${sel}>${AA().escapeHtml(label)}</option>`;
  }

  function batchLabel(b) {
    const parts = [b.batch_number || `#${b.id}`];
    if (b.term) parts.push(b.term);
    if (b.status && b.status !== "active") parts.push(`[${b.status}]`);
    const counts = [];
    if (b.registrations) counts.push(`${b.registrations} reg`);
    if (b.learners_with_marks) counts.push(`${b.learners_with_marks} marks`);
    if (counts.length) parts.push(`(${counts.join(", ")})`);
    return parts.join(" · ");
  }

  async function mountScopeBar(mountEl, options = {}) {
    if (!mountEl) return null;
    if (!INST()?.resolveInstId) {
      await AA().loadScript("/js/modules/assessment-academic/aa-institution-scope.js?v=aa-v12");
    }

    const instId = resolveInstId(options);
    const showStream = options.showStream !== false;

    mountEl.innerHTML = `
      <div data-aa-scope-inner>
        <div class="aa-scope-bar aa-scope-bar--form reg-inline-row reg-inline-row--single-line">
          <div class="reg-field"><label>Batch</label><select data-aa-scope-batch disabled><option>Loading…</option></select></div>
          <div class="reg-field"><label>Grade / Form</label><select data-aa-scope-grade disabled><option value="">Select batch first</option></select></div>
          ${showStream ? `<div class="reg-field"><label>Stream</label><select data-aa-scope-stream disabled><option value="">All streams</option></select></div>` : ""}
          <div class="reg-field reg-field--actions"><button type="button" class="ax-btn ax-btn--process" data-aa-scope-apply disabled>Apply</button></div>
        </div>
        <p class="small-note" data-aa-scope-hint></p>
      </div>`;

    INST()?.renderInstitutionChip?.(mountEl);

    if (!instId) {
      INST()?.renderScopeRequiredBanner?.(mountEl);
      mountEl.querySelector("[data-aa-scope-inner]").innerHTML = "";
      return {
        getScope: () => ({ batch_id: 0, grade: "", stream: "", institution_id: 0, batch_number: "" }),
        setScope: async () => {},
        refresh: async () => mountScopeBar(mountEl, options)
      };
    }

    const inner = mountEl.querySelector("[data-aa-scope-inner]");
    const batchSel = inner.querySelector("[data-aa-scope-batch]");
    const gradeSel = inner.querySelector("[data-aa-scope-grade]");
    const streamSel = inner.querySelector("[data-aa-scope-stream]");
    const applyBtn = inner.querySelector("[data-aa-scope-apply]");
    const hintEl = inner.querySelector("[data-aa-scope-hint]");

    let batches = [];
    let current = {
      batch_id: Number(options.batch_id || options.batchId || 0) || 0,
      grade: String(options.grade || "").trim(),
      stream: String(options.stream || "").trim(),
      institution_id: instId
    };

    function emitChange() {
      if (typeof options.onChange === "function") {
        options.onChange({
          batch_id: current.batch_id,
          grade: current.grade,
          stream: current.stream,
          institution_id: instId,
          batch_number: batches.find((b) => Number(b.id) === Number(current.batch_id))?.batch_number || ""
        });
      }
    }

    async function loadGrades() {
      if (!current.batch_id) {
        gradeSel.innerHTML = `<option value="">Select batch first</option>`;
        gradeSel.disabled = true;
        return;
      }
      gradeSel.disabled = true;
      gradeSel.innerHTML = `<option>Loading grades…</option>`;
      const data = await AA().withTimeout(
        fetchJson(`/api/assessment-academic/scope/grades?batch_id=${current.batch_id}${instQ(instId)}`),
        60000,
        "Load grades"
      );
      const grades = data.grades || [];
      gradeSel.innerHTML =
        grades.map((g) => optionHtml(g.grade, `${g.grade} (${g.count})`, g.grade === current.grade)).join("") ||
        `<option value="">No nominal roll for this batch</option>`;
      gradeSel.disabled = !grades.length;
      if (!current.grade && grades.length) current.grade = grades[0].grade;
      if (current.grade && !grades.some((g) => g.grade === current.grade)) {
        current.grade = grades[0]?.grade || "";
      }
      gradeSel.value = current.grade || "";
    }

    async function loadStreams() {
      if (!streamSel || !current.batch_id || !current.grade) {
        if (streamSel) {
          streamSel.innerHTML = `<option value="">All streams</option>`;
          streamSel.disabled = true;
        }
        return;
      }
      streamSel.disabled = true;
      streamSel.innerHTML = `<option>Loading…</option>`;
      const data = await AA().withTimeout(
        fetchJson(`/api/assessment-academic/scope/streams?batch_id=${current.batch_id}&grade=${encodeURIComponent(current.grade)}${instQ(instId)}`),
        20000,
        "Load streams"
      );
      const streams = data.streams || [];
      streamSel.innerHTML =
        `<option value="">All streams</option>` +
        streams.map((s) => optionHtml(s.stream, `${s.stream} (${s.count})`, s.stream === current.stream)).join("");
      streamSel.disabled = false;
      if (current.stream && !streams.some((s) => s.stream === current.stream)) current.stream = "";
      streamSel.value = current.stream || "";
    }

    async function refreshDependent() {
      await loadGrades();
      await loadStreams();
      applyBtn.disabled = !(current.batch_id && current.grade);
      const batch = batches.find((b) => Number(b.id) === Number(current.batch_id));
      if (hintEl) {
        hintEl.textContent = batch
          ? `${batch.batch_number || batch.id} · ${current.grade || "—"} · ${batch.registrations || 0} registered · ${batch.learners_with_marks || 0} with marks`
          : "Select batch and grade, then Apply.";
      }
    }

    batchSel.addEventListener("change", async () => {
      current.batch_id = Number(batchSel.value || 0);
      current.stream = "";
      await refreshDependent();
    });
    gradeSel?.addEventListener("change", async () => {
      current.grade = String(gradeSel.value || "").trim();
      current.stream = "";
      await loadStreams();
      applyBtn.disabled = !(current.batch_id && current.grade);
      await refreshDependent();
    });
    streamSel?.addEventListener("change", () => {
      current.stream = String(streamSel.value || "").trim();
    });
    applyBtn.addEventListener("click", () => emitChange());

    const batchCacheKey = `aa_batches_v1_${instId}`;
    let batchData = null;
    try {
      const raw = sessionStorage.getItem(batchCacheKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.at && Date.now() - parsed.at < 120000 && Array.isArray(parsed.batches)) {
          batchData = parsed;
        }
      }
    } catch (_) {
      /* ignore cache parse */
    }
    if (!batchData) {
      batchData = await AA().withTimeout(
        fetchJson(`/api/assessment-academic/batches?fast=1${instQ(instId)}`),
        60000,
        "Load batches"
      );
      try {
        sessionStorage.setItem(
          batchCacheKey,
          JSON.stringify({ at: Date.now(), batches: batchData.batches || [], preferred_batch_id: batchData.preferred_batch_id, preferred_grade: batchData.preferred_grade })
        );
      } catch (_) {
        /* ignore quota */
      }
    }
    batches = batchData.batches || [];
    if (!current.batch_id) {
      current.batch_id = Number(batchData.preferred_batch_id || 0) || Number(batches[0]?.id || 0);
    }
    if (!current.grade && batchData.preferred_grade) {
      current.grade = String(batchData.preferred_grade).trim();
    }

    batchSel.innerHTML = batches.length
      ? batches.map((b) => optionHtml(b.id, batchLabel(b), Number(b.id) === Number(current.batch_id))).join("")
      : `<option value="">No batches for this institution</option>`;
    batchSel.disabled = !batches.length;
    batchSel.value = current.batch_id || "";
    await refreshDependent();
    if (current.batch_id && current.grade && options.autoApply === true) emitChange();

    const api = {
      getScope: () => ({
        batch_id: Number(batchSel?.value || current.batch_id || 0),
        grade: String(gradeSel?.value || current.grade || "").trim(),
        stream: String(streamSel?.value || current.stream || "").trim(),
        institution_id: instId,
        batch_number: batches.find((b) => Number(b.id) === Number(batchSel?.value || current.batch_id))?.batch_number || ""
      }),
      setScope: async (patch = {}) => {
        if (patch.batch_id != null) current.batch_id = Number(patch.batch_id);
        if (patch.grade != null) current.grade = String(patch.grade).trim();
        if (patch.stream != null) current.stream = String(patch.stream).trim();
        batchSel.value = current.batch_id || "";
        await refreshDependent();
      },
      refresh: refreshDependent
    };

    if (!mountEl.dataset.aaInstRefresh) {
      mountEl.dataset.aaInstRefresh = "1";
      INST()?.onInstitutionChanged?.(() => {
        if (!mountEl.isConnected) return;
        void mountScopeBar(mountEl, { ...options, autoApply: false });
      });
    }

    return api;
  }

  global.IMIS_AA_SCOPE = { mountScopeBar, fetchJson, authHeaders, instQ, resolveInstId };
})(typeof window !== "undefined" ? window : globalThis);
