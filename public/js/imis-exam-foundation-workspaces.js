/**
 * IMIS Phase-1 Foundation Workspaces (rev248) — v2 directive priority queue.
 * exam-event-bus, exam-configuration, exam-workflow-governance,
 * exam-approval-matrix, acad-academic-calendar
 */
(function (global) {
  const F = () => global.IMIS_EXAM_MODULE_FOUNDATION;
  const BUS = () => global.IMIS_EXAM_EVENT_BUS;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = global.IMIS_EXAM_MODULE_FOUNDATION || {};

  if (!ImisModuleFoundation) return;

  class ExamEventBusWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "event-bus",
        label: "Examination Event Bus",
        apiBase: "/api/exam-engine/event-bus",
        icon: "fa-diagram-project",
        workflowStates: ["loading", "ready", "degraded", "syncing"],
        initialState: "loading"
      });
    }
    async fetchData() {
      const [health, stream] = await Promise.all([
        apiFetch(`/api/exam-engine/event-bus/health${instQuery()}`).catch(() => ({})),
        apiFetch(`/api/exam-engine/event-bus/stream${instQuery()}&limit=30`).catch(() => ({ events: [] }))
      ]);
      return { health, stream };
    }
    buildDedicatedHTML(data) {
      const events = data.stream?.events || [];
      const health = data.health || {};
      this.workflow.transition(health.status === "ok" ? "ready" : "degraded");
      const kpis = [
        { id: "exam", label: "Exam bus events", value: health.exam_count ?? events.filter((e) => e.bus === "examEventBus").length },
        { id: "acad", label: "Academic bus events", value: health.academic_count ?? events.filter((e) => e.bus === "academicEventBus").length },
        { id: "subs", label: "Subscribers", value: health.subscriber_count ?? 0 },
        { id: "state", label: "Status", value: health.status || "ready" }
      ];
      return `<div class="imis-exam-foundation imis-exam-foundation--event-bus">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid fa-diagram-project"></i> Examination Event Bus</h5>
          <p class="small-note">Central inter-module communication — all engines publish through here.</p>
          <span class="imis-exam-wf-badge">State: <strong data-wf-state>${esc(this.workflow.state)}</strong></span>
        </header>
        ${this.analytics.renderKpis(kpis)}
        <div class="imis-exam-foundation-actions">
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-bus-sync><i class="fa-solid fa-rotate"></i> Sync stream</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-bus-test-exam>Test EXAM_CONFIG_PUBLISHED</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-bus-test-acad>Test ACADEMIC_CALENDAR_PUBLISHED</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-foundation-refresh>Refresh</button>
        </div>
        <h6>Live event stream</h6>
        <ul class="imis-exam-event-stream">${events.length ? events.map((ev) =>
          `<li><time>${esc((ev.at || "").slice(0, 19))}</time> <code>${esc(ev.type)}</code> <span class="small-note">${esc(ev.bus || "")}</span></li>`
        ).join("") : `<li class="small-note">No events yet — publish from configuration or calendar.</li>`}</ul>
      </div>`;
    }
    bindEvents() {
      super.bindEvents();
      this.container?.querySelector("[data-bus-sync]")?.addEventListener("click", async () => {
        this.workflow.transition("syncing");
        await BUS()?.examEventBus?.syncFromServer?.();
        await BUS()?.academicEventBus?.syncFromServer?.();
        await this.init(this.container);
      });
      this.container?.querySelector("[data-bus-test-exam]")?.addEventListener("click", async () => {
        await BUS()?.publishExam?.("EXAM_CONFIG_PUBLISHED", { source: "event-bus-workspace" });
        await this.audit.log("TEST_EVENT", { type: "EXAM_CONFIG_PUBLISHED" });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-bus-test-acad]")?.addEventListener("click", async () => {
        await BUS()?.publishAcademic?.("ACADEMIC_CALENDAR_PUBLISHED", { source: "event-bus-workspace" });
        await this.audit.log("TEST_EVENT", { type: "ACADEMIC_CALENDAR_PUBLISHED" });
        await this.init(this.container);
      });
    }
  }

  class ExamConfigurationWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "configuration",
        label: "Examination Configuration",
        apiBase: "/api/exam-engine/configuration",
        icon: "fa-sliders",
        workflowStates: ["draft", "under_review", "approved", "published", "superseded"],
        initialState: "draft"
      });
    }
    async fetchData() {
      return apiFetch(`/api/exam-engine/configuration/active${instQuery()}`).catch(() => ({}));
    }
    buildDedicatedHTML(data) {
      const policy = data.policy || {};
      const weights = policy.term_weights || { term1: 33, term2: 33, term3: 34 };
      this.workflow.state = data.workflow_state || policy.status || "draft";
      return `<div class="imis-exam-foundation imis-exam-foundation--config">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid fa-sliders"></i> Examination Configuration</h5>
          <p class="small-note">Sessions, term weights, achievement bands, promotion &amp; security policy.</p>
          <span class="imis-exam-wf-badge">Workflow: <strong data-wf-state>${esc(this.workflow.state)}</strong></span>
        </header>
        <form class="exam-gen-pane-gold imis-exam-foundation-form" id="examConfigFoundationForm">
          <div class="imis-exam-config-tabs">
            <fieldset><legend>Sessions</legend>
              <label><span>Active session</span><input name="session_name" value="${escAttr(policy.session_name || "")}" placeholder="e.g. End Term 2 2026" /></label>
              <label><span>Session type</span><select name="session_type"><option ${policy.session_type === "Summative" ? "selected" : ""}>Summative</option><option ${policy.session_type === "Formative" ? "selected" : ""}>Formative</option><option>KCPE</option><option>KCSE</option><option>KJSE</option></select></label>
            </fieldset>
            <fieldset><legend>Term weights (must total 100%)</legend>
              <label>Term 1 %<input type="number" name="term1" min="0" max="100" value="${Number(weights.term1 || 33)}" /></label>
              <label>Term 2 %<input type="number" name="term2" min="0" max="100" value="${Number(weights.term2 || 33)}" /></label>
              <label>Term 3 %<input type="number" name="term3" min="0" max="100" value="${Number(weights.term3 || 34)}" /></label>
              <p class="small-note" data-weight-sum>Sum: —</p>
            </fieldset>
            <fieldset><legend>Security</legend>
              <label><input type="checkbox" name="double_entry" ${policy.double_entry ? "checked" : ""} /> Require double mark entry</label>
              <label><input type="checkbox" name="blind_marking" ${policy.blind_marking ? "checked" : ""} /> Blind marking enabled</label>
            </fieldset>
          </div>
          <div class="imis-exam-foundation-actions">
            <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-config-save-draft>Save draft</button>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-config-submit-review>Submit for HOI review</button>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-config-publish>Publish policy</button>
          </div>
        </form>
        ${this.notifications.renderAlerts(data.alerts || [])}
      </div>`;
    }
    bindEvents() {
      super.bindEvents();
      const form = this.container?.querySelector("#examConfigFoundationForm");
      const sumEl = this.container?.querySelector("[data-weight-sum]");
      const updateSum = () => {
        if (!form || !sumEl) return;
        const t1 = Number(form.term1?.value || 0);
        const t2 = Number(form.term2?.value || 0);
        const t3 = Number(form.term3?.value || 0);
        const sum = t1 + t2 + t3;
        sumEl.textContent = `Sum: ${sum}%${sum === 100 ? "" : " — must equal 100%"}`;
        sumEl.style.color = sum === 100 ? "" : "#b45309";
      };
      form?.addEventListener("input", updateSum);
      updateSum();

      const payloadFromForm = () => {
        const fd = new FormData(form);
        return {
          session_name: fd.get("session_name"),
          session_type: fd.get("session_type"),
          term_weights: { term1: Number(fd.get("term1")), term2: Number(fd.get("term2")), term3: Number(fd.get("term3")) },
          double_entry: Boolean(form.elements.double_entry?.checked),
          blind_marking: Boolean(form.elements.blind_marking?.checked)
        };
      };

      this.container?.querySelector("[data-config-save-draft]")?.addEventListener("click", async () => {
        const policy = payloadFromForm();
        const sum = policy.term_weights.term1 + policy.term_weights.term2 + policy.term_weights.term3;
        if (sum !== 100) return alert("Term weights must total 100%.");
        await apiFetch(`/api/exam-engine/configuration/draft${instQuery()}`, { method: "PUT", body: JSON.stringify({ policy }) });
        await this.audit.log("POLICY_DRAFT_SAVED", policy);
        await this.init(this.container);
      });
      this.container?.querySelector("[data-config-submit-review]")?.addEventListener("click", async () => {
        await apiFetch(`/api/exam-engine/configuration/submit${instQuery()}`, { method: "POST", body: JSON.stringify({}) });
        this.workflow.transition("under_review");
        await this.init(this.container);
      });
      this.container?.querySelector("[data-config-publish]")?.addEventListener("click", async () => {
        await apiFetch(`/api/exam-engine/configuration/publish${instQuery()}`, { method: "POST", body: JSON.stringify({}) });
        await BUS()?.publishExam?.("EXAM_CONFIG_PUBLISHED", { module: "configuration" });
        this.workflow.transition("published");
        await this.init(this.container);
      });
    }
  }

  class ExamWorkflowGovernanceWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "workflow",
        label: "Workflow Governance Center",
        apiBase: "/api/exam-engine/workflow",
        icon: "fa-sitemap",
        workflowStates: ["catalog", "gates", "monitoring"],
        initialState: "catalog"
      });
    }
    async fetchData() {
      return apiFetch(`/api/exam-engine/workflow/catalog${instQuery()}`).catch(() => ({ states: [], gates: [] }));
    }
    buildDedicatedHTML(data) {
      const states = data.states || [];
      const gates = data.gates || [];
      return `<div class="imis-exam-foundation imis-exam-foundation--workflow">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid fa-sitemap"></i> Workflow Governance Center</h5>
          <p class="small-note">Status catalog, transition gates, ownership — governs all exam module state machines.</p>
        </header>
        ${this.analytics.renderKpis([
          { id: "states", label: "Lifecycle states", value: states.length },
          { id: "gates", label: "Transition gates", value: gates.length },
          { id: "modules", label: "Modules governed", value: data.module_count || 118 }
        ])}
        <div class="imis-exam-foundation-split">
          <section><h6>Status catalog</h6>
            <table class="imis-exam-table"><thead><tr><th>State</th><th>Module</th></tr></thead>
            <tbody>${states.slice(0, 12).map((s) => `<tr><td>${esc(s.state)}</td><td>${esc(s.module || "global")}</td></tr>`).join("") || `<tr><td colspan="2" class="small-note">Default lifecycle states apply.</td></tr>`}</tbody></table>
          </section>
          <section><h6>Transition gates</h6>
            <table class="imis-exam-table"><thead><tr><th>From → To</th><th>Role</th></tr></thead>
            <tbody>${gates.slice(0, 12).map((g) => `<tr><td>${esc(g.from)} → ${esc(g.to)}</td><td>${esc(g.role || "HOI")}</td></tr>`).join("") || `<tr><td colspan="2" class="small-note">Configure gates per module.</td></tr>`}</tbody></table>
          </section>
        </div>
        <div class="imis-exam-foundation-actions">
          <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-wf-simulate>Simulate transition</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-foundation-refresh>Refresh</button>
        </div>
      </div>`;
    }
    bindEvents() {
      super.bindEvents();
      this.container?.querySelector("[data-wf-simulate]")?.addEventListener("click", async () => {
        await apiFetch(`/api/exam-engine/workflow/simulate${instQuery()}`, {
          method: "POST",
          body: JSON.stringify({ from: "Draft", to: "Approved", module: "exam-generation" })
        });
        await this.audit.log("WORKFLOW_SIMULATED", { from: "Draft", to: "Approved" });
        alert("Transition simulated — see audit log.");
      });
    }
  }

  class ExamApprovalMatrixWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "approval-matrix",
        label: "Approval Matrix Center",
        apiBase: "/api/exam-engine/approval",
        icon: "fa-table-cells",
        workflowStates: ["editing", "active"],
        initialState: "editing"
      });
    }
    async fetchData() {
      return apiFetch(`/api/exam-engine/approval/matrix${instQuery()}`).catch(() => ({ matrix: [] }));
    }
    buildDedicatedHTML(data) {
      const matrix = data.matrix || [];
      return `<div class="imis-exam-foundation imis-exam-foundation--approval">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid fa-table-cells"></i> Approval Matrix Center</h5>
          <p class="small-note">Assessment type × approval stage role assignments, timeouts, escalations.</p>
        </header>
        <form class="exam-gen-pane-gold" id="approvalMatrixFoundationForm">
          <table class="imis-exam-table imis-exam-approval-matrix">
            <thead><tr><th>Assessment type</th><th>Stage 1</th><th>Stage 2</th><th>Stage 3</th><th>Timeout (hrs)</th></tr></thead>
            <tbody>${(matrix.length ? matrix : [
              { type: "CAT", s1: "Teacher", s2: "HoD", s3: "HOI", timeout: 48 },
              { type: "End-Term", s1: "HoD", s2: "HOI", s3: "HOI", timeout: 72 },
              { type: "Project", s1: "Teacher", s2: "HoD", s3: "—", timeout: 96 }
            ]).map((row, i) => `<tr>
              <td><input name="type_${i}" value="${escAttr(row.type)}" /></td>
              <td><input name="s1_${i}" value="${escAttr(row.s1 || row.stage1 || "Teacher")}" /></td>
              <td><input name="s2_${i}" value="${escAttr(row.s2 || row.stage2 || "HoD")}" /></td>
              <td><input name="s3_${i}" value="${escAttr(row.s3 || row.stage3 || "HOI")}" /></td>
              <td><input type="number" name="timeout_${i}" value="${Number(row.timeout || 48)}" min="1" /></td>
            </tr>`).join("")}</tbody>
          </table>
          <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-approval-save>Save matrix</button>
        </form>
      </div>`;
    }
    bindEvents() {
      super.bindEvents();
      this.container?.querySelector("[data-approval-save]")?.addEventListener("click", async () => {
        const form = this.container?.querySelector("#approvalMatrixFoundationForm");
        const rows = [];
        for (let i = 0; i < 3; i += 1) {
          rows.push({
            type: form?.elements[`type_${i}`]?.value,
            s1: form?.elements[`s1_${i}`]?.value,
            s2: form?.elements[`s2_${i}`]?.value,
            s3: form?.elements[`s3_${i}`]?.value,
            timeout: Number(form?.elements[`timeout_${i}`]?.value || 48)
          });
        }
        await apiFetch(`/api/exam-engine/approval/matrix${instQuery()}`, { method: "PUT", body: JSON.stringify({ matrix: rows }) });
        await this.audit.log("APPROVAL_MATRIX_SAVED", { rows: rows.length });
        this.workflow.transition("active");
        await this.init(this.container);
      });
    }
  }

  class AcadAcademicCalendarWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "academic-calendar-mgmt",
        label: "Academic Calendar",
        apiBase: "/api/academic-engine/academic-calendar-mgmt",
        icon: "fa-calendar-days",
        workflowStates: ["draft", "published"],
        initialState: "draft"
      });
    }
    async fetchData() {
      return apiFetch(`/api/academic-engine/academic-calendar-mgmt/calendar${instQuery()}`).catch(() => ({}));
    }
    buildDedicatedHTML(data) {
      const cal = data.calendar || {};
      const terms = cal.terms || [
        { name: "Term 1", open: "", close: "" },
        { name: "Term 2", open: "", close: "" },
        { name: "Term 3", open: "", close: "" }
      ];
      return `<div class="imis-exam-foundation imis-exam-foundation--calendar">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid fa-calendar-days"></i> Academic Calendar</h5>
          <p class="small-note">Terms, holidays, events — syncs to Examination timetabling via event bus.</p>
          <span class="imis-exam-wf-badge">Status: <strong data-wf-state>${esc(cal.status || this.workflow.state)}</strong></span>
        </header>
        <form class="exam-gen-pane-gold" id="acadCalendarFoundationForm">
          <label><span>Academic year</span><input name="academic_year" value="${escAttr(cal.academic_year || global.IMIS_EXAM_ACADEMIC_CONTEXT?.academic_year || "")}" /></label>
          ${terms.map((t, i) => `<fieldset><legend>${esc(t.name)}</legend>
            <label>Opens<input type="date" name="term_open_${i}" value="${escAttr(t.open || "")}" /></label>
            <label>Closes<input type="date" name="term_close_${i}" value="${escAttr(t.close || "")}" /></label>
          </fieldset>`).join("")}
          <label><span>Holiday notes</span><textarea name="holidays" rows="3" placeholder="Public holidays, institutional breaks">${esc(cal.holidays_note || "")}</textarea></label>
          <div class="imis-exam-foundation-actions">
            <button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-cal-save>Save calendar</button>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-cal-publish>Publish to engines</button>
          </div>
        </form>
      </div>`;
    }
    bindEvents() {
      super.bindEvents();
      const readForm = () => {
        const form = this.container?.querySelector("#acadCalendarFoundationForm");
        const terms = [0, 1, 2].map((i) => ({
          name: `Term ${i + 1}`,
          open: form?.elements[`term_open_${i}`]?.value,
          close: form?.elements[`term_close_${i}`]?.value
        }));
        return {
          academic_year: form?.elements.academic_year?.value,
          terms,
          holidays_note: form?.elements.holidays?.value
        };
      };
      this.container?.querySelector("[data-cal-save]")?.addEventListener("click", async () => {
        await apiFetch(`/api/academic-engine/academic-calendar-mgmt/calendar${instQuery()}`, {
          method: "PUT",
          body: JSON.stringify({ calendar: readForm(), status: "draft" })
        });
        await this.audit.log("CALENDAR_SAVED", {});
        await this.init(this.container);
      });
      this.container?.querySelector("[data-cal-publish]")?.addEventListener("click", async () => {
        await apiFetch(`/api/academic-engine/academic-calendar-mgmt/publish${instQuery()}`, {
          method: "POST",
          body: JSON.stringify({ calendar: readForm() })
        });
        await BUS()?.publishAcademic?.("ACADEMIC_CALENDAR_PUBLISHED", { module: "academic-calendar-mgmt" });
        this.workflow.transition("published");
        await this.init(this.container);
      });
    }
  }

  global.IMIS_EXAM_FOUNDATION_WORKSPACES = {
    REV: "rev248",
    ExamEventBusWorkspace,
    ExamConfigurationWorkspace,
    ExamWorkflowGovernanceWorkspace,
    ExamApprovalMatrixWorkspace,
    AcadAcademicCalendarWorkspace
  };
})(typeof window !== "undefined" ? window : globalThis);
