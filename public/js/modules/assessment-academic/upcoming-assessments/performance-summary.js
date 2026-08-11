/**
 * IMIS Assessment & Academic — Performance Summary (full analytics + letterhead PDF)
 */
(function (global) {
  "use strict";

  const REV = () => global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "601-aa-full-sync";
  const REFRESH_MS = 5000;
  const SCOPE = () => global.IMIS_AA_PERFORMANCE_SCOPE;
  const AA = () => global.IMIS_AA_SHARED;
  const INST = () => global.IMIS_AA_INST_SCOPE;
  const LH = () => global.IMIS_INSTITUTION_LETTERHEAD;

  let pollTimer = null;
  let lastScope = null;
  let lastHost = null;
  let lastData = null;

  function round2(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return val ?? "—";
    return (Math.round(n * 100) / 100).toFixed(2);
  }

  async function ensureScope() {
    const v = global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "601-aa-full-sync";
    if (!SCOPE()?.mountPerformanceScopeBar) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-performance-scope.js?v=${v}`);
    }
    if (!INST()?.resolveInstId) {
      await AA().loadScript(`/js/modules/assessment-academic/aa-institution-scope.js?v=${v}`);
    }
    if (!LH()?.buildLetterheadHtml) {
      await AA().loadScript(`/js/imis-institution-letterhead.js?v=${v}`);
    }
  }

  function stopPoll() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function statInline(label, value, extra = "") {
    return `<span class="aa-stat-inline"><em>${AA().escapeHtml(label)}</em><strong>${AA().escapeHtml(String(value ?? "—"))}${extra}</strong></span>`;
  }

  function renderTop3Table(rows, title) {
    if (!rows?.length) return "";
    const body = rows
      .map(
        (r, i) =>
          `<tr><td>${r.rank ?? i + 1}</td><td>${AA().escapeHtml(r.full_name)}</td><td>${AA().escapeHtml(r.stream)}</td><td>${round2(r.mean)}</td><td>${round2(r.total)}</td><td>${AA().escapeHtml(r.grade_label ?? "—")}</td></tr>`
      )
      .join("");
    return `<h4 class="aa-subhead aa-subhead--gold">${AA().escapeHtml(title)}</h4>
      <table class="dashboard-table aa-mini-table"><thead><tr><th>Pos</th><th>Learner</th><th>Stream</th><th>Mean</th><th>Total</th><th>Grade</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  function renderStreamTop3(blocks, gradeLabel) {
    if (!blocks || typeof blocks !== "object") return "";
    return Object.keys(blocks)
      .sort()
      .map((st) => renderTop3Table(blocks[st], `${gradeLabel || ""} — Top 3 — Stream ${st}`.trim()))
      .join("");
  }

  function renderGradeTop3(blocks) {
    if (!blocks || typeof blocks !== "object") return "";
    return Object.keys(blocks)
      .sort((a, b) => {
        const na = Number(String(a).match(/(\d+)/)?.[1] || 0);
        const nb = Number(String(b).match(/(\d+)/)?.[1] || 0);
        return nb - na || String(a).localeCompare(String(b));
      })
      .map((gr) => renderTop3Table(blocks[gr], `${gr} Top 3 learners`))
      .join("");
  }

  function renderGradeStreamTop3(byGradeStream) {
    if (!byGradeStream || typeof byGradeStream !== "object") return "";
    return Object.keys(byGradeStream)
      .sort((a, b) => {
        const na = Number(String(a).match(/(\d+)/)?.[1] || 0);
        const nb = Number(String(b).match(/(\d+)/)?.[1] || 0);
        return nb - na || String(a).localeCompare(String(b));
      })
      .map((gr) => renderStreamTop3(byGradeStream[gr], gr))
      .join("");
  }

  function renderStreamAnalysisNote(data) {
    const streams = data.mean_per_stream || [];
    if (!streams.length) return "";
    const singleStream = streams.length === 1 && (streams[0].stream === "—" || streams[0].stream === "A");
    if (singleStream) {
      return `<p class="small-note aa-stream-note">Stream analysis: institution uses a single cohort (${AA().escapeHtml(streams[0].stream)}). Mean ${round2(streams[0].mean)} across ${streams[0].learners ?? "—"} learners.</p>`;
    }
    return "";
  }

  function renderGradeTable(rows, selectedGrade) {
    const body = (rows || [])
      .map(
        (r) =>
          `<tr><td>${AA().escapeHtml(r.grade)}${r.grade === selectedGrade ? " <em>(selected)</em>" : ""}</td><td>${round2(r.mean)}</td><td>${r.registered ?? "—"}</td><td>${r.full_marks ?? "—"}</td><td>${r.incomplete ?? "—"}</td></tr>`
      )
      .join("");
    if (!body) return "";
    return `<h4 class="aa-subhead aa-subhead--gold">Mean per grade</h4>
      <table class="dashboard-table aa-mini-table"><thead><tr><th>Grade</th><th>Mean</th><th>Registered</th><th>Full marks</th><th>Incomplete</th></tr></thead><tbody>${body}</tbody></table>`;
  }

  function renderStreamBlock(data, selectedGrade) {
    const streams = data.mean_per_stream || [];
    if (!streams.length) return "";
    const rows = streams
      .map(
        (r) =>
          `<tr><td>${AA().escapeHtml(selectedGrade || data.grade || "—")}</td><td>${AA().escapeHtml(r.stream)}</td><td>${round2(r.mean)}</td><td>${r.learners ?? "—"}</td></tr>`
      )
      .join("");
    return `<h4 class="aa-subhead aa-subhead--gold">Mean per stream — ${AA().escapeHtml(selectedGrade || data.grade || "")}</h4>
      <table class="dashboard-table aa-mini-table"><thead><tr><th>Grade</th><th>Stream</th><th>Mean</th><th>Learners</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function renderLaByLevel(blocks) {
    if (!blocks?.length) return "";
    return blocks
      .map((block) => {
        const sorted = [...(block.learning_areas || [])].sort(
          (a, b) => Number(b.mean || 0) - Number(a.mean || 0)
        );
        const rows = sorted
          .map(
            (r) =>
              `<tr><td>${AA().escapeHtml(r.learning_area)}</td><td>${round2(r.mean)}</td><td>${AA().escapeHtml(r.ee_code ?? "—")}</td><td>${r.points ?? "—"}</td><td>${r.entries ?? "—"}</td></tr>`
          )
          .join("");
        if (!rows) return "";
        return `<h4 class="aa-subhead aa-subhead--gold">${AA().escapeHtml(block.level_label || block.level_key)} — learning areas</h4>
          <table class="dashboard-table aa-mini-table aa-perf-table"><thead><tr><th>Learning area</th><th>Mean</th><th>EE</th><th>Points</th><th>Entries</th></tr></thead><tbody>${rows}</tbody></table>`;
      })
      .join("");
  }

  function renderPerformanceByGrade(blocks) {
    if (!blocks?.length) return "";
    return blocks
      .map((block) => {
        const laRows = (block.mean_per_learning_area || [])
          .map(
            (r) =>
              `<tr><td>${AA().escapeHtml(r.learning_area)}</td><td>${round2(r.mean)}</td><td>${r.entries ?? "—"}</td></tr>`
          )
          .join("");
        const streamRows = (block.mean_per_stream || [])
          .map(
            (r) =>
              `<tr><td>${AA().escapeHtml(block.grade)}</td><td>${AA().escapeHtml(r.stream)}</td><td>${round2(r.mean)}</td><td>${r.learners ?? "—"}</td></tr>`
          )
          .join("");
        const top3 = renderTop3Table(block.top_3, `${block.grade} — Top 3 learners`);
        const streamTop3 = renderStreamTop3(block.top_3_per_stream, block.grade);
        return `<div class="aa-perf-grade-block">
          <h4 class="aa-subhead aa-subhead--gold">${AA().escapeHtml(block.grade)} — performance summary</h4>
          <div class="aa-stat-inline-row">
            ${statInline("Registered", block.registered ?? 0)}
            ${statInline("Marks entered", block.entered ?? 0)}
            ${statInline("Grade mean", round2(block.mean))}
          </div>
          ${top3}
          ${streamTop3}
          ${streamRows ? `<h5 class="aa-subhead">Mean per stream — ${AA().escapeHtml(block.grade)}</h5>
            <table class="dashboard-table aa-mini-table aa-perf-table"><thead><tr><th>Grade</th><th>Stream</th><th>Mean</th><th>Learners</th></tr></thead><tbody>${streamRows}</tbody></table>` : ""}
          ${laRows ? `<h5 class="aa-subhead">Learning areas — ${AA().escapeHtml(block.grade)}</h5>
            <table class="dashboard-table aa-mini-table aa-perf-table"><thead><tr><th>Learning area</th><th>Mean</th><th>Entries</th></tr></thead><tbody>${laRows}</tbody></table>` : ""}
        </div>`;
      })
      .join("");
  }

  function renderSummaryCards(data, scope) {
    const entered = data.learners_with_marks ?? 0;
    const registered = data.registered_learners ?? 0;
    const enteredPct =
      registered && entered != null
        ? ` (${Math.round((Number(entered) / Number(registered)) * 1000) / 10}%)`
        : "";
    const gradeMean = round2(data.grade_mean ?? data.mean_mark ?? data.institution_mean);
    const batchNo = data.batch_meta?.batch_number || scope.batch_number || scope.batch_id || "—";
    const inline = `
      <div class="aa-stat-inline-row">
        ${statInline("Batch", batchNo)}
        ${statInline("Registered", registered)}
        ${statInline("Marks entered", entered, enteredPct)}
        ${statInline("Full marks", data.learners_with_full_marks ?? 0)}
        ${statInline("Incomplete", data.learners_with_incomplete_marks ?? 0)}
        ${statInline("Completion", data.marks_completion_pct != null ? `${data.marks_completion_pct}%` : "0%")}
        ${statInline("Grade mean", gradeMean)}
        ${statInline("Institution mean", round2(data.institution_mean ?? data.mean_mark))}
        ${statInline("Learning areas", data.learning_area_count ?? 0)}
      </div>`;
    const notice =
      registered === 0 && entered === 0
        ? `<p class="aa-no-marks-note">No learners or marks found for <strong>${AA().escapeHtml(scope.grade || "this scope")}</strong> in batch <strong>${AA().escapeHtml(batchNo)}</strong>. Ensure marks are saved for this batch.</p>`
        : entered === 0
          ? `<p class="aa-no-marks-note">${registered} learner(s) registered but no marks entered yet for <strong>${AA().escapeHtml(scope.grade || "this scope")}</strong>.</p>`
          : "";
    const overallTitle = scope.grade && scope.grade !== "All"
      ? `${scope.grade} Top 3 learners`
      : "Top 3 learners (overall)";
    return `
      <div class="aa-perf-toolbar">
        <button type="button" class="aa-perf-icon-btn" data-aa-perf-print title="Print with letterhead"><i class="fa fa-print"></i></button>
        <button type="button" class="aa-perf-icon-btn" data-aa-perf-pdf title="Download PDF-style report"><i class="fa fa-file-pdf"></i></button>
        <button type="button" class="aa-perf-icon-btn" data-aa-perf-download title="Download text summary"><i class="fa fa-download"></i></button>
        <span class="aa-perf-live"><i class="fa fa-circle"></i> Live · 5s</span>
      </div>
      ${inline}
      ${notice}
      ${renderTop3Table(data.top_3_overall, overallTitle)}
      ${scope.grade && scope.grade !== "All" ? "" : renderGradeTop3(data.top_3_per_grade)}
      ${scope.grade && scope.grade !== "All" ? renderGradeStreamTop3({ [scope.grade]: data.top_3_per_grade_stream?.[scope.grade] || {} }) : renderGradeStreamTop3(data.top_3_per_grade_stream)}
      ${renderStreamAnalysisNote(data)}
      ${renderGradeTable(data.mean_per_grade, scope.grade)}
      ${renderStreamBlock(data, scope.grade)}
      ${renderPerformanceByGrade(data.performance_by_grade)}
      ${renderLaByLevel(data.mean_per_learning_area_by_level)}`;
  }

  function buildLetterheadContext(data) {
    const inst = data.institution_meta || {};
    return {
      institution_name: inst.institution_name,
      institution_code: inst.institution_code,
      letterhead_file_path: inst.logo_file_path,
      address: inst.address,
      phone: inst.phone,
      email: inst.email
    };
  }

  function buildPrintHtml(data, scope) {
    const lh = LH();
    const ctx = buildLetterheadContext(data);
    const letterhead = lh?.buildLetterheadHtml
      ? lh.buildLetterheadHtml({
          ...ctx,
          document_title: "Performance Summary",
          document_subtitle: `${scope.grade || ""} · ${data.batch_meta?.batch_number || scope.batch_number || ""}`
        })
      : "";
    const styles = lh?.letterheadPrintStyles?.() || "";
    const body = renderSummaryCards(data, scope).replace(/data-aa-perf-[^"]+/g, "");
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Performance Summary</title>
      <link rel="stylesheet" href="/css/imis-assessment-academic.css?v=${REV()}">
      <style>${styles}
        body{font-family:Segoe UI,Arial,sans-serif;padding:12px;font-size:11px;}
        .aa-perf-toolbar,.aa-perf-live{display:none!important;}
        .aa-stat-inline-row{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;}
        .aa-perf-table{width:100%;border-collapse:collapse;margin:8px 0 14px;}
        .aa-perf-table th,.aa-perf-table td{border:1px solid #cbd5e1;padding:4px 6px;text-align:left;}
        .aa-perf-grade-block{page-break-inside:avoid;margin-bottom:16px;}
        .aa-subhead{font-size:12px;margin:10px 0 4px;}
        h4.aa-subhead--gold{color:#92400e;}
      </style></head>
      <body><div class="iml-page">${letterhead}${body}</div></body></html>`;
  }

  function wireToolbar(host, data, scope) {
    const viewOnly = AA()?.isSystemDeveloperViewOnly?.() === true;
    host.querySelector("[data-aa-perf-print]")?.addEventListener("click", () => {
      if (viewOnly) {
        const w = window.open("", "_blank");
        if (!w) {
          alert("Allow pop-ups to preview this report.");
          return;
        }
        w.document.write(buildPrintHtml(data, scope));
        w.document.close();
        return;
      }
      const w = window.open("", "_blank");
      if (!w) {
        alert("Allow pop-ups to print this report.");
        return;
      }
      w.document.write(buildPrintHtml(data, scope));
      w.document.close();
      const trigger = () => {
        w.focus();
        w.print();
      };
      if (w.document.readyState === "complete") setTimeout(trigger, 400);
      else w.onload = () => setTimeout(trigger, 400);
    });
    host.querySelector("[data-aa-perf-pdf]")?.addEventListener("click", () => {
      if (viewOnly) {
        AA()?.guardViewOnlyAction?.("PDF download");
        return;
      }
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(buildPrintHtml(data, scope));
      w.document.close();
    });
    host.querySelector("[data-aa-perf-download]")?.addEventListener("click", () => {
      if (viewOnly) {
        AA()?.guardViewOnlyAction?.("Download");
        return;
      }
      const blob = new Blob([host.innerText], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `performance-summary-${scope.batch_id}-${scope.grade || "all"}.txt`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  async function loadSummary(host, scope, silent = false) {
    const out = host.querySelector("[data-aa-perf-out]");
    const gradeOk = Boolean(scope.batch_id && scope.grade);
    if (!gradeOk) {
      out.innerHTML = `<p class="small-note">Select batch and grade (or All), then click Apply.</p>`;
      stopPoll();
      return;
    }
    if (!silent) out.innerHTML = `<div class="aa-loading">Loading performance summary…</div>`;
    lastScope = { ...scope };
    lastHost = host;
    const instQ = INST().instQ(scope.institution_id);
    const q = `batch_id=${scope.batch_id}&grade=${encodeURIComponent(scope.grade)}${scope.stream ? `&stream=${encodeURIComponent(scope.stream)}` : ""}${instQ}`;
    try {
      const data = await AA().withTimeout(
        AA().fetchJson(`/api/assessment-academic/performance-summary?${q}`),
        AA().SCOPED_LOAD_TIMEOUT_MS,
        "Performance summary"
      );
      lastData = data;
      out.innerHTML = renderSummaryCards(data, scope);
      wireToolbar(out, data, scope);
    } catch (err) {
      if (!silent) out.innerHTML = `<div class="aa-error">${AA().escapeHtml(err.message || String(err))}</div>`;
    }
  }

  function startPoll(host, scope) {
    stopPoll();
    pollTimer = setInterval(() => {
      if (lastHost === host && lastScope?.batch_id && lastScope?.grade) {
        loadSummary(host, lastScope, true);
      }
    }, REFRESH_MS);
  }

  async function mount(container, options = {}) {
    if (!container) return;
    await ensureScope();
    stopPoll();
    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold">
        <h3>Performance Summary</h3>
        <p class="small-note">Gold inline stats, top 3 per grade and stream, learning-area analytics — refreshes every 5 seconds.</p>
        <div data-aa-perf-scope-mount></div>
        <div data-aa-perf-out style="margin-top:14px"><p class="small-note">Select filters and batch, then Apply.</p></div>
      </div>`;
    const scopeHost = container.querySelector("[data-aa-perf-scope-mount]");
    await SCOPE().mountPerformanceScopeBar(scopeHost, {
      ...options,
      onChange: (scope) => {
        loadSummary(container, scope);
        startPoll(container, scope);
      }
    });
    return () => stopPoll();
  }

  global.IMIS_AA_UPCOMING_ASSESSMENTS_PERFORMANCE_SUMMARY = { mount, sectionId: "performance-summary", stopPoll, REV };
})(typeof window !== "undefined" ? window : globalThis);
