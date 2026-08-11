/** Final Merit List — same engine as provisional with is_final flag */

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

    return `<div class="aa-loading">Loading final merit list${scopeNote}…<br><span class="small-note">${elapsed}s — large batches may take up to 2 minutes on first load.</span></div>`;

  }



  function renderSummaryStrip(report) {

    const kpi = report.schoolKpi || report.performanceSummary || {};

    const mean = kpi.meanScore || kpi.schoolMean || report.meta?.schoolMean || "—";

    const assessed = kpi.assessed || kpi.learnersAssessed || report.meta?.totalSat || "—";

    return `<div class="aa-stat-inline-row">

      <span class="aa-stat-inline"><em>Document</em><strong>Final</strong></span>

      <span class="aa-stat-inline"><em>School mean</em><strong>${AA().escapeHtml(String(mean))}</strong></span>

      <span class="aa-stat-inline"><em>Assessed</em><strong>${AA().escapeHtml(String(assessed))}</strong></span>

      <span class="aa-stat-inline"><em>Serial</em><strong>${AA().escapeHtml(report.meta?.serial || report.meta?.serialNo || report.serial?.serial_no || "—")}</strong></span>

    </div>`;

  }



  async function renderMeritHtml(host, report, scope) {

    host.innerHTML = `<div class="aa-loading">Rendering final merit list…</div>`;

    await new Promise((r) => setTimeout(r, 0));

    try {

      await EXPORT().ensureMeritExport();

      const MR = global.IMIS_MERIT_REPORT;

      const rowCount = EXPORT().meritRowCount(report);

      let body = MR?.renderMeritPage
        ? MR.renderMeritPage(report, { skipMeritListRebuild: true, isFinal: true, skipSerialHydration: true })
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

    const barHost = host.querySelector("[data-aa-fml-actions]");

    const out = host.querySelector("[data-aa-fml-out]");

    if (!barHost || !global.IMIS_AA_REPORT_ACTIONS?.renderActionBar) return;

    global.IMIS_AA_REPORT_ACTIONS.renderActionBar(barHost, {

      onView: () => renderMeritHtml(out, lastReport, lastScope || scope),

      onPrint: () => {

        EXPORT()

          .printMeritReport(lastReport, { title: "Final Merit List", final: true })

          .catch((err) => alert(err.message || String(err)));

      },

      onDownload: () => {

        EXPORT()

          .downloadMeritPdf(lastReport, lastScope || scope, { final: true })

          .catch((err) => alert(err.message || String(err)));

      }

    });

  }



  async function loadReport(host, scope) {

    const out = host.querySelector("[data-aa-fml-out]");

    if (!scope.batch_id) {

      out.innerHTML = `<p class="small-note">Select batch and Apply.</p>`;

      return;

    }

    await ensureDeps();

    const cacheVariant = "final";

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

      const apiParams = { ...EXPORT().scopeApiParams(scope), final: 1 };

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

      out.innerHTML = `<div class="aa-error">${AA().escapeHtml(err.message || String(err))}</div>`;

    } finally {

      clearInterval(tick);

    }

  }



  async function mount(container, options = {}) {

    if (!container) return;

    await ensureDeps();

    container.innerHTML = `

      <div class="aa-panel module-header-card submodule-section-gold">

        <h3>Final Merit List</h3>

        <p class="small-note">Approved final institution merit list — filter by grade and stream; print and PDF export the filtered scope only.</p>

        <div data-aa-fml-scope-mount></div>

        <div data-aa-fml-actions style="margin-top:10px"></div>

        <div data-aa-fml-out style="margin-top:14px"><p class="small-note">Select batch and Apply.</p></div>

      </div>`;

    await SCOPE().mountPerformanceScopeBar(container.querySelector("[data-aa-fml-scope-mount]"), {

      ...options,

      onChange: (scope) => loadReport(container, scope)

    });

  }



  global.IMIS_AA_RESULT_PROCESSING_FINAL_MERIT = { mount, sectionId: "final-merit-list" };

})(typeof window !== "undefined" ? window : globalThis);

