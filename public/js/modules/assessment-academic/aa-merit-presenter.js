/**
 * IMIS Assessment & Academic — merit report presentation (visual layer from imis-merit-list-report.js)
 * HARD CAP: 800 lines
 */
(function (global) {
  "use strict";

  const MERIT_CSS = () => `/css/imis-merit-list-report.css?v=${global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "606-aa-merit-scope-print"}`;
  const MERIT_JS = () => `/js/imis-merit-list-report.js?v=${global.IMIS_AA_MODULE_REV || global.IMIS_AA_SHARED?.moduleRev?.() || "606-aa-merit-scope-print"}`;
  let meritAssetsPromise = null;

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = String(s ?? "");
    return d.innerHTML;
  }

  function injectMeritCss() {
    if (document.querySelector(`link[data-aa-merit-css]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = MERIT_CSS();
    link.dataset.aaMeritCss = "1";
    document.head.appendChild(link);
  }

  async function ensureMeritRenderer() {
    injectMeritCss();
    if (global.IMIS_MERIT_REPORT?.renderMeritPage) return global.IMIS_MERIT_REPORT;
    if (!meritAssetsPromise) {
      meritAssetsPromise = (global.IMIS_AA_SHARED?.loadScript || loadScriptFallback)(MERIT_JS());
    }
    await meritAssetsPromise;
    return global.IMIS_MERIT_REPORT;
  }

  function loadScriptFallback(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  /** Map automatic-grading API payload → merit report shape (computation already done server-side). */
  function gradingReportToMeritShape(report, options = {}) {
    const grade = report.grade || "Grade 7";
    const curriculum = report.curriculum || "CBC";
    const rows = (report.learners || []).map((r) => ({
      name: r.full_name,
      learner_name: r.full_name,
      stream: r.stream,
      gender: r.gender,
      rank: r.rank,
      mean_pct: r.mean,
      mean: r.mean,
      total_points: r.points,
      overall_band: curriculum === "844" ? r.overall : r.overall,
      marks: r.by_la || {}
    }));
    return {
      reportTitle: options.title || `Automatic Grading — ${grade} (${curriculum})`,
      institution: { name: options.institutionName || global.portalContext?.institution_name || "Institution" },
      meta: { status: "provisional", system: curriculum, batch: report.batch_id },
      exam: {
        grade,
        stream: report.stream || "All",
        term: options.term || "—",
        academicYear: options.academicYear || "—"
      },
      schoolKpi: { meanScore: report.grade_mean != null ? `${report.grade_mean}%` : "—", assessed: rows.length },
      fullMeritByGrade: [{ grade, rows, streamMean: report.stream_means || {} }],
      learningAreas: Object.keys(report.learning_area_means || {}),
      laAnalysis: report.learning_area_means || {},
      gradeOverallMeans: [report.grade_mean],
      source: "assessment_academic_auto_grade"
    };
  }

  function renderGradingPanel(container, report) {
    if (!container || !report) return;
    const curriculum = esc(report.curriculum);
    const laRows = Object.entries(report.learning_area_means || {})
      .map(
        ([la, stat]) =>
          `<tr><td>${esc(la)}</td><td>${stat.mean != null ? esc(stat.mean) + "%" : "—"}</td><td>${esc(stat.count || 0)}</td></tr>`
      )
      .join("");
    const streamRows = Object.entries(report.stream_means || {})
      .map(([st, mean]) => `<tr><td>${esc(st)}</td><td>${mean != null ? esc(mean) + "%" : "—"}</td></tr>`)
      .join("");
    const learnerRows = (report.learners || [])
      .slice(0, 200)
      .map(
        (r) =>
          `<tr><td>${esc(r.rank)}</td><td>${esc(r.full_name)}</td><td>${esc(r.stream || "—")}</td><td>${r.mean != null ? esc(r.mean) + "%" : "—"}</td><td>${esc(r.overall || "—")}</td><td>${esc(r.points ?? "—")}</td></tr>`
      )
      .join("");

    container.innerHTML = `
      <div class="aa-panel module-header-card submodule-section-gold">
        <h3>Results Processing — Automatic Grading</h3>
        <p class="small-note">${curriculum} engine · ${esc(report.learner_count || 0)} learners · ${esc(report.elapsed_ms || 0)}ms · lookup ${esc(report.lookup_size || 0)} keys</p>
        <div class="aa-scope-bar">
          <span>Grade mean: <strong>${report.grade_mean != null ? esc(report.grade_mean) + "%" : "—"}</strong></span>
          <span>Batch: <strong>${esc(report.batch_id || "—")}</strong></span>
        </div>
      </div>
      <div class="aa-grading-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">
        <div class="aa-panel"><h4>Learning area means</h4>
          <table class="data-table"><thead><tr><th>Learning area</th><th>Mean %</th><th>n</th></tr></thead><tbody>${laRows || "<tr><td colspan='3'>No marks</td></tr>"}</tbody></table>
        </div>
        <div class="aa-panel"><h4>Stream means</h4>
          <table class="data-table"><thead><tr><th>Stream</th><th>Mean %</th></tr></thead><tbody>${streamRows || "<tr><td colspan='2'>—</td></tr>"}</tbody></table>
        </div>
      </div>
      <div class="aa-panel" style="margin-top:12px">
        <h4>Ranked learners</h4>
        <table class="data-table"><thead><tr><th>#</th><th>Name</th><th>Stream</th><th>Mean</th><th>Overall</th><th>Pts</th></tr></thead>
        <tbody>${learnerRows || "<tr><td colspan='6'>No learners</td></tr>"}</tbody></table>
      </div>
      <div data-aa-merit-full-host style="margin-top:16px"></div>`;
  }

  async function renderMeritVisual(container, report, options = {}) {
    renderGradingPanel(container, report);
    const host = container.querySelector("[data-aa-merit-full-host]");
    if (!host) return;
    try {
      const MR = await global.IMIS_AA_SHARED.withTimeout(
        ensureMeritRenderer(),
        10000,
        "Merit report renderer"
      );
      if (MR?.renderMeritPage) {
        const meritData = gradingReportToMeritShape(report, options);
        host.innerHTML = `<h4 style="margin:0 0 8px">Merit list view (official layout)</h4>${MR.renderMeritPage(meritData, { skipMeritListRebuild: true })}`;
      }
    } catch (err) {
      host.innerHTML = `<p class="small-note">Merit full layout: ${esc(err.message)}</p>`;
    }
  }

  global.IMIS_AA_MERIT_PRESENTER = {
    renderGradingPanel,
    renderMeritVisual,
    gradingReportToMeritShape,
    ensureMeritRenderer
  };
})(typeof window !== "undefined" ? window : globalThis);
