/**
 * IMIS Exam Creation Hub — session-scoped creation modules (Rev 306)
 */
(function (global) {
  const REV = "rev320";

  const HUB_SECTIONS = new Set([
    "assessment-factory", "blueprint-engine", "assessment-bank",
    "ai-exam-generator", "bulk-exam-generator",
    "cbc-assessment-generator", "practical-assessment-generator", "oral-assessment-generator",
    "project-assessment-generator", "marking-scheme"
  ]);

  const SECTION_LABELS = {
    "assessment-factory": "Assessment Factory",
    "blueprint-engine": "Blueprint Engine",
    "question-bank": "Question Bank",
    "assessment-bank": "Assessment Bank",
    "exam-generation": "Exam Generation",
    "ai-exam-generator": "AI Exam Generator",
    "bulk-exam-generator": "Bulk Exam Generator",
    "cbc-assessment-generator": "CBC Assessment Generator",
    "practical-assessment-generator": "Practical Assessment Generator",
    "oral-assessment-generator": "Oral Assessment Generator",
    "project-assessment-generator": "Project Assessment Generator",
    "marking-scheme": "Marking Scheme Center"
  };

  let state = { sessions: [], session: null, kpis: {}, gate: null, blueprintValid: null };

  function LK() { return global.IMIS_EXAM_LAYOUT_KIT || {}; }
  function esc(t) {
    if (typeof escapeHtml === "function") return escapeHtml(t);
    const d = document.createElement("div"); d.textContent = String(t ?? ""); return d.innerHTML;
  }
  function instQ(extra) {
    const i = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    const base = i ? `institution_id=${i}` : "";
    if (!extra) return base ? `?${base}` : "";
    return base ? `?${base}&${extra}` : `?${extra}`;
  }
  async function api(path, opts) {
    if (typeof request === "function") return request(path, opts);
    const res = await fetch(path, { ...opts, headers: { "Content-Type": "application/json", ...(opts?.headers || {}) } });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  }

  function sessionSelector(selectedId) {
    const opts = state.sessions.map((s) =>
      `<option value="${esc(String(s.id))}"${String(selectedId) === String(s.id) ? " selected" : ""}>${esc(s.examination_name || s.session_name)} — ${esc(s.academic_year)} ${esc(s.term)}</option>`
    ).join("");
    return `<div class="ex-filter-row imis-exam-creation-session-bar">
      <label>Examination Session (Approved+)
        <select data-creation-session aria-label="Examination session"><option value="">Select session</option>${opts}</select>
      </label>
      <span class="small-note" data-creation-session-meta>${state.session ? `${esc(state.session.academic_year)} · ${esc(state.session.term)} · ${esc((state.session.grades || []).join(", "))}` : "Inherits year/term/grade/LA from planning session"}</span>
    </div>`;
  }

  function readOnlyContextFields() {
    const s = state.session || {};
    return `<div class="ex-h-scroll-row imis-exam-creation-context">
      <label>Academic Year<input type="text" readonly value="${esc(s.academic_year || global.IMIS_EXAM_ACADEMIC_CONTEXT?.academic_year || "")}" data-creation-year /></label>
      <label>Term<input type="text" readonly value="${esc(s.term || global.IMIS_EXAM_ACADEMIC_CONTEXT?.term || "")}" data-creation-term /></label>
      <label>Grade<input type="text" readonly value="${esc((s.grades || [])[0] || global.IMIS_EXAM_ACADEMIC_CONTEXT?.grade || "")}" data-creation-grade /></label>
      <label>Learning Area<input type="text" readonly value="${esc((s.learning_areas || [])[0] || global.IMIS_EXAM_ACADEMIC_CONTEXT?.learning_area || "")}" data-creation-la /></label>
    </div>`;
  }

  function renderFactory(section) {
    const k = state.kpis || {};
    return `${sessionSelector(state.selectedSessionId)}
    ${readOnlyContextFields()}
    ${LK().buildExKpiStrip([
      { label: "Factories", value: k.factories ?? 0, accent: "#0D5E6E" },
      { label: "Blueprints", value: k.blueprints ?? 0, accent: "#F5A623" },
      { label: "Generated", value: k.generated ?? 0, accent: "#16A34A" },
      { label: "Marking schemes", value: k.marking_schemes ?? 0, accent: "#0891B2" }
    ])}
    ${LK().buildExApprovalChain()}
    <div class="ex-ws-panel-row imis-exam-creation-panels">
      <div class="ex-ws-panel"><h4>Factory profile</h4><p class="small-note">Session-scoped artifact generation. Grade/LA from session — not recreated here.</p><button type="button" class="ex-btn-sm" data-creation-open-factory>Configure factory</button></div>
      <div class="ex-ws-panel"><h4>Blueprint validation</h4><div data-creation-bp-status>${state.blueprintValid === true ? "✅ Valid" : state.blueprintValid === false ? "❌ Invalid" : "Run validation"}</div><button type="button" class="ex-btn-sm" data-creation-validate-bp>Validate blueprint</button></div>
      <div class="ex-ws-panel"><h4>Generation gate</h4><ul class="small-note">${(state.gate?.blockers || ["Select session to check gate"]).map((b) => `<li>${esc(b)}</li>`).join("")}</ul><button type="button" class="ex-btn-sm" data-creation-generate ${state.gate?.ready ? "" : "disabled"}>Generate examination</button></div>
    </div>`;
  }

  function renderBlueprint(section) {
    return `${sessionSelector(state.selectedSessionId)}
    ${readOnlyContextFields()}
    ${LK().buildExApprovalChain()}
    <div class="ex-ws-panel-row">
      <div class="ex-ws-panel"><h4>Blueprint profile</h4><p>Cognitive mix must total 100%. Session scope enforced.</p></div>
      <div class="ex-ws-panel"><h4>Validation</h4><button type="button" class="ex-btn-sm" data-creation-validate-bp>Validate</button><div data-creation-bp-result class="small-note"></div></div>
      <div class="ex-ws-panel"><h4>Preview</h4><p class="small-note">Serial numbers assigned on generation.</p></div>
    </div>`;
  }

  function renderGeneric(section) {
    const label = SECTION_LABELS[section] || section;
    return `${sessionSelector(state.selectedSessionId)}
    ${readOnlyContextFields()}
    ${LK().buildExKpiStrip([
      { label: "Module", value: label, accent: "#0D5E6E" },
      { label: "Session", value: state.selectedSessionId || "—", accent: "#F5A623" },
      { label: "Status", value: state.session?.status || "—", accent: "#16A34A" },
      { label: "Gate", value: state.gate?.ready ? "Ready" : "Blocked", accent: state.gate?.ready ? "#16A34A" : "#B91C1C" }
    ])}
    ${LK().buildExApprovalChain()}
    <div class="ex-ws-panel"><h4>${esc(label)}</h4><p class="small-note">Session context inherited from Examination Planning. Academic year, term, grade, and learning area are read-only.</p>
      ${section === "exam-generation" ? `<button type="button" class="ex-btn-sm" data-creation-open-generation>Open Paper Engine</button>` : ""}
      ${section === "marking-scheme" ? `<button type="button" class="ex-btn-sm" data-creation-save-scheme>Save marking scheme</button>` : ""}
    </div>`;
  }

  function render(section) {
    if (section === "assessment-factory") return renderFactory(section);
    if (section === "blueprint-engine") return renderBlueprint(section);
    return renderGeneric(section);
  }

  async function loadSessions() {
    try {
      const data = await api(`/api/exam-engine/creation/sessions${instQ()}`);
      state.sessions = data.items || [];
    } catch (_) {
      state.sessions = [];
    }
  }

  async function loadSessionContext(sessionId) {
    if (!sessionId) { state.session = null; state.gate = null; return; }
    try {
      const data = await api(`/api/exam-engine/creation/sessions/${sessionId}/context${instQ()}`);
      state.session = data.session || data.context;
      const gate = await api(`/api/exam-engine/creation/gate${instQ(`session_id=${sessionId}`)}`);
      state.gate = gate;
      const factory = await api(`/api/exam-engine/assessment-factory${instQ(`session_id=${sessionId}`)}`);
      state.kpis = factory.kpis || {};
    } catch (_) {
      state.session = null;
      state.gate = { ready: false, blockers: ["Could not load session context."] };
    }
  }

  async function wire(root, section) {
    if (!root) return;
    await loadSessions();
    if (state.selectedSessionId) await loadSessionContext(state.selectedSessionId);

    root.querySelector("[data-creation-session]")?.addEventListener("change", async (ev) => {
      state.selectedSessionId = ev.target.value || null;
      await loadSessionContext(state.selectedSessionId);
      const host = root.closest(".imis-exam-phase-module") || root;
      host.innerHTML = render(section);
      await wire(host, section);
    });

    root.querySelector("[data-creation-validate-bp]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select examination session first.");
      try {
        const bps = await api(`/api/exam-engine/blueprints${instQ()}`);
        const bpId = bps.items?.[0]?.id;
        if (!bpId) return alert("No blueprint found. Create one in Blueprint Engine.");
        const result = await api(`/api/exam-engine/blueprints/${bpId}/validate${instQ()}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid })
        });
        state.blueprintValid = result.valid;
        const el = root.querySelector("[data-creation-bp-status]") || root.querySelector("[data-creation-bp-result]");
        if (el) el.textContent = result.valid ? "✅ Blueprint valid for session." : `❌ ${(result.errors || []).join("; ")}`;
      } catch (e) { alert(e.message || "Validation failed."); }
    });

    root.querySelector("[data-creation-generate]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select session first.");
      try {
        const bps = await api(`/api/exam-engine/blueprints${instQ()}`);
        const bpId = bps.items?.[0]?.id;
        const result = await api(`/api/exam-engine/creation/generate${instQ()}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid, blueprint_id: bpId, grade: state.session?.grades?.[0], learning_area: state.session?.learning_areas?.[0] })
        });
        alert(`Generated: ${result.serial_number || result.id}`);
        await loadSessionContext(sid);
      } catch (e) { alert(e.message || "Generation blocked."); }
    });

    root.querySelector("[data-creation-open-generation]")?.addEventListener("click", () => {
      if (global.IMIS_EXAM_ENGINE?.routeSubmodule) {
        void global.IMIS_EXAM_ENGINE.routeSubmodule("exam-generation", { session_id: state.selectedSessionId });
      }
    });

    root.querySelector("[data-creation-open-factory]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select session first.");
      try {
        await api(`/api/exam-engine/assessment-factory${instQ()}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid, title: "Session Factory", grade: state.session?.grades?.[0], learning_area: state.session?.learning_areas?.[0] })
        });
        alert("Assessment factory profile saved.");
      } catch (e) { alert(e.message || "Save failed."); }
    });

    global.IMIS_EXAM_CHARTS?.progressiveLoad?.(root);
  }

  global.IMIS_EXAM_CREATION_HUB = {
    REV,
    HUB_SECTIONS,
    render,
    wire,
    hasTab: (t) => HUB_SECTIONS.has(t)
  };
})(typeof window !== "undefined" ? window : globalThis);
