/**
 * IMIS Exam Phase 4 — CBC assessment renderers (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const TABS = new Set([
    "cbc-center", "competency-tracking", "portfolio-mgmt", "continuous-assessment",
    "competency-evidence-repository", "cbc-progression-tracker", "learner-mastery-tracker"
  ]);
  const BANDS = ["EE", "ME", "AE", "BE", "EM"];

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }

  function bandRow() {
    return `<div class="ex-cbc-band-row">${BANDS.map((b) =>
      `<div class="ex-kpi" style="--ac:#0891B2"><div class="ex-kpi__val">${esc(b)}</div><div class="ex-kpi__lbl">${esc({ EE: "Exceeding", ME: "Meeting", AE: "Approaching", BE: "Below", EM: "Emerging" }[b])}</div></div>`
    ).join("")}</div>`;
  }

  function threePanel(title, left, center, right) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: bandRow(),
      chartRow: kit.buildExChartRow([
        { title: "Mastery trend", canvasId: "ex-cbc-trend", accent: "#0891B2" },
        { title: "Evidence types", canvasId: "ex-cbc-ev", accent: "#0D5E6E" },
        { title: "CA weights", canvasId: "ex-cbc-ca", accent: "#F5A623" },
        { title: "Progression", canvasId: "ex-cbc-prog", accent: "#7C3AED" }
      ]),
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>${esc(title)} — Learners</h4>${left}</div>`,
        `<div class="ex-ws-panel"><h4>Competency workspace</h4>${center}</div>`,
        `<div class="ex-ws-panel"><h4>Evidence & actions</h4>${right}</div>`
      )
    });
  }

  function renderCBCAssessmentCenter() {
    return threePanel("CBC Assessment", `<p>142 learners · Term 2</p>`, `<p>6-band horizontal dashboard + competency matrix.</p>`, `<button type="button" class="ex-btn-sm" data-ex-cbc-validate-bands>Validate bands</button>`);
  }

  function renderCompetencyTrackingCenter() {
    return threePanel("Competency Tracking", LK().buildExTable(["Learner", "Competency", "Band"], [["Amina W.", "NUM-001", "ME"]]), `<p>Learner competency matrix with evidence links.</p>`, `<button type="button" class="ex-btn-sm">Link evidence</button>`);
  }

  function renderPortfolioAssessment() {
    return threePanel("Portfolio", `<p>Upload artifacts</p>`, `<p>Tag competencies on portfolio items.</p>`, `<button type="button" class="ex-btn-sm">Upload artifact</button>`);
  }

  function renderContinuousAssessment() {
    return threePanel("Continuous Assessment", `<p>CAT 10% · Project 20% · End Term 60%</p>`, `<p>CA weight matrix — must sum to 100%.</p>`, `<button type="button" class="ex-btn-sm" data-ex-ca-save>Save weights</button>`);
  }

  function renderCompetencyEvidenceRepository() {
    return threePanel("Evidence Repository", `<p>PDF · Image · Video vault</p>`, `<p>Retention policies apply per artifact.</p>`, `<button type="button" class="ex-btn-sm">Upload evidence</button>`);
  }

  function renderCBCProgressionTracker() {
    return threePanel("Progression", `<p>Term-over-term band shifts</p>`, `<canvas id="ex-cbc-prog-chart"></canvas>`, `<button type="button" class="ex-btn-sm">Export progression</button>`);
  }

  function renderLearnerMasteryTracker() {
    return threePanel("Mastery Tracker", `<p>Per-learner mastery flags</p>`, `<p>Matrix: competencies × achievement levels.</p>`, `<button type="button" class="ex-btn-sm">Flag at-risk</button>`);
  }

  const RENDERERS = {
    "cbc-center": renderCBCAssessmentCenter,
    "competency-tracking": renderCompetencyTrackingCenter,
    "portfolio-mgmt": renderPortfolioAssessment,
    "continuous-assessment": renderContinuousAssessment,
    "competency-evidence-repository": renderCompetencyEvidenceRepository,
    "cbc-progression-tracker": renderCBCProgressionTracker,
    "learner-mastery-tracker": renderLearnerMasteryTracker
  };

  function render(tab) { return (RENDERERS[tab] || renderCBCAssessmentCenter)(); }

  function wire(root) {
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
    global.IMIS_EXAM_CHARTS?.initChartRow?.(root, [
      { id: "ex-cbc-trend", type: "line" },
      { id: "ex-cbc-ev", type: "doughnut" },
      { id: "ex-cbc-ca", type: "bar" },
      { id: "ex-cbc-prog", type: "line" }
    ]);
    root.querySelector("[data-ex-cbc-validate-bands]")?.addEventListener("click", async () => {
      const bands = [{ code: "EE", min: 80, max: 100 }, { code: "ME", min: 60, max: 79 }, { code: "AE", min: 40, max: 59 }];
      if (typeof request === "function") {
        try {
          await request("/api/exam-engine/cbc/bands/validate", { method: "POST", body: JSON.stringify({ bands }) });
          alert("Bands valid — no overlap.");
        } catch (err) { alert(err.message || "Band overlap detected."); }
      }
    });
  }

  global.IMIS_EXAM_CBC = { REV, TABS, RENDERERS, render, wire, hasTab: (t) => TABS.has(t), BANDS };
})(typeof window !== "undefined" ? window : globalThis);
