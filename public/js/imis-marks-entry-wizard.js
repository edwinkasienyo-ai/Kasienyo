(function (global) {
  "use strict";

  const WIZARD_KEY = "imis_me_wizard_v273";
  const BATCH_LOAD_TIMEOUT_MS = 12000;

  const WIZARD_GRADE_LAS = {
    "junior-secondary": [
      "English Grammar", "English Composition", "English Literature",
      "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
      "Mathematics",
      "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
      "Social Studies", "Religious Education", "Agriculture and Nutrition",
      "Pre-Technical Studies", "Creative Arts and Sports"
    ],
    "upper-primary": [
      "English/KSL", "Kiswahili/KSL", "Mathematics", "Science and Technology",
      "Agriculture and Nutrition", "Social Studies", "Religious Education", "Creative Arts"
    ],
    "lower-primary": [
      "English Grammar", "English Reading", "English Literature",
      "Kiswahili Lugha", "Kiswahili Kusoma", "Kiswahili Jumla",
      "Indigenous Language Activities", "Mathematical Activities", "Integrated Learning Activities"
    ],
    "pre-primary": [
      "Language Activities (Indigenous Language)", "Mathematical Activities",
      "Environmental Activities", "Psychomotor and Creative Activities", "Religious Education Activities"
    ]
  };

  function wizardGradeBand(grade) {
    const raw = String(grade || "").trim().toLowerCase();
    if (/^pp\s*1$|^pp\s*2$|^pp1$|^pp2$|play\s*-?\s*group|pre\s*-?\s*primary/.test(raw)) return "pre-primary";
    const m = raw.match(/(\d+)/);
    const n = m ? Number(m[1]) : null;
    if (n >= 1 && n <= 3) return "lower-primary";
    if (n >= 4 && n <= 6) return "upper-primary";
    if (n >= 7 && n <= 9) return "junior-secondary";
    return "";
  }

  function wizardLearningAreasFallback(grade) {
    const band = wizardGradeBand(grade);
    return band ? (WIZARD_GRADE_LAS[band] || []) : [];
  }

  function wf() { return global.IMIS_EXAM_WF || global.IMIS_EXAM_WORKFLOW; }
  function state() { return wf()?.getState?.() || {}; }

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }

  function notify(msg, type) {
    if (typeof global.notify === "function") return global.notify(msg, type);
    console.log(`[${type}]`, msg);
  }

  function isActive() {
    const s = state();
    if (s._meWizardForce) return true;
    try {
      if (sessionStorage.getItem(WIZARD_KEY) === "done") return false;
    } catch (_) { /* ignore */ }
    return !s._meWizardComplete;
  }

  function markComplete(s) {
    s._meWizardComplete = true;
    s._meWizardForce = false;
    try { sessionStorage.setItem(WIZARD_KEY, "done"); } catch (_) { /* ignore */ }
  }

  function resetWizard(s) {
    s._meWizardComplete = false;
    s._meWizardForce = true;
    try { sessionStorage.removeItem(WIZARD_KEY); } catch (_) { /* ignore */ }
  }

  function gradesForBatch(batch) {
    const wfApi = wf();
    if (typeof wfApi?.gradesInSelectedBatch === "function") {
      const fromWf = wfApi.gradesInSelectedBatch(batch);
      if (fromWf?.length) return fromWf;
    }
    const catalog = batch?.batch_json?.grades_catalog || [];
    const fromCatalog = catalog.map((r) => r.grade || r).filter(Boolean);
    if (fromCatalog.length) return fromCatalog;
    const selected = batch?.batch_json?.selected_grades || [];
    const fromSel = selected.map((r) => r.grade || r).filter(Boolean);
    if (fromSel.length) return fromSel;
    const g = batch?.grade;
    if (g && !/^all$/i.test(g) && !/^selected$/i.test(g)) return [g];
    return ["Grade 9", "Grade 8", "Grade 7", "Grade 6", "Grade 5", "Grade 4", "Grade 3", "Grade 2", "Grade 1", "PP2", "PP1"];
  }

  function preferredBatchId(batches) {
    const wfApi = wf();
    const pool = batches || [];
    if (typeof wfApi?.resolvePreferredMarksEntryBatch === "function") {
      const pref = wfApi.resolvePreferredMarksEntryBatch(pool);
      if (pref?.id) return Number(pref.id);
    }
    const sel = pool.find((b) => /ET-SEL-001/i.test(String(b.batch_number || "")));
    return Number(sel?.id || pool[0]?.id || 0);
  }

  function streamsForGrade(grade, batch) {
    const wfApi = wf();
    if (typeof wfApi?.getWizardStreamsForGrade === "function") {
      const list = wfApi.getWizardStreamsForGrade(grade, batch) || [];
      if (list.length) return ["All", ...list.filter((s) => s && s !== "All")];
    }
    return ["All", "Blue", "Orange", "Violet", "Yellow", "Red", "Green"];
  }

  function renderWizardHtml(s, shellFn) {
    const wfApi = wf();
    wfApi?.hydrateBatchesFromCache?.();
    const batches = typeof wfApi?.entryActiveBatchesOnly === "function"
      ? wfApi.entryActiveBatchesOnly()
      : (s.batches || []).filter((b) => String(b.status) === "active" && !/-HS-9-/i.test(String(b.batch_number || "")));
    const selBatch = s._meWizardBatchId || preferredBatchId(batches) || s.selectedBatch?.id || batches[0]?.id;
    const batch = batches.find((b) => Number(b.id) === Number(selBatch)) || batches[0];
    const grades = gradesForBatch(batch);
    const grade = s._meWizardGrade || s.meGradeFilter || grades[0] || "Grade 9";
    const streams = streamsForGrade(grade, batch);
    const stream = s._meWizardStream || s.meStreamFilter || "All";
    const mode = s._meWizardMode || "manual";
    const batchOpts = batches.length
      ? batches.map((b) =>
        `<option value="${b.id}"${Number(b.id) === Number(batch?.id) ? " selected" : ""}>${esc(b.batch_number)} — ${esc(b.exam_session || "")} ${esc(b.term || "")}</option>`
      ).join("")
      : `<option value="__loading__" disabled selected>${s._meWizardBatchError ? esc(s._meWizardBatchError) : "Loading batches…"}</option>`;
    const gradeOpts = grades.map((g) =>
      `<option value="${esc(g)}"${g === grade ? " selected" : ""}>${esc(g)}</option>`
    ).join("");
    const streamOpts = streams.map((st) =>
      `<option value="${esc(st)}"${st === stream ? " selected" : ""}>${esc(st)}</option>`
    ).join("");

    const body = `
      <div class="ex-wf-me-wizard" data-wf-me-wizard>
        <h3 class="ex-wf-me-wizard__title"><i class="fa fa-list-check"></i> Marks Entry Setup</h3>
        <p class="small-note">Select batch, grade, stream, learning area, and entry mode on one row, then Continue.</p>
        <div class="ex-wf-me-wizard__grid ex-wf-me-wizard__grid--inline">
          <label class="ex-wf-field ex-wf-label-visible">Batch
            <select id="me-wizard-batch" name="me_wizard_batch" data-wf-wiz-batch required${batches.length ? "" : " disabled"}>${batchOpts}</select>
          </label>
          <label class="ex-wf-field ex-wf-label-visible">Grade
            <select id="me-wizard-grade" name="me_wizard_grade" data-wf-wiz-grade required>${gradeOpts}</select>
          </label>
          <label class="ex-wf-field ex-wf-label-visible">Stream
            <select id="me-wizard-stream" name="me_wizard_stream" data-wf-wiz-stream required>${streamOpts}</select>
          </label>
          <label class="ex-wf-field ex-wf-label-visible">Learning area
            <select id="me-wizard-la" name="me_wizard_la" data-wf-wiz-la required><option value="">Select grade…</option></select>
          </label>
          <label class="ex-wf-field ex-wf-label-visible">Mode
            <select id="me-wizard-mode" name="me_wizard_mode" data-wf-wiz-mode>
              <option value="manual"${mode === "manual" ? " selected" : ""}>Manual entry</option>
              <option value="upload"${mode === "upload" ? " selected" : ""}>Upload marks</option>
            </select>
          </label>
          <div class="ex-wf-me-wizard__continue-wrap">
            <button type="button" class="ex-btn ex-btn-accent" data-wf-wiz-continue><i class="fa fa-arrow-right"></i> Continue</button>
          </div>
        </div>
      </div>`;

    return shellFn("Marks Entry", body, [
      { label: "Step", value: "Setup", accent: "#0D5E6E" },
      { label: "Batches", value: batches.length, accent: "#F5A623" }
    ]);
  }

  async   function populateLearningAreas(host, batch, grade) {
    const laSel = host.querySelector("[data-wf-wiz-la]");
    if (!laSel || !grade) return;
    laSel.innerHTML = `<option value="">Loading…</option>`;
    const s = state();
    const wfApi = wf();
    const gradeForLas = wfApi?.resolveMarksEntryGradeForLas?.(batch, grade) || grade;
    const las = new Set();
    try {
      if (typeof wfApi?.resolveWizardLearningAreasList === "function") {
        (wfApi.resolveWizardLearningAreasList(batch, gradeForLas) || []).forEach((l) => las.add(l));
      } else if (typeof wfApi?.resolveMarksEntryLearningAreasList === "function") {
        (wfApi.resolveMarksEntryLearningAreasList(batch, gradeForLas) || []).forEach((l) => {
          las.add(l.learning_area || l.name || l);
        });
      }
    } catch (_) { /* fallback below */ }
    if (!las.size) wizardLearningAreasFallback(gradeForLas).forEach((l) => las.add(l));
    if (!las.size) {
      const ctxLas = batch?.batch_json?.grade_memory?.learning_areas || batch?.batch_json?.learning_areas || [];
      ctxLas.forEach((l) => las.add(l.learning_area || l.name || l));
    }
    const structuredExtras = [];
    [...las].forEach((la) => {
      const cfg = wfApi?.joelCompositeEntryConfig?.(la, gradeForLas);
      if (cfg?.components?.length) {
        cfg.components.filter((c) => !c.total).forEach((c) => structuredExtras.push(c.entryLa || c.label));
        structuredExtras.push(`${la} (PP1 & PP2)`);
      }
    });
    structuredExtras.forEach((x) => las.add(x));
    const sorted = ["All", ...[...las].filter((l) => l !== "All").sort((a, b) => String(a).localeCompare(String(b)))];
    const active = s.entryLA || s._meWizardLa || "All";
    laSel.innerHTML = sorted.map((l) =>
      `<option value="${esc(l)}"${l === active ? " selected" : ""}>${esc(l)}</option>`
    ).join("") || `<option value="">No learning areas for ${esc(gradeForLas)}</option>`;
  }

  function refreshStreamSelect(host, batch, grade) {
    const streamSel = host.querySelector("[data-wf-wiz-stream]");
    if (!streamSel) return;
    const s = state();
    const streams = streamsForGrade(grade, batch);
    const cur = s._meWizardStream || streamSel.value || "All";
    const next = streams.includes(cur) ? cur : (streams[0] || "All");
    s._meWizardStream = next;
    streamSel.innerHTML = streams.map((st) =>
      `<option value="${esc(st)}"${st === next ? " selected" : ""}>${esc(st)}</option>`
    ).join("");
  }

  function refreshGradeSelect(host, batch) {
    const gradeSel = host.querySelector("[data-wf-wiz-grade]");
    if (!gradeSel) return;
    const s = state();
    const grades = gradesForBatch(batch);
    const cur = s._meWizardGrade || gradeSel.value || grades[0];
    const next = grades.includes(cur) ? cur : grades[0];
    s._meWizardGrade = next;
    gradeSel.innerHTML = grades.map((g) =>
      `<option value="${esc(g)}"${g === next ? " selected" : ""}>${esc(g)}</option>`
    ).join("");
  }

  async function wireWizard(host, repaintFn) {
    if (!host?.querySelector?.("[data-wf-me-wizard]")) return;
    const s = state();
    const wfApi = wf();
    wfApi?.hydrateBatchesFromCache?.();
    const loadBatches = async () => {
      if ((state().batches || []).length) return;
      if (typeof wfApi?.fetchBatchesForWizard === "function") {
        await wfApi.fetchBatchesForWizard().catch(() => {});
        return;
      }
      if (wfApi?.warmCache) {
        await wfApi.warmCache({ background: false, skipMappings: true, fast: true }).catch(() => {});
      }
    };
    if (!(s.batches || []).length && !host.dataset.wfWizBatchLoad) {
      host.dataset.wfWizBatchLoad = "1";
      const timeout = (p, ms, label) => Promise.race([
        p,
        new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms))
      ]);
      void timeout(loadBatches(), BATCH_LOAD_TIMEOUT_MS, "Batch list")
        .then(() => {
          const st = state();
          delete st._meWizardBatchError;
          if ((st.batches || []).length && typeof repaintFn === "function") {
            void repaintFn();
            return;
          }
          if (!(st.batches || []).length) {
            st._meWizardBatchError = "Batch list empty — refresh the page or contact admin.";
            void repaintFn?.();
          }
        })
        .catch((err) => {
          state()._meWizardBatchError = String(err?.message || "Batch list failed").slice(0, 120);
          void repaintFn?.();
        });
    }
    if (host.dataset.wfWizWired === "1") return;
    host.dataset.wfWizWired = "1";
    const batchSel = host.querySelector("[data-wf-wiz-batch]");
    const gradeSel = host.querySelector("[data-wf-wiz-grade]");
    const streamSel = host.querySelector("[data-wf-wiz-stream]");
    const modeSel = host.querySelector("[data-wf-wiz-mode]");

    const refreshLas = async () => {
      const bid = Number(batchSel?.value || 0);
      const batch = (s.batches || []).find((b) => Number(b.id) === bid);
      const grade = gradeSel?.value || "Grade 9";
      await populateLearningAreas(host, batch, grade);
    };

    batchSel?.addEventListener("change", async () => {
      s._meWizardBatchId = Number(batchSel.value);
      const batch = (s.batches || []).find((b) => Number(b.id) === s._meWizardBatchId);
      refreshGradeSelect(host, batch);
      refreshStreamSelect(host, batch, gradeSel?.value);
      await refreshLas();
    });
    gradeSel?.addEventListener("change", async () => {
      s._meWizardGrade = gradeSel.value;
      const batch = (s.batches || []).find((b) => Number(b.id) === Number(batchSel?.value || 0));
      refreshStreamSelect(host, batch, gradeSel.value);
      await refreshLas();
    });
    streamSel?.addEventListener("change", () => { s._meWizardStream = streamSel.value; });
    modeSel?.addEventListener("change", () => { s._meWizardMode = modeSel.value; });

    const bid = Number(batchSel?.value || 0);
    const batch = (s.batches || []).find((b) => Number(b.id) === bid);
    refreshGradeSelect(host, batch);
    refreshStreamSelect(host, batch, gradeSel?.value);
    void refreshLas();

    host.querySelector("[data-wf-wiz-continue]")?.addEventListener("click", async () => {
      const batchId = Number(batchSel?.value || 0);
      if (batchSel?.value === "__loading__" || !batchId) {
        return notify("Wait for batches to load or refresh the page.", "warn");
      }
      const batchRow = (s.batches || []).find((b) => Number(b.id) === batchId);
      if (!batchRow) return notify("Select an active batch.", "error");
      const grade = gradeSel?.value || "";
      const stream = streamSel?.value || "All";
      const la = host.querySelector("[data-wf-wiz-la]")?.value || "";
      const mode = modeSel?.value || "manual";
      if (!la) return notify("Select a learning area (or All for full sheet upload).", "error");

      let entryLa = la;
      if (la.endsWith(" (PP1 & PP2)")) entryLa = la.replace(/ \(PP1 & PP2\)$/, "");
      if (/^all$/i.test(entryLa)) entryLa = "All";

      s.selectedBatch = batchRow;
      s.meGradeFilter = grade;
      s.meStreamFilter = stream;
      s.entryLA = entryLa;
      s._meWizardLa = entryLa;
      s._meWizardMode = mode;
      if (wf()?.pinExamEntryActiveBatch) wf().pinExamEntryActiveBatch(batchRow);
      markComplete(s);

      if (mode === "upload") {
        if (typeof repaintFn === "function") await repaintFn();
        const ocr = global.IMIS_OCR_UPLOAD || global.IMIS_OCR_MARKS_UPLOAD;
        if (ocr?.openOcrUploadModal) ocr.openOcrUploadModal();
        else if (ocr?.open) ocr.open();
        else notify("Upload module loading — click Upload mark sheet on the toolbar.", "warn");
        return;
      }

      notify(`Opening marks entry — ${batchRow.batch_number}, ${grade}, ${stream}, ${la}`, "success");
      s._meWizardPreload = true;
      if (wfApi?.preloadMarksEntryForWizard) {
        await wfApi.preloadMarksEntryForWizard(batchRow.id, la).catch(() => {});
      }
      if (typeof repaintFn === "function") await repaintFn({ forceFull: true, showLoading: true });
    });
  }

  global.IMIS_ME_WIZARD = {
    isActive,
    resetWizard,
    renderWizardHtml,
    wireWizard,
    WIZARD_KEY
  };
})(typeof window !== "undefined" ? window : globalThis);
