(function (global) {
  const API = "/api/assessment-intelligence";
  const REV = "rev-aic-phase1-v2";
  const POLL_MS = 30000;
  let pollTimer = null;

  function esc(t) {
    const d = document.createElement("div");
    d.textContent = String(t ?? "");
    return d.innerHTML;
  }

  function instQuery(extra = {}) {
    const parts = [];
    const inst = Number(
      global.IMIS_DASHBOARD_DATA?.getSsdInstitutionId?.()
      || sessionStorage.getItem("imis_ssd_institution_id")
      || global.dashboardSummaryInstitutionId
      || global.portalContext?.institution_id
      || 0
    );
    if (inst) parts.push(`institution_id=${inst}`);
    Object.entries(extra).forEach(([k, v]) => {
      if (v != null && v !== "") parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
    });
    return parts.length ? `?${parts.join("&")}` : "";
  }

  async function api(path, opts = {}) {
    const token = global.getDashboardAuthToken?.() || localStorage.getItem("imis_token") || localStorage.getItem("token") || "";
    const fetchFn = global.IMIS_HTTP_CIRCUIT?.fetch || fetch;
    const res = await fetchFn(`${API}${path}`, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function card(label, value, suffix = "", extraClass = "") {
    const display = value == null || value === "" ? "—" : `${value}${suffix}`;
    return `<article class="card stats-card ${extraClass}"><h4>${esc(label)}</h4><strong>${esc(display)}</strong></article>`;
  }

  function renderFormativeRow(cards = {}) {
    return `<div class="analytics-summary-row">
      ${card("Mean Score", cards.meanScore, cards.meanScore != null ? "%" : "")}
      ${card("Pass Rate", cards.passRate, cards.passRate != null ? "%" : "")}
      ${card("Formative Completion", cards.formativeCompletion, cards.formativeCompletion != null ? "%" : "")}
      ${card("Missing Assessments", cards.missingAssessments ?? "—")}
      ${card("Intervention Flags", cards.interventionFlags ?? "—")}
    </div>`;
  }

  function renderSummativeRow(summative) {
    if (!summative) {
      return `<div class="analytics-summary-row">
        ${card("Mean Score", "—")}${card("Median", "—")}${card("Std. Deviation", "—")}
        ${card("Highest Score", "—")}${card("Lowest Score", "—")}${card("Pass Rate", "—")}${card("Fail Rate", "—")}
      </div>`;
    }
    return `<div class="analytics-summary-row">
      ${card("Mean Score", summative.mean, "%")}
      ${card("Median", summative.median, "%")}
      ${card("Std. Deviation", summative.stdDev, "%")}
      ${card("Highest Score", summative.highest, "%")}
      ${card("Lowest Score", summative.lowest, "%")}
      ${card("Pass Rate", summative.passRate, "%")}
      ${card("Fail Rate", summative.failRate, "%")}
    </div>`;
  }

  function renderTermComparisonRow(comparison) {
    const c = comparison || {};
    const trendClass = c.trend === "improving" ? "trend-improving"
      : c.trend === "declining" ? "trend-declining"
        : c.trend === "stable" ? "trend-stable" : "";
    const trendLabel = c.trend === "insufficient-data" ? "Insufficient data"
      : String(c.trend || "—").replace(/^\w/, (m) => m.toUpperCase());
    const changeDisplay = c.change != null ? (c.change > 0 ? `+${c.change}` : c.change) : null;
    return `<div class="analytics-summary-row">
      ${card("Previous Term Mean", c.prevMean, c.prevMean != null ? "%" : "")}
      ${card("Current Term Mean", c.curMean, c.curMean != null ? "%" : "")}
      ${card("Change (%)", changeDisplay, changeDisplay != null ? "" : "")}
      ${card("Trend", trendLabel, "", trendClass)}
    </div>`;
  }

  function renderFormativeDetail(formative) {
    if (!formative) return `<p class="small-note">Select a learner to view formative learning-area detail.</p>`;
    const areas = Object.values(formative.byLearningArea || {});
    if (!areas.length) {
      return `<p class="small-note">No formative records this term. Missing learning areas: ${(formative.missing || []).length}.</p>`;
    }
    return `<table class="imis-aic-table"><thead><tr><th>Learning Area</th><th>Overall Avg</th><th>Assessment Types</th></tr></thead><tbody>
      ${areas.map((la) => `<tr>
        <td>${esc(la.learning_area || la.learning_area_id)}</td>
        <td>${la.overallAvg != null ? esc(la.overallAvg) + "%" : "—"}</td>
        <td>${esc(Object.keys(la.types || {}).join(", ") || "—")}</td>
      </tr>`).join("")}
    </tbody></table>`;
  }

  function renderSummativeDetail(summative) {
    if (!summative) return `<p class="small-note">Enter a batch ID to load summative class analytics.</p>`;
    return `<p class="small-note">Learners: <strong>${esc(summative.learnerCount)}</strong> · Source: ${esc(summative.source || "—")}</p>`;
  }

  async function loadSummary(root, params) {
    const data = await api(`/centre/summary${instQuery(params)}`);
    root.querySelector("#aicFormativeRow").innerHTML = renderFormativeRow(data.formativeCards || data.cards || {});
    root.querySelector("#aicSummativeRow").innerHTML = renderSummativeRow(data.summative);
    root.querySelector("#aicTermRow").innerHTML = renderTermComparisonRow(data.termComparison);
    root.querySelector("#aicFormativeDetail").innerHTML = renderFormativeDetail(data.formative);
    root.querySelector("#aicSummativeDetail").innerHTML = renderSummativeDetail(data.summative);
    root.querySelector("#aicStatus").textContent = `Updated ${new Date().toLocaleTimeString()}`;
  }

  async function render(host) {
    if (!host) return;
    host.innerHTML = `<div class="imis-aic-root"><p class="small-note">Loading Assessment Intelligence Centre…</p></div>`;
    const root = host.querySelector(".imis-aic-root");

    root.innerHTML = `
      <div class="module-header-card submodule-section-gold imis-aic-header">
        <h3>Assessment Intelligence Centre</h3>
        <p class="small-note">Phase 1 — formative per-learner, summative class stats, and term-over-term comparison. Each section uses a horizontal card row.</p>
      </div>
      <div class="imis-aic-toolbar">
        <label class="small-note">Batch ID</label>
        <input type="number" id="aicBatchId" placeholder="e.g. 58" min="1" />
        <label class="small-note">Learner ID</label>
        <input type="number" id="aicLearnerId" placeholder="Optional" min="1" />
        <label class="small-note">Term</label>
        <select id="aicTerm"><option>Term One</option><option selected>Term Two</option><option>Term Three</option></select>
        <label class="small-note">Previous term</label>
        <select id="aicPrevTerm"><option>Term One</option><option selected>Term Two</option><option>Term Three</option></select>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" id="aicRefresh"><i class="fa fa-sync"></i> Refresh</button>
        <span id="aicStatus" class="small-note"></span>
      </div>
      <section class="assessment-analytics">
        <h3>Formative Assessment — This Learner / Class</h3>
        <div id="aicFormativeRow"></div>
        <h3>Summative Assessment — This Exam / Term</h3>
        <div id="aicSummativeRow"></div>
        <h3>Term-Over-Term Comparison</h3>
        <div id="aicTermRow"></div>
      </section>
      <div class="imis-aic-panels">
        <section class="imis-aic-panel"><h4>Formative Detail</h4><div id="aicFormativeDetail"></div></section>
        <section class="imis-aic-panel"><h4>Summative Detail</h4><div id="aicSummativeDetail"></div></section>
      </div>`;

    const refresh = async () => {
      const term = root.querySelector("#aicTerm")?.value || "Term Two";
      let prevTerm = root.querySelector("#aicPrevTerm")?.value || "Term One";
      if (term === "Term Two" && prevTerm === "Term Two") prevTerm = "Term One";
      if (term === "Term Three" && prevTerm === "Term Three") prevTerm = "Term Two";
      const params = {
        batch_id: root.querySelector("#aicBatchId")?.value || "",
        learner_id: root.querySelector("#aicLearnerId")?.value || "",
        term,
        previous_term: prevTerm,
        academic_year: new Date().getFullYear()
      };
      try {
        await loadSummary(root, params);
      } catch (e) {
        root.querySelector("#aicStatus").textContent = e.message || "Load failed";
      }
    };

    root.querySelector("#aicTerm")?.addEventListener("change", () => {
      const term = root.querySelector("#aicTerm")?.value;
      const prevSel = root.querySelector("#aicPrevTerm");
      if (term === "Term Two") prevSel.value = "Term One";
      if (term === "Term Three") prevSel.value = "Term Two";
    });

    root.querySelector("#aicRefresh")?.addEventListener("click", refresh);
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(refresh, POLL_MS);
    await refresh();
  }

  function dispose() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  global.IMIS_ASSESSMENT_INTELLIGENCE_CENTRE = { REV, render, dispose };
})(typeof window !== "undefined" ? window : globalThis);
