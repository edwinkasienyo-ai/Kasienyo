/**
 * IMIS Assessment & Academic — Performance Summary scope bar
 * Academic year · Term · Exam session · Batch status · Batch · Grade · Stream
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;

  function optionHtml(value, label, selected) {
    const sel = String(selected) === String(value) ? " selected" : "";
    return `<option value="${AA().escapeHtml(String(value))}"${sel}>${AA().escapeHtml(label)}</option>`;
  }

  async function mountPerformanceScopeBar(mountEl, options = {}) {
    if (!mountEl) return null;
    if (!INST()?.resolveInstId) {
      const v = global.IMIS_AA_MODULE_REV || AA()?.moduleRev?.() || "601-aa-full-sync";
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${v}`);
    }
    const instId = INST()?.resolveInstId?.(options) || 0;
    INST()?.renderInstitutionChip?.(mountEl);

    if (!instId) {
      INST()?.renderScopeRequiredBanner?.(mountEl);
      return { getScope: () => ({}), refresh: async () => {} };
    }

    mountEl.innerHTML = `
      <div class="aa-perf-scope" data-aa-perf-scope>
        <div class="aa-scope-bar aa-scope-bar--form reg-inline-row reg-inline-row--single-line">
          <div class="reg-field"><label>Academic year</label><select data-aa-perf-year disabled><option>Loading…</option></select></div>
          <div class="reg-field"><label>Term</label><select data-aa-perf-term disabled><option value="">Select year first</option></select></div>
          <div class="reg-field"><label>Exam session</label><select data-aa-perf-session disabled><option value="">Select term first</option></select></div>
          <div class="reg-field"><label>Batch status</label><select data-aa-perf-status>
            <option value="all" selected>All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select></div>
          <div class="reg-field"><label>Batch</label><select data-aa-perf-batch disabled><option value="">Select filters first</option></select></div>
          <div class="reg-field"><label>Grade / Form</label><select data-aa-perf-grade disabled><option value="">Select batch first</option></select></div>
          <div class="reg-field"><label>Stream</label><select data-aa-perf-stream disabled><option value="">All streams</option></select></div>
          <div class="reg-field reg-field--actions"><button type="button" class="ax-btn ax-btn--process" data-aa-perf-apply disabled>Apply</button></div>
        </div>
        <p class="small-note" data-aa-perf-hint></p>
      </div>`;

    const root = mountEl.querySelector("[data-aa-perf-scope]");
    const yearSel = root.querySelector("[data-aa-perf-year]");
    const termSel = root.querySelector("[data-aa-perf-term]");
    const sessionSel = root.querySelector("[data-aa-perf-session]");
    const statusSel = root.querySelector("[data-aa-perf-status]");
    const batchSel = root.querySelector("[data-aa-perf-batch]");
    const gradeSel = root.querySelector("[data-aa-perf-grade]");
    const streamSel = root.querySelector("[data-aa-perf-stream]");
    const applyBtn = root.querySelector("[data-aa-perf-apply]");
    const hintEl = root.querySelector("[data-aa-perf-hint]");

    let meta = { academic_years: [], terms: [], exam_sessions: [], defaults: {} };
    let batches = [];
    let current = {
      academic_year: "",
      term: "",
      exam_session: "",
      batch_status: "all",
      batch_id: 0,
      grade: "",
      stream: "",
      institution_id: instId
    };

    function emitChange() {
      if (typeof options.onChange === "function") {
        const gradeOut =
          current.grade === "__ALL__" ? "All" : current.grade;
        options.onChange({
          ...current,
          grade: gradeOut,
          batch_number: batches.find((b) => Number(b.id) === Number(current.batch_id))?.batch_number || ""
        });
      }
    }

    async function loadMeta() {
      const instParam = INST().instQ(instId, false);
      const data = await AA().fetchJson(
        `/api/assessment-academic/catalog/meta${instParam ? `?${instParam}` : ""}`
      );
      meta = data || meta;
      const years = meta.academic_years || [];
      const defYear = meta.defaults?.academic_year || years[years.length - 1] || "";
      yearSel.innerHTML = years.length
        ? years.map((y) => optionHtml(y, y, y === (current.academic_year || defYear))).join("")
        : `<option value="">No academic years configured</option>`;
      yearSel.disabled = !years.length;
      if (!years.length && hintEl) hintEl.textContent = "No academic years available for this institution.";
      if (!current.academic_year) current.academic_year = defYear;
      yearSel.value = current.academic_year || "";
      termSel.innerHTML = (meta.terms || ["Term 1", "Term 2", "Term 3"])
        .map((t) => optionHtml(t, t, t === (current.term || meta.defaults?.term)))
        .join("");
      termSel.disabled = !current.academic_year;
      if (!current.term) current.term = meta.defaults?.term || "Term 2";
      termSel.value = current.term || "";
      sessionSel.innerHTML = (meta.exam_sessions || [])
        .map((s) => optionHtml(s, s, s === current.exam_session))
        .join("");
      sessionSel.disabled = !current.term;
    }

    async function loadBatches() {
      batchSel.disabled = true;
      batchSel.innerHTML = `<option>Loading batches…</option>`;
      const q = [
        `batch_status=${encodeURIComponent(current.batch_status || "all")}`,
        current.academic_year ? `academic_year=${encodeURIComponent(current.academic_year)}` : "",
        current.term ? `term=${encodeURIComponent(current.term)}` : "",
        current.exam_session ? `exam_session=${encodeURIComponent(current.exam_session)}` : "",
        INST().instQ(instId).replace(/^&/, "")
      ]
        .filter(Boolean)
        .join("&");
      const data = await AA().fetchJson(`/api/assessment-academic/batches?${q}`);
      batches = data.batches || [];
      if (!batches.length) {
        batchSel.innerHTML = `<option value="">No active batch</option>`;
        current.batch_id = 0;
        batchSel.disabled = true;
        if (hintEl) {
          const period = [current.academic_year, current.term, current.exam_session].filter(Boolean).join(" · ");
          hintEl.textContent = period
            ? `No ${current.batch_status} batch for ${period}. Select different filters or create a batch under Assessment Batch Generation.`
            : "Select academic year, term, and exam session.";
        }
        gradeSel.innerHTML = `<option value="">No active batch</option>`;
        gradeSel.disabled = true;
        streamSel.innerHTML = `<option value="">All streams</option>`;
        streamSel.disabled = true;
        applyBtn.disabled = true;
        return;
      }
      if (!current.batch_id || !batches.some((b) => Number(b.id) === Number(current.batch_id))) {
        current.batch_id = Number(batches[0]?.id || 0);
      }
      batchSel.innerHTML = batches
        .map((b) => {
          const label = `${b.batch_number || b.id} · ${b.grade || "—"} · ${b.learners_with_marks || 0} marks · ${b.registrations || 0} reg`;
          return optionHtml(b.id, label, Number(b.id) === Number(current.batch_id));
        })
        .join("");
      batchSel.disabled = false;
      batchSel.value = current.batch_id || "";
    }

    async function loadGrades() {
      if (!current.batch_id) {
        gradeSel.innerHTML = `<option value="">Select batch first</option>`;
        gradeSel.disabled = true;
        return;
      }
      gradeSel.disabled = true;
      gradeSel.innerHTML = `<option>Loading grades…</option>`;
      const data = await AA().fetchJson(
        `/api/assessment-academic/scope/grades?batch_id=${current.batch_id}${INST().instQ(instId)}`
      );
      const grades = data.grades || [];
      gradeSel.innerHTML =
        `<option value="__ALL__"${current.grade === "__ALL__" ? " selected" : ""}>All grades</option>` +
        (grades.length
          ? grades
              .map((g) => {
                const marksNote = Number(g.marks_learners || 0) > 0 ? `${g.marks_learners} marks` : "0 marks";
                const regNote = `${g.count || 0} reg`;
                return optionHtml(
                  g.grade,
                  `${g.grade} (${regNote}, ${marksNote})`,
                  g.grade === current.grade
                );
              })
              .join("")
          : "");
      gradeSel.disabled = false;
      if (!current.grade) current.grade = "__ALL__";
      if (current.grade !== "__ALL__" && !grades.some((g) => g.grade === current.grade)) {
        current.grade = grades.length ? grades[0].grade : "__ALL__";
      }
      gradeSel.value = current.grade || "__ALL__";
    }

    async function loadStreams() {
      if (!current.batch_id || !current.grade || current.grade === "__ALL__") {
        streamSel.innerHTML = `<option value="">All streams</option>`;
        streamSel.disabled = current.grade === "__ALL__";
        current.stream = "";
        return;
      }
      streamSel.disabled = true;
      streamSel.innerHTML = `<option>Loading…</option>`;
      const data = await AA().fetchJson(
        `/api/assessment-academic/scope/streams?batch_id=${current.batch_id}&grade=${encodeURIComponent(current.grade)}${INST().instQ(instId)}`
      );
      const streams = data.streams || [];
      if (!streams.length) {
        streamSel.innerHTML = `<option value="">No streams for this grade</option>`;
        streamSel.disabled = true;
        current.stream = "";
        return;
      }
      streamSel.innerHTML =
        `<option value="">All streams</option>` +
        streams.map((s) => optionHtml(s.stream, `${s.stream} (${s.count})`, s.stream === current.stream)).join("");
      streamSel.disabled = false;
      streamSel.value = current.stream || "";
    }

    async function refreshAll() {
      await loadBatches();
      await loadGrades();
      await loadStreams();
      applyBtn.disabled = !current.batch_id;
      if (hintEl) {
        hintEl.textContent = current.batch_id
          ? `Batch-scoped only — data is isolated to the selected batch.`
          : "Select academic period and batch, then Apply.";
      }
    }

    yearSel.addEventListener("change", async () => {
      current.academic_year = yearSel.value;
      termSel.disabled = !current.academic_year;
      await refreshAll();
    });
    termSel.addEventListener("change", async () => {
      current.term = termSel.value;
      sessionSel.disabled = !current.term;
      await refreshAll();
    });
    sessionSel.addEventListener("change", async () => {
      current.exam_session = sessionSel.value;
      await refreshAll();
    });
    statusSel.addEventListener("change", async () => {
      current.batch_status = statusSel.value || "active";
      current.batch_id = 0;
      await refreshAll();
    });
    batchSel.addEventListener("change", async () => {
      current.batch_id = Number(batchSel.value || 0);
      current.grade = "";
      current.stream = "";
      await loadGrades();
      await loadStreams();
      applyBtn.disabled = !current.batch_id;
    });
    gradeSel.addEventListener("change", async () => {
      current.grade = gradeSel.value;
      current.stream = "";
      await loadStreams();
      applyBtn.disabled = !current.batch_id;
    });
    streamSel.addEventListener("change", () => {
      current.stream = streamSel.value;
    });
    applyBtn.addEventListener("click", () => emitChange());

    await loadMeta();
    await refreshAll();

    return {
      getScope: () => ({ ...current }),
      refresh: refreshAll
    };
  }

  global.IMIS_AA_PERFORMANCE_SCOPE = { mountPerformanceScopeBar };
})(typeof window !== "undefined" ? window : globalThis);
