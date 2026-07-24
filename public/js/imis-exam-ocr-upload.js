(function (global) {
  "use strict";

  const API = "/api/exam-engine/workflow/ocr";

  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  }

  function instQ() {
    if (typeof global.IMIS_EXAM_WF?.instQ === "function") return global.IMIS_EXAM_WF.instQ();
    const id = global.IMIS_USER?.institution_id || global.currentUser?.institution_id;
    const role = String(global.IMIS_USER?.role || global.currentUser?.role || "").toUpperCase();
    if (id && /SUPER_SYSTEM_DEVELOPER|SYSTEM_DEVELOPER|MOD|TSC/.test(role)) {
      return `?institution_id=${encodeURIComponent(id)}`;
    }
    return "";
  }

  async function api(path, opts = {}) {
    if (typeof global.IMIS_EXAM_WF?.api === "function") return global.IMIS_EXAM_WF.api(path, opts);
    const token = global.localStorage?.getItem("token") || global.sessionStorage?.getItem("token");
    const res = await fetch(path, {
      ...opts,
      headers: {
        ...(opts.headers || {}),
        Authorization: token ? `Bearer ${token}` : "",
        ...(opts.body instanceof FormData ? {} : { "Content-Type": "application/json" })
      }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `Request failed (${res.status})`);
    return data;
  }

  function notify(msg, type) {
    if (typeof global.notify === "function") return global.notify(msg, type);
    if (typeof global.showToast === "function") return global.showToast(msg, type);
    console.log(`[${type || "info"}]`, msg);
  }

  function getCtx() {
    const wf = global.IMIS_EXAM_WF;
    if (!wf?.getState) return null;
    const state = wf.getState();
    return {
      state,
      batch: state.selectedBatch,
      grade: wf.resolveMarksEntryGradeForLas?.(state.selectedBatch, wf.effectiveMarksEntryGradeFilter?.() || state.selectedBatch?.grade) || state.selectedBatch?.grade,
      stream: state.meStreamFilter || "All",
      learningArea: state.entryLA || "",
      learners: state.marksEntry || [],
      compositeCfg: wf.joelCompositeEntryConfig?.(state.entryLA, state.selectedBatch?.grade)
    };
  }

  function buildComponentOptions(cfg) {
    if (!cfg?.components?.length) return "";
    const parts = cfg.components.filter((c) => !c.total);
    if (parts.length <= 1) return "";
    const opts = parts.map((c) => `<option value="${esc(c.key)}">${esc(c.label || c.entryLa)}</option>`).join("");
    return `<label>Component(s)
      <select data-ocr-components multiple size="${Math.min(parts.length + 1, 4)}">
        <option value="both">Both / all parts</option>${opts}
      </select>
      <span class="imis-ocr-note">Hold Ctrl to select multiple components if the sheet contains both.</span>
    </label>`;
  }

  function selectedComponentsFromForm(form) {
    const sel = form.querySelector("[data-ocr-components]");
    if (!sel) return [];
    return [...sel.selectedOptions].map((o) => o.value).filter(Boolean);
  }

  function confidenceClass(c) {
    if (c === "High") return "imis-ocr-conf-high";
    if (c === "Medium") return "imis-ocr-conf-med";
    return "imis-ocr-conf-low";
  }

  function renderPreviewTable(preview, rosterOptions) {
    const rows = (preview || []).map((row, idx) => {
      const flag = row.needsReview ? " imis-ocr-row-flag" + (row.matchConfidence === "Low" ? " imis-ocr-row-flag--low" : "") : "";
      const marksHtml = (row.validatedMarks || []).map((m) => {
        const val = m.normalizedValue ?? m.value ?? "";
        return `<input type="text" data-ocr-mark="${idx}:${esc(m.componentKey)}" value="${esc(val)}" size="4"${m.valid ? "" : " style=\"border-color:#dc2626\""} /> ${esc(m.componentKey)}`;
      }).join(" ");
      const opts = (rosterOptions || []).map((l) =>
        `<option value="${l.id}"${Number(row.matchedLearnerId) === Number(l.id) ? " selected" : ""}>${esc(l.full_name || l.name)}</option>`
      ).join("");
      return `<tr class="${flag.trim()}" data-ocr-row="${idx}">
        <td>${idx + 1}</td>
        <td>${esc(row.extractedName)}</td>
        <td><select data-ocr-learner="${idx}"><option value="">— select —</option>${opts}</select></td>
        <td>${marksHtml || "—"}</td>
        <td class="${confidenceClass(row.matchConfidence)}">${esc(row.matchConfidence)}</td>
      </tr>`;
    }).join("");
    return `<table class="imis-ocr-preview-table">
      <thead><tr><th>#</th><th>Extracted name</th><th>Matched learner</th><th>Mark(s)</th><th>Confidence</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5">No rows extracted.</td></tr>`}</tbody>
    </table>`;
  }

  function collectConfirmedRows(modal, previewData) {
    const preview = previewData.preview || [];
    return preview.map((row, idx) => {
      const learnerSel = modal.querySelector(`[data-ocr-learner="${idx}"]`);
      const learnerId = Number(learnerSel?.value || 0);
      const learnerName = learnerSel?.selectedOptions?.[0]?.textContent?.trim() || row.matchedLearnerName;
      const validatedMarks = (row.validatedMarks || []).map((m) => {
        const inp = modal.querySelector(`[data-ocr-mark="${idx}:${m.componentKey}"]`);
        const raw = inp ? inp.value : m.normalizedValue;
        const n = Number(raw);
        const special = raw === "X" || raw === "Y";
        const valid = special || (Number.isFinite(n) && n >= 0 && n <= 100);
        return {
          ...m,
          normalizedValue: special ? null : (Number.isFinite(n) ? n : m.normalizedValue),
          specialCode: special ? raw.toUpperCase() : null,
          valid
        };
      });
      const matchConfidence = learnerId ? (row.matchConfidence === "Low" ? "Medium" : row.matchConfidence) : "Low";
      const needsReview = !learnerId || validatedMarks.some((m) => !m.valid) || matchConfidence === "Low";
      return {
        ...row,
        matchedLearnerId: learnerId || null,
        matchedLearnerName: learnerName,
        validatedMarks,
        matchConfidence,
        needsReview,
        forceApprove: false
      };
    });
  }

  function closeModal() {
    document.querySelector(".imis-ocr-overlay")?.remove();
  }

  function openOcrUploadModal() {
    const ctx = getCtx();
    if (!ctx?.batch?.id) return notify("Select an active batch first.", "error");
    if (!ctx.learningArea) return notify("Select a learning area first.", "error");
    if (!ctx.grade) return notify("Select a grade first.", "error");

    closeModal();
    const overlay = document.createElement("div");
    overlay.className = "imis-ocr-overlay";
    overlay.innerHTML = `<div class="imis-ocr-modal" role="dialog" aria-labelledby="imis-ocr-title">
      <h3 id="imis-ocr-title">Upload mark sheet (scan / file)</h3>
      <p class="imis-ocr-note">Extracted marks are preview-only until you confirm. Nothing is saved until you click <strong>Confirm and Save</strong>.</p>
      <div class="imis-ocr-steps">
        <span class="imis-ocr-step imis-ocr-step--active">1. Upload</span>
        <span class="imis-ocr-step">2. Preview</span>
        <span class="imis-ocr-step">3. Confirm</span>
      </div>
      <form data-ocr-form>
        <div class="imis-ocr-form-grid">
          <label>Grade<input type="text" value="${esc(ctx.grade)}" readonly /></label>
          <label>Stream<input type="text" value="${esc(ctx.stream)}" readonly /></label>
          <label>Learning area<input type="text" value="${esc(ctx.learningArea)}" readonly /></label>
          <label>Batch<input type="text" value="${esc(ctx.batch.batch_number || ctx.batch.id)}" readonly /></label>
          ${buildComponentOptions(ctx.compositeCfg)}
          <label>File (PDF, JPG, PNG, DOCX, XLSX)
            <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx,.xls" required />
          </label>
        </div>
        <div class="imis-ocr-progress" data-ocr-progress hidden>Processing…</div>
        <div data-ocr-preview-wrap hidden></div>
        <div class="imis-ocr-actions">
          <button type="button" class="ex-btn" data-ocr-cancel>Cancel</button>
          <button type="submit" class="ex-btn ex-btn-accent" data-ocr-process>Process file</button>
          <button type="button" class="ex-btn ex-btn-accent" data-ocr-confirm hidden disabled>Confirm and Save</button>
        </div>
      </form>
    </div>`;

    document.body.appendChild(overlay);
    const form = overlay.querySelector("[data-ocr-form]");
    const progress = overlay.querySelector("[data-ocr-progress]");
    const previewWrap = overlay.querySelector("[data-ocr-preview-wrap]");
    const confirmBtn = overlay.querySelector("[data-ocr-confirm]");
    let previewPayload = null;

    overlay.querySelector("[data-ocr-cancel]").addEventListener("click", closeModal);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fileInput = form.querySelector('input[type="file"]');
      if (!fileInput?.files?.[0]) return notify("Choose a file to upload.", "error");
      const fd = new FormData();
      fd.append("file", fileInput.files[0]);
      fd.append("grade", ctx.grade);
      fd.append("stream", ctx.stream);
      fd.append("learningArea", ctx.learningArea);
      fd.append("batchId", String(ctx.batch.id));
      const comps = selectedComponentsFromForm(form);
      if (comps.length) fd.append("selectedComponents", JSON.stringify(comps));

      progress.hidden = false;
      progress.textContent = "Extracting marks — this may take several seconds…";
      confirmBtn.hidden = true;
      confirmBtn.disabled = true;
      try {
        previewPayload = await api(`${API}/upload${instQ()}`, { method: "POST", body: fd });
        const roster = ctx.learners.length ? ctx.learners : (ctx.state.marksEntry || []);
        previewWrap.innerHTML = renderPreviewTable(previewPayload.preview, roster);
        previewWrap.hidden = false;
        progress.textContent = `Extracted ${previewPayload.extractedCount || 0} row(s). Review matches and marks before saving.`;
        confirmBtn.hidden = false;
        confirmBtn.disabled = false;
        overlay.querySelectorAll(".imis-ocr-step")[1]?.classList.add("imis-ocr-step--active");
      } catch (err) {
        progress.textContent = "";
        notify(err.message || "Extraction failed.", "error");
      }
    });

    confirmBtn.addEventListener("click", async () => {
      if (!previewPayload) return;
      const confirmedRows = collectConfirmedRows(overlay, previewPayload);
      const reviewCount = confirmedRows.filter((r) => r.needsReview).length;
      if (reviewCount) {
        return notify(`${reviewCount} row(s) need review (low confidence, missing learner, or invalid mark).`, "error");
      }
      confirmBtn.disabled = true;
      progress.hidden = false;
      progress.textContent = "Saving through marks entry pipeline…";
      try {
        const result = await api(`${API}/confirm${instQ()}`, {
          method: "POST",
          body: JSON.stringify({
            batchId: ctx.batch.id,
            grade: ctx.grade,
            stream: ctx.stream,
            learningArea: ctx.learningArea,
            confirmedRows,
            skip_moderation_sync: true
          })
        });
        notify(`Saved ${result.saved || result.learners_saved || 0} mark row(s) from upload.`, "success");
        closeModal();
        if (typeof global.IMIS_EXAM_WF?.refreshMarksEntry === "function") {
          await global.IMIS_EXAM_WF.refreshMarksEntry();
        } else if (typeof global.renderExamPhaseTab === "function") {
          global.renderExamPhaseTab("exam-entry");
        }
      } catch (err) {
        confirmBtn.disabled = false;
        notify(err.message || "Save failed.", "error");
      }
    });
  }

  function bindUploadButton(root) {
    root?.querySelectorAll?.("[data-wf-ocr-upload]").forEach((btn) => {
      if (btn.dataset.ocrBound) return;
      btn.dataset.ocrBound = "1";
      btn.addEventListener("click", () => openOcrUploadModal());
    });
  }

  function init() {
    const obs = new MutationObserver(() => {
      bindUploadButton(document.querySelector(".imis-exam-phase-module"));
    });
    obs.observe(document.body, { childList: true, subtree: true });
    bindUploadButton(document.querySelector(".imis-exam-phase-module"));
  }

  global.IMIS_OCR_MARKS_UPLOAD = {
    open: openOcrUploadModal,
    bindUploadButton,
    init
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
