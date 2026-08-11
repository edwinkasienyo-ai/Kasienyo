/**

 * IMIS Assessment & Academic — Provisional Merit List

 */

(function (global) {

  "use strict";



  const AA = () => global.IMIS_AA_SHARED;

  const INST = () => global.IMIS_AA_INST_SCOPE;

  const SCOPE = () => global.IMIS_AA_PERFORMANCE_SCOPE;

  const EXPORT = () => global.IMIS_AA_REPORT_EXPORT;



  const MERIT_FETCH_MS = 300000;

  const MERIT_COMPACT_ROWS = 350;



  let lastReport = null;

  let lastScope = null;

  let loadToken = 0;



  async function ensureDeps() {

    if (!SCOPE()?.mountPerformanceScopeBar) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-performance-scope.js"));

    }

    if (!INST()?.resolveInstId) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-institution-scope.js"));

    }

    if (!global.IMIS_AA_REPORT_ACTIONS?.renderActionBar) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/reportActionBar.js"));

    }

    if (!EXPORT()?.applyMeritScope) {

      await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-report-export.js"));

    }

  }



  function loadingHtml(scope, startedMs) {

    const elapsed = Math.max(0, Math.round((Date.now() - startedMs) / 1000));

    const scopeNote = scope?.grade && scope.grade !== "All"

      ? ` · ${AA().escapeHtml(scope.grade)}${scope.stream ? ` · ${AA().escapeHtml(scope.stream)}` : ""}`

      : " · all grades";

    return `<div class="aa-loading">Loading provisional merit list${scopeNote}…<br><span class="small-note">${elapsed}s — first load builds the report; repeat Apply on the same batch is instant from session cache.</span></div>`;

  }



  function renderSummaryStrip(report) {

    const kpi = report.schoolKpi || report.performanceSummary || {};

    const mean = kpi.meanScore || kpi.schoolMean || report.meta?.schoolMean || "—";

    const assessed = kpi.assessed || kpi.learnersAssessed || report.meta?.totalSat || "—";

    return `<div class="aa-stat-inline-row">

      <span class="aa-stat-inline"><em>Document</em><strong>Provisional</strong></span>

      <span class="aa-stat-inline"><em>School mean</em><strong>${AA().escapeHtml(String(mean))}</strong></span>

      <span class="aa-stat-inline"><em>Assessed</em><strong>${AA().escapeHtml(String(assessed))}</strong></span>

      <span class="aa-stat-inline"><em>Serial</em><strong>${AA().escapeHtml(report.meta?.serial || report.meta?.serialNo || report.serial?.serial_no || "—")}</strong></span>

    </div>`;

  }



  async function renderMeritHtml(host, report, scope) {

    host.innerHTML = `<div class="aa-loading">Rendering provisional merit list…</div>`;

    await new Promise((r) => setTimeout(r, 0));

    try {

      await EXPORT().ensureMeritExport();

      const MR = global.IMIS_MERIT_REPORT;

      const rowCount = EXPORT().meritRowCount(report);

      let body = MR?.renderMeritPage
        ? MR.renderMeritPage(report, { skipMeritListRebuild: true, skipSerialHydration: true })
        : "";

      if (!(body && /iml-merit-table/i.test(body)) && rowCount > 0) {

        body = EXPORT().buildFallbackMeritTable(report);

      }

      host.innerHTML = `${EXPORT().renderScopeBanner(scope)}${renderSummaryStrip(report)}<div class="aa-merit-report-host">${body || "<p class=\"small-note\">No learners in this scope.</p>"}</div>`;

    } catch (err) {

      host.innerHTML = `<div class="aa-error">${AA().escapeHtml(err.message || String(err))}</div>`;

    }

  }



  function wireActions(host, scope) {

    const barHost = host.querySelector("[data-aa-pml-actions]");

    const out = host.querySelector("[data-aa-pml-out]");

    if (!barHost || !global.IMIS_AA_REPORT_ACTIONS?.renderActionBar) return;

    global.IMIS_AA_REPORT_ACTIONS.renderActionBar(barHost, {

      onView: () => renderMeritHtml(out, lastReport, lastScope || scope),

      onPrint: () => {

        EXPORT()

          .printMeritReport(lastReport, { title: "Provisional Merit List" })

          .catch((err) => alert(err.message || String(err)));

      },

      onDownload: () => {

        EXPORT()

          .downloadMeritPdf(lastReport, lastScope || scope, { final: false })

          .catch((err) => alert(err.message || String(err)));

      }

    });

  }



  async function loadReport(host, scope) {

    const out = host.querySelector("[data-aa-pml-out]");

    if (!scope.batch_id) {

      out.innerHTML = `<p class="small-note">Select batch (set Batch status to Active or All for Wanyama ET batch 58), then Apply.</p>`;

      return;

    }

    await ensureDeps();

    const cacheVariant = "provisional";

    const sessionHit = AA().getMeritSessionCache(scope, cacheVariant);

    if (sessionHit?.report) {

      lastReport = EXPORT().applyMeritScope
        ? EXPORT().applyMeritScope(sessionHit.report, scope)
        : sessionHit.report;

      lastScope = scope;

      if (sessionHit.html) {

        out.innerHTML = sessionHit.html;

      } else {

        await renderMeritHtml(out, lastReport, scope);

        AA().setMeritSessionCache(scope, cacheVariant, lastReport, out.innerHTML);

      }

      wireActions(host, scope);

      return;

    }

    const token = ++loadToken;

    const startedMs = Date.now();

    out.innerHTML = loadingHtml(scope, startedMs);

    lastScope = scope;



    const tick = setInterval(() => {

      if (token !== loadToken) {

        clearInterval(tick);

        return;

      }

      out.innerHTML = loadingHtml(scope, startedMs);

    }, 2000);



    try {

      if (!EXPORT()?.scopeApiParams) {

        await AA().loadScript(AA().revUrl("/js/modules/assessment-academic/aa-report-export.js"));

      }

      const apiParams = EXPORT().scopeApiParams(scope);

      const url = `/api/assessment-academic/reports/provisional-merit-list/${scope.batch_id}${INST().buildQuery(scope.institution_id, apiParams)}`;

      const payload = await AA().fetchJson(url, MERIT_FETCH_MS);

      if (token !== loadToken) return;



      lastReport = EXPORT().applyMeritScope(payload.report, scope);

      await renderMeritHtml(out, lastReport, scope);

      if (token !== loadToken) return;

      AA().setMeritSessionCache(scope, cacheVariant, lastReport, out.innerHTML);

      wireActions(host, scope);

    } catch (err) {

      if (token !== loadToken) return;

      out.innerHTML = `<div class="aa-error">${AA().escapeHtml(err.message || String(err))}<p class="small-note">Tip: filter to one grade (e.g. Grade 9) for a faster load, or wait 2 minutes and Apply again — the server may have cached the report.</p></div>`;

    } finally {

      clearInterval(tick);

    }

  }



  async function mount(container, options = {}) {

    if (!container) return;

    await ensureDeps();

    container.innerHTML = `

      <div class="aa-panel module-header-card submodule-section-gold">

        <h3>Provisional Merit List</h3>

        <p class="small-note">Official institution assessment merit list — filter by grade and stream, then View, Print, or Download PDF for that scope only.</p>

        <div data-aa-pml-scope-mount></div>

        <div data-aa-pml-actions style="margin-top:10px"></div>

        <div data-aa-pml-out style="margin-top:14px"><p class="small-note">Select batch and Apply.</p></div>

      </div>`;

    await SCOPE().mountPerformanceScopeBar(container.querySelector("[data-aa-pml-scope-mount]"), {

      ...options,

      onChange: (scope) => loadReport(container, scope)

    });

  }



  global.IMIS_AA_RESULT_PROCESSING_PROVISIONAL_MERIT = { mount, sectionId: "provisional-merit-list" };

})(typeof window !== "undefined" ? window : globalThis);

