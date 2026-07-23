/**
 * IMIS Exam Phase 3 — Creation extended renderers (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const TABS = new Set([
    "blueprint-engine", "assessment-bank", "marking-scheme", "bulk-exam-generator",
    "cbc-assessment-generator", "practical-assessment-generator", "oral-assessment-generator",
    "project-assessment-generator", "ai-exam-generator"
  ]);

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }
  function instQ() {
    const i = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return i ? `?institution_id=${i}` : "";
  }

  function threePanel(title, left, center, right) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "Blueprints", value: 12, accent: "#0D5E6E" },
        { label: "Draft papers", value: 8, accent: "#F5A623" },
        { label: "Approved", value: 67, accent: "#16A34A" },
        { label: "Bulk jobs", value: 3, accent: "#7C3AED" }
      ]),
      approvalChain: kit.buildExApprovalChain(),
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>${esc(title)} — Profile</h4>${left}</div>`,
        `<div class="ex-ws-panel"><h4>Builder</h4>${center}</div>`,
        `<div class="ex-ws-panel"><h4>Preview & QR</h4>${right}</div>`
      )
    });
  }

  function renderBlueprintEngine() {
    return threePanel("Blueprint Engine",
      `<p>Grade 7 · Mathematics · End Term</p><button type="button" class="ex-btn-sm" data-ex-bp-validate>Validate cognitive mix</button>`,
      `<p>Knowledge 30% · Application 40% · Analysis 30%</p>`,
      `<p>Serial: EX-2026-G7-0001</p><div id="exCreationQr" class="small-note">QR renders after paper save</div>`
    );
  }

  function renderAssessmentBank() {
    return threePanel("Assessment Bank",
      `<select><option>All types</option><option>CAT</option><option>End Term</option></select>`,
      `<p>Instrument library — search and reuse assessments.</p>`,
      `<button type="button" class="ex-btn-sm">Add instrument</button>`
    );
  }

  function renderMarkingScheme() {
    return threePanel("Marking Scheme",
      `<p>Linked paper: G7 Maths T2</p>`,
      `<textarea rows="8" placeholder="Marking scheme content…" class="ex-search"></textarea>`,
      `<button type="button" class="ex-btn-sm">Save scheme</button>`
    );
  }

  function renderBulkGenerator() {
    return threePanel("Bulk Generator",
      `<p>Batch: 120 learners · Grade 7</p>`,
      `<ul class="small-note"><li>G7 Maths — Approved</li><li>G7 English — Submitted</li></ul>`,
      `<button type="button" class="ex-btn-sm" data-ex-bulk-start>Start bulk job</button>`
    );
  }

  function renderGenericGenerator(name) {
    return threePanel(name,
      `<p>Assessment profile fields</p>`,
      `<p>Question / task builder workspace</p>`,
      `<p>Preview + approval chain</p>`
    );
  }

  const RENDERERS = {
    "blueprint-engine": renderBlueprintEngine,
    "assessment-bank": renderAssessmentBank,
    "marking-scheme": renderMarkingScheme,
    "bulk-exam-generator": renderBulkGenerator,
    "cbc-assessment-generator": () => renderGenericGenerator("CBC Generator"),
    "practical-assessment-generator": () => renderGenericGenerator("Practical Generator"),
    "oral-assessment-generator": () => renderGenericGenerator("Oral Generator"),
    "project-assessment-generator": () => renderGenericGenerator("Project Generator"),
    "ai-exam-generator": () => renderGenericGenerator("AI Exam Generator")
  };

  function render(tab) { return (RENDERERS[tab] || renderBlueprintEngine)(); }

  function wire(root) {
    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
    root.querySelector("[data-ex-bulk-start]")?.addEventListener("click", async () => {
      if (typeof request === "function") {
        try { await request(`/api/exam-engine/bulk-generation${instQ()}`, { method: "POST", body: JSON.stringify({ job_type: "exam_papers" }) }); } catch (_) { /* demo */ }
      }
    });
  }

  global.IMIS_EXAM_CREATION_EXTENDED = { REV, TABS, RENDERERS, render, wire, hasTab: (t) => TABS.has(t) };
})(typeof window !== "undefined" ? window : globalThis);
