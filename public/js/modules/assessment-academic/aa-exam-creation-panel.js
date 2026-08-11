/**
 * IMIS Assessment & Academic — exam creation hub (ported from imis-exam-creation-hub.js)
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;

  function resolveInstId(scopeInst) {
    const INST = global.IMIS_AA_INST_SCOPE;
    if (INST?.resolveInstId) return INST.resolveInstId({ institution_id: scopeInst });
    const role = String(global.portalContext?.role || "").toUpperCase().replace(/\s+/g, "_");
    const override = Number(global.dashboardSummaryInstitutionId || global.dashboardInstitutionOverride || 0);
    const portal = Number(global.portalContext?.institution_id || 0);
    const ssd = Number(global.sessionStorage?.getItem("imis_ssd_institution_id") || 0);
    const privileged = ["SUPER_SYSTEM_DEVELOPER", "SYSTEM_DEVELOPER", "MOD", "TSC"].includes(role);
    const id = Number(scopeInst || 0) || (privileged ? ssd || override || portal : portal);
    return id || 0;
  }

  function instQ(scopeInst, extra) {
    const i = resolveInstId(scopeInst);
    const base = i ? `institution_id=${i}` : "";
    if (!extra) return base ? `?${base}` : "";
    return base ? `?${base}&${extra}` : `?${extra}`;
  }

  async function api(path, opts = {}) {
    if (typeof global.request === "function") return global.request(path, opts);
    return AA().fetchAuth(path, opts);
  }

  function kpiStrip(items) {
    const LK = global.IMIS_EXAM_LAYOUT_KIT;
    if (LK?.buildExKpiStrip) return LK.buildExKpiStrip(items);
    return `<div class="aa-summary-grid">${items
      .map(
        (k) =>
          `<div class="aa-summary-card"><span class="aa-summary-label">${AA().escapeHtml(k.label)}</span><strong style="color:${AA().escapeHtml(k.accent || "#0D5E6E")}">${AA().escapeHtml(String(k.value ?? "—"))}</strong></div>`
      )
      .join("")}</div>`;
  }

  function approvalChain() {
    const LK = global.IMIS_EXAM_LAYOUT_KIT;
    return LK?.buildExApprovalChain ? LK.buildExApprovalChain() : "";
  }

  function sessionBar(state) {
    const opts = (state.sessions || [])
      .map(
        (s) =>
          `<option value="${AA().escapeHtml(String(s.id))}"${String(state.selectedSessionId) === String(s.id) ? " selected" : ""}>${AA().escapeHtml(s.examination_name || s.session_name || "Session")} — ${AA().escapeHtml(s.academic_year || "")} ${AA().escapeHtml(s.term || "")}</option>`
      )
      .join("");
    const meta = state.session
      ? `${AA().escapeHtml(state.session.academic_year || "")} · ${AA().escapeHtml(state.session.term || "")} · ${AA().escapeHtml((state.session.grades || []).join(", "))}`
      : "Inherits year/term/grade/LA from planning session";
    return `<div class="ex-wf-toolbar ex-filter-row imis-exam-creation-session-bar">
      <label class="ex-wf-toolbar-label ex-wf-label-visible">Examination session (approved+)
        <select data-aa-creation-session aria-label="Examination session"><option value="">Select session…</option>${opts}</select>
      </label>
      <span class="small-note" data-aa-creation-session-meta>${meta}</span>
    </div>`;
  }

  function contextFields(state) {
    const s = state.session || {};
    const fields = [
      ["Academic year", s.academic_year || global.IMIS_EXAM_ACADEMIC_CONTEXT?.academic_year || ""],
      ["Term", s.term || global.IMIS_EXAM_ACADEMIC_CONTEXT?.term || ""],
      ["Grade", (s.grades || [])[0] || global.IMIS_EXAM_ACADEMIC_CONTEXT?.grade || ""],
      ["Learning area", (s.learning_areas || [])[0] || global.IMIS_EXAM_ACADEMIC_CONTEXT?.learning_area || ""]
    ];
    return `<div class="ex-h-scroll-row imis-exam-creation-context reg-inline-row" style="flex-wrap:wrap;gap:10px;margin:10px 0">
      ${fields
        .map(
          ([label, val]) =>
            `<label class="reg-field"><span>${AA().escapeHtml(label)}</span><input type="text" readonly value="${AA().escapeHtml(val)}" /></label>`
        )
        .join("")}
    </div>`;
  }

  function renderExamGeneration(state) {
    const k = state.kpis || {};
    const gateReady = !!state.gate?.ready;
    const blockers = state.gate?.blockers || ["Select session to check generation gate."];
    return `${sessionBar(state)}
      ${contextFields(state)}
      ${kpiStrip([
        { label: "Factories", value: k.factories ?? 0, accent: "#0D5E6E" },
        { label: "Blueprints", value: k.blueprints ?? 0, accent: "#F5A623" },
        { label: "Generated", value: k.generated ?? 0, accent: "#16A34A" },
        { label: "Gate", value: gateReady ? "Ready" : "Blocked", accent: gateReady ? "#16A34A" : "#B91C1C" }
      ])}
      ${approvalChain()}
      <div class="ex-ws-panel-row imis-exam-creation-panels" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px">
        <div class="ex-ws-panel aa-panel"><h4>Factory profile</h4><p class="small-note">Session-scoped artifact generation. Grade/LA from session — not recreated here.</p><button type="button" class="ax-btn" data-aa-creation-open-factory>Configure factory</button></div>
        <div class="ex-ws-panel aa-panel"><h4>Blueprint validation</h4><div data-aa-creation-bp-status>${state.blueprintValid === true ? "✅ Valid" : state.blueprintValid === false ? "❌ Invalid" : "Run validation"}</div><button type="button" class="ax-btn" data-aa-creation-validate-bp>Validate blueprint</button></div>
        <div class="ex-ws-panel aa-panel"><h4>Generation gate</h4><ul class="small-note">${blockers.map((b) => `<li>${AA().escapeHtml(b)}</li>`).join("")}</ul><button type="button" class="ax-btn ax-btn--process" data-aa-creation-generate ${gateReady ? "" : "disabled"}>Generate examination</button></div>
      </div>
      <div class="aa-me-toolbar" style="margin-top:12px">
        <button type="button" class="ax-btn" data-aa-open-paper-engine>Open Paper Engine (legacy)</button>
        <button type="button" class="ax-btn" data-aa-print-paper>Print learner scripts (legacy)</button>
      </div>`;
  }

  async function loadSessions(state, instId) {
    try {
      const data = await api(`/api/exam-engine/creation/sessions${instQ(instId)}`);
      state.sessions = data.items || [];
    } catch (_) {
      state.sessions = [];
    }
  }

  async function loadSessionContext(state, instId, sessionId) {
    if (!sessionId) {
      state.session = null;
      state.gate = null;
      state.kpis = {};
      return;
    }
    try {
      const data = await api(`/api/exam-engine/creation/sessions/${sessionId}/context${instQ(instId)}`);
      state.session = data.session || data.context || null;
      state.gate = await api(`/api/exam-engine/creation/gate${instQ(instId, `session_id=${sessionId}`)}`);
      const factory = await api(`/api/exam-engine/assessment-factory${instQ(instId, `session_id=${sessionId}`)}`);
      state.kpis = factory.kpis || {};
    } catch (err) {
      state.session = null;
      state.gate = { ready: false, blockers: [err.message || "Could not load session context."] };
      state.kpis = {};
    }
  }

  async function wirePanel(root, state, instId, rerender) {
    root.querySelector("[data-aa-creation-session]")?.addEventListener("change", async (ev) => {
      state.selectedSessionId = ev.target.value || null;
      await loadSessionContext(state, instId, state.selectedSessionId);
      rerender();
    });

    root.querySelector("[data-aa-creation-validate-bp]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select examination session first.");
      try {
        const bps = await api(`/api/exam-engine/blueprints${instQ(instId)}`);
        const bpId = bps.items?.[0]?.id;
        if (!bpId) return alert("No blueprint found. Create one in Blueprint Engine.");
        const result = await api(`/api/exam-engine/blueprints/${bpId}/validate${instQ(instId)}`, {
          method: "POST",
          body: JSON.stringify({ session_id: sid })
        });
        state.blueprintValid = result.valid;
        const el = root.querySelector("[data-aa-creation-bp-status]");
        if (el) el.textContent = result.valid ? "✅ Blueprint valid for session." : `❌ ${(result.errors || []).join("; ")}`;
      } catch (e) {
        alert(e.message || "Validation failed.");
      }
    });

    root.querySelector("[data-aa-creation-generate]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select session first.");
      const btn = root.querySelector("[data-aa-creation-generate]");
      if (btn) btn.disabled = true;
      try {
        const bps = await api(`/api/exam-engine/blueprints${instQ(instId)}`);
        const bpId = bps.items?.[0]?.id;
        const result = await api(`/api/exam-engine/creation/generate${instQ(instId)}`, {
          method: "POST",
          body: JSON.stringify({
            session_id: sid,
            blueprint_id: bpId,
            grade: state.session?.grades?.[0],
            learning_area: state.session?.learning_areas?.[0]
          })
        });
        alert(`Generated: ${result.serial_number || result.id}`);
        await loadSessionContext(state, instId, sid);
        rerender();
      } catch (e) {
        alert(e.message || "Generation blocked.");
      } finally {
        if (btn) btn.disabled = !state.gate?.ready;
      }
    });

    root.querySelector("[data-aa-creation-open-factory]")?.addEventListener("click", async () => {
      const sid = state.selectedSessionId;
      if (!sid) return alert("Select session first.");
      try {
        await api(`/api/exam-engine/assessment-factory${instQ(instId)}`, {
          method: "POST",
          body: JSON.stringify({
            session_id: sid,
            title: "Session Factory",
            grade: state.session?.grades?.[0],
            learning_area: state.session?.learning_areas?.[0]
          })
        });
        alert("Assessment factory profile saved.");
        await loadSessionContext(state, instId, sid);
        rerender();
      } catch (e) {
        alert(e.message || "Save failed.");
      }
    });

    root.querySelector("[data-aa-open-paper-engine]")?.addEventListener("click", () => {
      if (global.IMIS_EXAM_ENGINE?.routeSubmodule) {
        void global.IMIS_EXAM_ENGINE.routeSubmodule("exam-generation", { session_id: state.selectedSessionId });
        return;
      }
      if (typeof global.openModule === "function") global.openModule("system-cbc-editor", { examTab: "exam-generation" });
    });

    root.querySelector("[data-aa-print-paper]")?.addEventListener("click", () => {
      if (typeof global.openModule === "function") global.openModule("system-cbc-editor", { examTab: "learner-result-scripts" });
    });
  }

  /**
   * Mount full exam-generation panel (legacy creation hub parity).
   * @param {HTMLElement} host
   * @param {{ institution_id?: number, session_id?: string|number }} options
   */
  async function mountExamGenerationPanel(host, options = {}) {
    if (!host) return;
    const instId = resolveInstId(options.institution_id);
    const state = {
      sessions: [],
      session: null,
      kpis: {},
      gate: null,
      blueprintValid: null,
      selectedSessionId: options.session_id ? String(options.session_id) : null
    };

    host.innerHTML = `<div class="aa-loading">Loading examination sessions…</div>`;
    await loadSessions(state, instId);
    if (!state.selectedSessionId && state.sessions.length) state.selectedSessionId = String(state.sessions[0].id);
    if (state.selectedSessionId) await loadSessionContext(state, instId, state.selectedSessionId);

    function paint() {
      host.innerHTML = `<div class="ex-wf-section ex-wf-manual-batch">${renderExamGeneration(state)}</div>`;
      void wirePanel(host, state, instId, paint);
    }
    paint();
  }

  global.IMIS_AA_EXAM_CREATION = { mountExamGenerationPanel, resolveInstId, instQ };
})(typeof window !== "undefined" ? window : globalThis);
