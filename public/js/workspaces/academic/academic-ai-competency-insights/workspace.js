(function (global) {
  const REV = "rev253";
  const F = global.IMIS_EXAM_MODULE_FOUNDATION;
  if (!F?.ImisModuleFoundation) return;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = F;
  const Workflow = global.IMIS_EXAM_PILLAR_REGISTRY?.getWorkflow?.("academic-ai-competency-insights");
  const Audit = global.IMIS_EXAM_PILLAR_REGISTRY?.getAudit?.("academic-ai-competency-insights");
  const Analytics = global.IMIS_EXAM_PILLAR_REGISTRY?.getAnalytics?.("academic-ai-competency-insights");
  const Notifications = global.IMIS_EXAM_PILLAR_REGISTRY?.getNotifications?.("academic-ai-competency-insights");
  const Archive = global.IMIS_EXAM_PILLAR_REGISTRY?.getArchive?.("academic-ai-competency-insights");

  class ImisAcad_academic_ai_competency_insightsWorkspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: "academic-ai-competency-insights",
        label: "AI Competency Insights",
        apiBase: "/api/academic-engine/academic-ai-competency-insights",
        icon: "fa-cube",
        workflowStates: ["Idle","Processing","Review","Published","Archived"],
        initialState: "Idle"
      });
      this.workflowEngine = Workflow ? new Workflow(this) : null;
      this.auditTrail = Audit ? new Audit(this) : null;
      this.analyticsEngine = Analytics ? new Analytics(this) : null;
      this.notificationEngine = Notifications ? new Notifications(this) : null;
      this.archiveEngine = Archive ? new Archive(this) : null;
    }
    async fetchData() {
      const data = await apiFetch(`${this.apiBase}/workspace${instQuery()}`);
      this._data = data;
      if (data.workflow_state) this.workflow.state = data.workflow_state;
      return data;
    }
    buildDedicatedHTML(data) {
      const items = data.items || [];
      const kpis = data.kpis || {};
      return `<div class="imis-exam-dedicated imis-exam-dedicated--domain" data-module="academic-ai-competency-insights">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5>${esc(this.label)}</h5>
          <p class="small-note">Phase 8 · Academic AI · Domain workspace · ${REV}</p>
          <span class="imis-exam-wf-badge">State: <strong>${esc(data.workflow_state || this.workflow.state)}</strong></span>
          <span class="imis-exam-wf-badge">Storage: <strong>${esc(data.storage || "—")}</strong></span>
        </header>
        <form class="imis-domain-form" data-analytics-form>
        <label>Metric <input name="metric" placeholder="mean_score" /></label>
        <label>Period <select name="period"><option>Term</option><option>Year</option><option>Week</option></select></label>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-analytics-refresh>Refresh metrics</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-analytics-export>Export report</button>
      </form>
        ${this.analytics.renderKpis([
          { id: "total", label: "Records", value: kpis.total_records ?? items.length },
          { id: "published", label: "Published", value: kpis.published ?? 0 },
          { id: "flows", label: "Workflows", value: data.workflows?.total_flows ?? "28+" }
        ])}
        <table class="imis-exam-table"><thead><tr><th>Title</th><th>Status</th><th>Grade</th></tr></thead>
        <tbody>${items.map((it) => `<tr><td>${esc(it.title)}</td><td>${esc(it.status)}</td><td>${esc(it.grade||"—")}</td></tr>`).join("") || "<tr><td colspan=3>No records</td></tr>"}</tbody></table>
        <div class="imis-exam-mod-ops">${(data.operations||[]).map((op) =>
          `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-op="${escAttr(op.id)}">${esc(op.label)}</button>`
        ).join("")}</div>
        ${this.notificationEngine?.renderAlerts?.(data.alerts) || ""}
      </div>`;
    }
    bindEvents() {
      super.bindEvents();
      this.container?.querySelectorAll("[data-mod-op]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const opId = btn.getAttribute("data-mod-op");
          try {
            await apiFetch(`${this.apiBase}/operations/${opId}${instQuery()}`, { method: "POST", body: JSON.stringify({ title: `${this.label} ${opId}` }) });
            await this.auditTrail?.log?.("OPERATION", { opId });
            await this.init(this.container);
          } catch (e) { alert(e.message); }
        });
      });
      this.wireCascade?.();
      this.container?.querySelector("[data-curric-save]")?.addEventListener("click", () => this.saveCurriculum?.());
      this.container?.querySelector("[data-coverage-scan]")?.addEventListener("click", () => this.scanCoverage?.());
      this.container?.querySelector("[data-release-results]")?.addEventListener("click", () => this.releaseResults?.());
      this.container?.querySelector("[data-generate-paper]")?.addEventListener("click", () => this.generatePaper?.());
      this.container?.querySelector("[data-enterprise-save]")?.addEventListener("click", async () => {
        const fd = new FormData(this.container.querySelector("[data-enterprise-form]"));
        await apiFetch(`${this.apiBase}/operations/create${instQuery()}`, { method: "POST", body: JSON.stringify({ title: fd.get("control_name") || "Control", metadata: { owner: fd.get("owner"), sla_days: fd.get("sla_days") } }) });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-analytics-refresh]")?.addEventListener("click", async () => {
        await apiFetch(`${this.apiBase}/operations/refresh${instQuery()}`, { method: "POST", body: "{}" });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-analytics-export]")?.addEventListener("click", async () => {
        await apiFetch(`${this.apiBase}/operations/export${instQuery()}`, { method: "POST", body: "{}" });
      });
      this.container?.querySelector("[data-teaching-save]")?.addEventListener("click", async () => {
        const fd = new FormData(this.container.querySelector("[data-teaching-form]"));
        await apiFetch(`${this.apiBase}/operations/create${instQuery()}`, { method: "POST", body: JSON.stringify({ title: `Plan week ${fd.get("week")}`, grade: fd.get("grade"), learning_area: fd.get("learning_area") }) });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-generic-create]")?.addEventListener("click", async () => {
        const fd = new FormData(this.container.querySelector("[data-generic-form]"));
        await apiFetch(`${this.apiBase}/operations/create${instQuery()}`, { method: "POST", body: JSON.stringify({ title: fd.get("title"), description: fd.get("notes") }) });
        await this.init(this.container);
      });
    }
    async wireCascade() {
      const g = this.container?.querySelector("[data-cascade-grade]");
      const la = this.container?.querySelector("[data-cascade-la]");
      const st = this.container?.querySelector("[data-cascade-strand]");
      const sub = this.container?.querySelector("[data-cascade-sub]");
      if (!g || !la) return;
      const load = async (url, el, key) => {
        const d = await apiFetch(url);
        const list = d.learning_areas || d.strands || d.sub_strands || [];
        el.innerHTML = '<option value="">—</option>' + list.map((v) => `<option>${esc(typeof v === "string" ? v : v[key] || v)}</option>`).join("");
      };
      const grade = () => encodeURIComponent(g.value);
      g.addEventListener("change", async () => { await load(`/api/meta/lesson-plan-cascade?grade=${grade()}`, la, "learning_area"); });
      la.addEventListener("change", async () => { await load(`/api/meta/lesson-plan-cascade?grade=${grade()}&learning_area=${encodeURIComponent(la.value)}`, st, "strand"); });
      st?.addEventListener("change", async () => { await load(`/api/meta/lesson-plan-cascade?grade=${grade()}&learning_area=${encodeURIComponent(la.value)}&strand=${encodeURIComponent(st.value)}`, sub, "sub_strand"); });
      await load(`/api/meta/lesson-plan-cascade?grade=${grade()}`, la, "learning_area");
    }
    async saveCurriculum() {
      const g = this.container?.querySelector("[data-cascade-grade]")?.value;
      const la = this.container?.querySelector("[data-cascade-la]")?.value;
      const st = this.container?.querySelector("[data-cascade-strand]")?.value;
      const sub = this.container?.querySelector("[data-cascade-sub]")?.value;
      if (!g || !la) return alert("Select grade and learning area");
      await apiFetch(`/api/academic-engine/curriculum/map${instQuery()}`, { method: "POST", body: JSON.stringify({ grade: g, learning_area: la, strand: st, sub_strand: sub, status: "Mapped" }) });
      await this.init(this.container);
    }
    async scanCoverage() {
      const d = await apiFetch(`/api/academic-engine/curriculum/coverage${instQuery()}`);
      alert(`Institution coverage: ${d.coverage_pct}%`);
    }
    async releaseResults() {
      await apiFetch(`${this.apiBase}/operations/release${instQuery()}`, { method: "POST", body: JSON.stringify({}) });
      await this.init(this.container);
    }
    async generatePaper() {
      const fd = new FormData(this.container?.querySelector("[data-content-form]"));
      await apiFetch(`${this.apiBase}/operations/create${instQuery()}`, { method: "POST", body: JSON.stringify({ title: fd.get("paper_title") || "Exam paper", metadata: { total_marks: fd.get("total_marks"), duration: fd.get("duration") } }) });
      await this.init(this.container);
    }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { map: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.map["academic-ai-competency-insights"] = { Workspace: ImisAcad_academic_ai_competency_insightsWorkspace, rev: REV };
})(typeof window !== "undefined" ? window : globalThis);
