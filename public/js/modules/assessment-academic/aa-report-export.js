/**
 * IMIS Assessment & Academic — authenticated print / PDF export + merit scope filter
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;
  const REV = () => global.IMIS_AA_MODULE_REV || AA()?.moduleRev?.() || "606-aa-merit-scope-print";

  async function ensureMeritExport() {
    if (global.IMIS_AA_MERIT_PRESENTER?.ensureMeritRenderer) {
      await global.IMIS_AA_MERIT_PRESENTER.ensureMeritRenderer();
      return global.IMIS_MERIT_REPORT;
    }
    await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-merit-presenter.js"));
    await global.IMIS_AA_MERIT_PRESENTER.ensureMeritRenderer();
    return global.IMIS_MERIT_REPORT;
  }

  function scopeApiParams(scope) {
    const params = {};
    const grade = scope?.grade;
    const stream = scope?.stream;
    if (grade && grade !== "All") params.grade = grade;
    if (stream && stream !== "All") params.stream = stream;
    return params;
  }

  function applyMeritScope(report, scope) {
    if (!report) return report;
    const MR = global.IMIS_MERIT_REPORT;
    if (MR?.filterByGradeStream) {
      return MR.filterByGradeStream(report, scope?.grade || "All", scope?.stream || "All");
    }
    return report;
  }

  function meritRowCount(report) {
    return (report?.fullMeritByGrade || []).reduce(
      (n, sec) => n + (Array.isArray(sec?.rows) ? sec.rows.length : 0),
      0
    );
  }

  function scopeFilterLabel(scope) {
    const parts = [];
    if (scope?.grade && scope.grade !== "All") parts.push(scope.grade);
    if (scope?.stream && scope.stream !== "All") parts.push(`Stream ${scope.stream}`);
    return parts.length ? parts.join(" · ") : "All grades · all streams";
  }

  function renderScopeBanner(scope) {
    const esc = AA().escapeHtml;
    return `<p class="small-note aa-scope-active-banner"><strong>Showing:</strong> ${esc(scopeFilterLabel(scope))} — print and PDF use this filter only.</p>`;
  }

  function buildFallbackMeritTable(report) {
    const esc = AA().escapeHtml;
    const sections = report?.fullMeritByGrade || [];
    if (!sections.length) return "";
    return sections
      .map((sec) => {
        const rows = sec.rows || [];
        if (!rows.length) return "";
        const marksHeader = (sec.laShort || sec.learningAreas || [])
          .slice(0, 12)
          .map((la) => `<th>${esc(la)}</th>`)
          .join("");
        const body = rows
          .map((r, i) => {
            const marks = (r.scores || r.scoreCells?.map((c) => c.value) || [])
              .slice(0, 12)
              .map((v) => `<td>${esc(v ?? "—")}</td>`)
              .join("");
            return `<tr><td>${i + 1}</td><td>${esc(r.name || r.learner_name || "—")}</td><td>${esc(r.stream || "—")}</td>${marks}<td>${esc(r.total ?? "—")}</td><td>${esc(r.pct ?? r.mean ?? "—")}</td><td>${esc(r.pl ?? r.band8 ?? "—")}</td></tr>`;
          })
          .join("");
        return `<div class="aa-panel" style="margin-top:12px"><h4>${esc(sec.grade)}</h4>
          <table class="data-table"><thead><tr><th>#</th><th>Learner</th><th>Stream</th>${marksHeader}<th>Total</th><th>Mean%</th><th>PL</th></tr></thead><tbody>${body}</tbody></table></div>`;
      })
      .join("");
  }

  async function printMeritReport(report, opts = {}) {
    await ensureMeritExport();
    const MR = global.IMIS_MERIT_REPORT;
    if (MR?.openPrint) {
      await MR.openPrint(report, { skipMeritListRebuild: true, ...opts });
      return;
    }
    openPrintFallback(report, opts.title || "Merit List", opts);
  }

  function openPrintFallback(report, title, opts = {}) {
    const viewOnly = AA()?.isSystemDeveloperViewOnly?.() === true;
    const w = window.open("", "_blank");
    if (!w) {
      alert("Allow pop-ups to preview this report.");
      return;
    }
    const css = `<link rel="stylesheet" href="/css/imis-merit-list-report.css?v=${REV()}">`;
    const html = global.IMIS_MERIT_REPORT?.renderMeritPage
      ? global.IMIS_MERIT_REPORT.renderMeritPage(report, { skipMeritListRebuild: true, isFinal: Boolean(opts.final) })
      : `<pre>${AA().escapeHtml(JSON.stringify(report?.meta || {}, null, 2))}</pre>`;
    w.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${AA().escapeHtml(title)}</title>${css}</head><body>${html}</body></html>`
    );
    w.document.close();
    if (viewOnly) return;
    const trigger = () => setTimeout(() => w.print(), 600);
    if (w.document.readyState === "complete") trigger();
    else w.onload = trigger;
  }

  async function downloadMeritPdf(report, scope, opts = {}) {
    const INST = global.IMIS_AA_INST_SCOPE;
    const params = { ...scopeApiParams(scope), engine: "html" };
    if (opts.final) params.final = 1;
    const url = `/api/assessment-academic/reports/provisional-merit-list/${scope.batch_id}/pdf${
      INST?.buildQuery?.(scope.institution_id, params) || ""
    }`;
    const parts = ["merit-list"];
    if (scope.grade && scope.grade !== "All") parts.push(scope.grade.replace(/\s+/g, "-"));
    if (scope.stream) parts.push(String(scope.stream).replace(/\s+/g, "-"));
    if (opts.final) parts.push("final");
    try {
      await AA().downloadBlob(url, `${parts.join("-")}.pdf`);
      return;
    } catch (err) {
      console.warn("[AA] server merit PDF failed, trying client render", err);
    }
    await ensureMeritExport();
    const MR = global.IMIS_MERIT_REPORT;
    if (MR?.downloadPdf) {
      await MR.downloadPdf(report, null, {
        skipMeritListRebuild: true,
        isFinal: Boolean(opts.final),
        preferServerPdf: false
      });
    }
  }

  async function printHtmlContent(html, title) {
    const viewOnly = AA()?.isSystemDeveloperViewOnly?.() === true;
    const w = window.open("", "_blank");
    if (!w) {
      alert("Allow pop-ups to preview this report.");
      return;
    }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${AA().escapeHtml(title || "Report")}</title>
      <link rel="stylesheet" href="/css/imis-assessment-academic.css?v=${REV()}"></head>
      <body>${html || ""}</body></html>`);
    w.document.close();
    if (viewOnly) return;
    const trigger = () => setTimeout(() => w.print(), 500);
    if (w.document.readyState === "complete") trigger();
    else w.onload = trigger;
  }

  async function downloadPdfUrl(url, filename) {
    await AA().downloadBlob(url, filename || "report.pdf");
  }

  global.IMIS_AA_REPORT_EXPORT = {
    ensureMeritExport,
    scopeApiParams,
    applyMeritScope,
    meritRowCount,
    scopeFilterLabel,
    renderScopeBanner,
    buildFallbackMeritTable,
    printMeritReport,
    downloadMeritPdf,
    printHtmlContent,
    downloadPdfUrl,
    openPrintFallback
  };
})(typeof window !== "undefined" ? window : globalThis);
