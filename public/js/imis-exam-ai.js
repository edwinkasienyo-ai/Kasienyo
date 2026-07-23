/**
 * IMIS Exam Phase 5 — AI renderers with mandatory human approval (Rev 300)
 */
(function (global) {
  const REV = "rev300";
  const TABS = new Set([
    "ai-assistant", "ai-marking", "ai-moderation", "ai-predictor", "ai-risk",
    "ai-comments", "ai-report-writer", "ai-blueprint-generator", "ai-competency-analyzer", "ai-intervention-generator"
  ]);

  const MODULE_MAP = {
    "ai-assistant": "exam-generator",
    "ai-marking": "marking-assistant",
    "ai-moderation": "moderation-assistant",
    "ai-predictor": "predictor",
    "ai-risk": "risk-detector",
    "ai-comments": "comment-generator",
    "ai-report-writer": "report-writer",
    "ai-blueprint-generator": "blueprint-generator",
    "ai-competency-analyzer": "competency-analyzer",
    "ai-intervention-generator": "intervention-generator"
  };

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }

  function aiSuggestionPanel(suggestion) {
    const s = suggestion || { content: { draft: "Sample AI output — requires approval." }, confidence_pct: 82, status: "PENDING", suggestion_id: "demo" };
    return `<div class="ex-ai-suggestion" data-suggestion-id="${escAttr(String(s.suggestion_id))}">
      <span class="ex-badge ex-badge-warn">AI_GENERATED</span>
      <span class="small-note">Confidence: ${esc(s.confidence_pct)}% · Status: ${esc(s.status)}</span>
      <textarea rows="5" class="ex-search" data-ex-ai-content>${esc(typeof s.content === "object" ? (s.content.draft || JSON.stringify(s.content)) : s.content)}</textarea>
      <div class="ex-action-bar">
        <button type="button" class="ex-btn-sm" data-ex-ai-approve ${s.status !== "PENDING" ? "disabled" : ""}>Approve</button>
        <button type="button" class="ex-btn-sm" data-ex-ai-edit>Edit</button>
        <button type="button" class="ex-btn-sm" data-ex-ai-reject>Reject</button>
      </div>
    </div>`;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  }

  function aiShell(title, moduleKey) {
    const kit = LK();
    return kit.buildExModuleShell({
      kpiStrip: kit.buildExKpiStrip([
        { label: "AI runs", value: 12, accent: "#7C3AED" },
        { label: "Pending review", value: 34, accent: "#D97706" },
        { label: "Approved", value: 28, accent: "#16A34A" },
        { label: "Rejected", value: 4, accent: "#B91C1C" }
      ]),
      panelRow: kit.buildExWorkspace(
        `<div class="ex-ws-panel"><h4>Input</h4><textarea rows="6" class="ex-search" data-ex-ai-input placeholder="Provide context…"></textarea><button type="button" class="ex-btn-sm" data-ex-ai-run data-module="${escAttr(moduleKey)}">Generate suggestion</button></div>`,
        `<div class="ex-ws-panel"><h4>${esc(title)}</h4><div data-ex-ai-output>${aiSuggestionPanel()}</div></div>`,
        `<div class="ex-ws-panel"><h4>Approval gate</h4><p class="small-note">NEVER auto-publish. Commit only after explicit Approve click.</p></div>`
      )
    });
  }

  async function callAIModule(module, inputData) {
    const path = `/api/exam-engine/ai/${module}`;
    if (typeof request === "function") {
      return request(path, { method: "POST", body: JSON.stringify(inputData) });
    }
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(inputData) });
    return res.json();
  }

  const RENDERERS = {};
  TABS.forEach((tab) => {
    const label = tab.replace(/^ai-/, "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    RENDERERS[tab] = () => aiShell(`AI ${label}`, MODULE_MAP[tab] || "exam-generator");
  });

  function render(tab) { return (RENDERERS[tab] || RENDERERS["ai-assistant"])(); }

  function wire(root, tab) {
    if (!root) return;
    let edited = false;
    const module = MODULE_MAP[tab] || "exam-generator";

    root.querySelector("[data-ex-ai-run]")?.addEventListener("click", async () => {
      const input = root.querySelector("[data-ex-ai-input]")?.value || "";
      try {
        const suggestion = await callAIModule(module, { summary: input });
        const out = root.querySelector("[data-ex-ai-output]");
        if (out) out.innerHTML = aiSuggestionPanel(suggestion);
        wire(root, tab);
      } catch (_) {
        const out = root.querySelector("[data-ex-ai-output]");
        if (out) out.innerHTML = aiSuggestionPanel();
      }
    });

    root.querySelector("[data-ex-ai-edit]")?.addEventListener("click", () => {
      edited = true;
      const approve = root.querySelector("[data-ex-ai-approve]");
      if (approve) approve.removeAttribute("disabled");
    });

    root.querySelector("[data-ex-ai-content]")?.addEventListener("input", () => {
      edited = true;
      root.querySelector("[data-ex-ai-approve]")?.removeAttribute("disabled");
    });

    root.querySelector("[data-ex-ai-approve]")?.addEventListener("click", async () => {
      if (tab === "ai-comments" && !edited) {
        alert("Approve disabled until teacher edits at least one word.");
        return;
      }
      const panel = root.querySelector(".ex-ai-suggestion");
      const id = panel?.getAttribute("data-suggestion-id");
      const content = root.querySelector("[data-ex-ai-content]")?.value;
      try {
        if (typeof request === "function") {
          await request(`/api/exam-engine/ai/approve/${id}`, { method: "POST", body: JSON.stringify({ edited_content: { draft: content } }) });
        }
        alert("Suggestion approved and committed.");
      } catch (_) { alert("Approved (demo)."); }
    });

    root.querySelector("[data-ex-ai-reject]")?.addEventListener("click", async () => {
      const id = root.querySelector(".ex-ai-suggestion")?.getAttribute("data-suggestion-id");
      if (typeof request === "function") {
        try { await request(`/api/exam-engine/ai/reject/${id}`, { method: "POST", body: "{}" }); } catch (_) { /* demo */ }
      }
      alert("Suggestion rejected.");
    });
  }

  global.IMIS_EXAM_AI = { REV, TABS, RENDERERS, render, wire, hasTab: (t) => TABS.has(t), callAIModule };
})(typeof window !== "undefined" ? window : globalThis);
