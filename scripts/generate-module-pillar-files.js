/**
 * Generates 6 physical pillar files per module (workspace, workflow, audit, analytics, notifications, archive).
 * Output: public/js/workspaces/{engine}/{examTab}/
 */
const fs = require("fs");
const path = require("path");
const { MANIFEST } = require("../config/exam-academic-module-manifest");

const REV = "rev253";
const ROOT = path.join(__dirname, "..", "public", "js", "workspaces");
const DOMAIN_MODULES = new Set(MANIFEST.modules.map((m) => m.examTab));

function slugClass(examTab, engine) {
  const s = examTab.replace(/[^a-z0-9]+/gi, "_");
  return engine === "academic" ? `ImisAcad_${s}` : `ImisExam_${s}`;
}

function writePillar(dir, name, content) {
  fs.writeFileSync(path.join(dir, `${name}.js`), content, "utf8");
}

function domainWorkspaceBody(entry, cls) {
  const isCurriculum = entry.group === "Curriculum";
  const isPlanning = entry.group === "Planning";
  const isProcessing = entry.group === "Processing";
  const isResults = entry.group === "Results";
  const isContent = entry.group === "Content" || entry.examTab === "exam-generation";
  const cascade = isCurriculum
    ? `<div class="imis-domain-cascade">
        <label>Grade <select data-cascade-grade><option>Grade 7</option><option>Grade 8</option><option>Grade 9</option></select></label>
        <label>Learning Area <select data-cascade-la><option value="">—</option></select></label>
        <label>Strand <select data-cascade-strand><option value="">—</option></select></label>
        <label>Sub-Strand <select data-cascade-sub><option value="">—</option></select></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-curric-save>Save to acad_curric_master</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-coverage-scan>Coverage scan</button>
      </div>`
    : "";
  const planningForm = isPlanning
    ? `<form class="imis-domain-form" data-planning-form>
        <label>Session <input name="session" placeholder="End Term 2 2026" /></label>
        <label>Grade <input name="grade" placeholder="Grade 8" /></label>
        <label>Start date <input type="date" name="start_date" /></label>
        <label>End date <input type="date" name="end_date" /></label>
        <label>Venue <input name="venue" placeholder="Main hall" /></label>
      </form>`
    : "";
  const processingForm = isProcessing
    ? `<form class="imis-domain-form" data-processing-form>
        <label>Batch ID <input name="batch_id" /></label>
        <label>Learner count <input type="number" name="learner_count" min="0" /></label>
        <label>Marks entered <input type="number" name="marks_entered" min="0" /></label>
        <label>Moderation status <select name="moderation"><option>Draft</option><option>Under Review</option><option>Approved</option></select></label>
      </form>`
    : "";
  const resultsForm = isResults
    ? `<form class="imis-domain-form" data-results-form>
        <label>Mean score <input type="number" step="0.01" name="mean_score" /></label>
        <label>Rank position <input type="number" name="position" min="1" /></label>
        <label>Release date <input type="date" name="release_date" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-release-results>Release to parents</button>
      </form>`
    : "";
  const contentForm = isContent
    ? `<form class="imis-domain-form" data-content-form>
        <label>Paper title <input name="paper_title" /></label>
        <label>Total marks <input type="number" name="total_marks" min="1" max="100" /></label>
        <label>Duration (mins) <input type="number" name="duration" min="30" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-generate-paper>Generate paper</button>
      </form>`
    : "";
  const isEnterprise = entry.group === "Enterprise+" || entry.group === "Extended" || entry.group === "Academic Governance";
  const isAnalytics = entry.group === "Analytics" || entry.group === "Academic Analytics" || entry.group === "AI" || entry.group === "Academic AI";
  const isTeaching = entry.group === "Teaching" || entry.group === "Academic Operations" || entry.group === "Learner Academic Management";
  const enterpriseForm = isEnterprise
    ? `<form class="imis-domain-form" data-enterprise-form>
        <label>Policy / control name <input name="control_name" /></label>
        <label>Owner role <select name="owner"><option>HOI</option><option>ICT</option><option>DoS</option><option>SSD</option></select></label>
        <label>SLA (days) <input type="number" name="sla_days" min="1" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-enterprise-save>Save control</button>
      </form>`
    : "";
  const analyticsForm = isAnalytics
    ? `<form class="imis-domain-form" data-analytics-form>
        <label>Metric <input name="metric" placeholder="mean_score" /></label>
        <label>Period <select name="period"><option>Term</option><option>Year</option><option>Week</option></select></label>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-analytics-refresh>Refresh metrics</button>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-analytics-export>Export report</button>
      </form>`
    : "";
  const teachingForm = isTeaching
    ? `<form class="imis-domain-form" data-teaching-form>
        <label>Grade <input name="grade" /></label>
        <label>Learning area <input name="learning_area" /></label>
        <label>Week <input type="number" name="week" min="1" max="52" /></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-teaching-save>Save plan</button>
      </form>`
    : "";
  const genericForm = !cascade && !planningForm && !processingForm && !resultsForm && !contentForm && !enterpriseForm && !analyticsForm && !teachingForm
    ? `<form class="imis-domain-form" data-generic-form>
        <label>Record title <input name="title" /></label>
        <label>Notes <textarea name="notes" rows="2"></textarea></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-generic-create>Create record</button>
      </form>`
    : "";
  return `(function (global) {
  const REV = "${REV}";
  const F = global.IMIS_EXAM_MODULE_FOUNDATION;
  if (!F?.ImisModuleFoundation) return;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = F;
  const Workflow = global.IMIS_EXAM_PILLAR_REGISTRY?.getWorkflow?.("${entry.examTab}");
  const Audit = global.IMIS_EXAM_PILLAR_REGISTRY?.getAudit?.("${entry.examTab}");
  const Analytics = global.IMIS_EXAM_PILLAR_REGISTRY?.getAnalytics?.("${entry.examTab}");
  const Notifications = global.IMIS_EXAM_PILLAR_REGISTRY?.getNotifications?.("${entry.examTab}");
  const Archive = global.IMIS_EXAM_PILLAR_REGISTRY?.getArchive?.("${entry.examTab}");

  class ${cls}Workspace extends ImisModuleFoundation {
    constructor() {
      super({
        moduleId: ${JSON.stringify(entry.examTab)},
        label: ${JSON.stringify(entry.label)},
        apiBase: ${JSON.stringify(`/api/${entry.engine}-engine/${entry.examTab}`)},
        icon: "fa-cube",
        workflowStates: ${JSON.stringify(entry.workflowStates)},
        initialState: ${JSON.stringify(entry.workflowStates[0])}
      });
      this.workflowEngine = Workflow ? new Workflow(this) : null;
      this.auditTrail = Audit ? new Audit(this) : null;
      this.analyticsEngine = Analytics ? new Analytics(this) : null;
      this.notificationEngine = Notifications ? new Notifications(this) : null;
      this.archiveEngine = Archive ? new Archive(this) : null;
    }
    async fetchData() {
      const data = await apiFetch(\`\${this.apiBase}/workspace\${instQuery()}\`);
      this._data = data;
      if (data.workflow_state) this.workflow.state = data.workflow_state;
      return data;
    }
    buildDedicatedHTML(data) {
      const items = data.items || [];
      const kpis = data.kpis || {};
      return \`<div class="imis-exam-dedicated imis-exam-dedicated--domain" data-module="${entry.examTab}">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5>\${esc(this.label)}</h5>
          <p class="small-note">Phase ${entry.phase} · ${entry.group} · Domain workspace · \${REV}</p>
          <span class="imis-exam-wf-badge">State: <strong>\${esc(data.workflow_state || this.workflow.state)}</strong></span>
          <span class="imis-exam-wf-badge">Storage: <strong>\${esc(data.storage || "—")}</strong></span>
        </header>
        ${cascade}${planningForm}${processingForm}${resultsForm}${contentForm}${enterpriseForm}${analyticsForm}${teachingForm}${genericForm}
        \${this.analytics.renderKpis([
          { id: "total", label: "Records", value: kpis.total_records ?? items.length },
          { id: "published", label: "Published", value: kpis.published ?? 0 },
          { id: "flows", label: "Workflows", value: data.workflows?.total_flows ?? "28+" }
        ])}
        <table class="imis-exam-table"><thead><tr><th>Title</th><th>Status</th><th>Grade</th></tr></thead>
        <tbody>\${items.map((it) => \`<tr><td>\${esc(it.title)}</td><td>\${esc(it.status)}</td><td>\${esc(it.grade||"—")}</td></tr>\`).join("") || "<tr><td colspan=3>No records</td></tr>"}</tbody></table>
        <div class="imis-exam-mod-ops">\${(data.operations||[]).map((op) =>
          \`<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-op="\${escAttr(op.id)}">\${esc(op.label)}</button>\`
        ).join("")}</div>
        \${this.notificationEngine?.renderAlerts?.(data.alerts) || ""}
      </div>\`;
    }
    bindEvents() {
      super.bindEvents();
      this.container?.querySelectorAll("[data-mod-op]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const opId = btn.getAttribute("data-mod-op");
          try {
            await apiFetch(\`\${this.apiBase}/operations/\${opId}\${instQuery()}\`, { method: "POST", body: JSON.stringify({ title: \`\${this.label} \${opId}\` }) });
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
        await apiFetch(\`\${this.apiBase}/operations/create\${instQuery()}\`, { method: "POST", body: JSON.stringify({ title: fd.get("control_name") || "Control", metadata: { owner: fd.get("owner"), sla_days: fd.get("sla_days") } }) });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-analytics-refresh]")?.addEventListener("click", async () => {
        await apiFetch(\`\${this.apiBase}/operations/refresh\${instQuery()}\`, { method: "POST", body: "{}" });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-analytics-export]")?.addEventListener("click", async () => {
        await apiFetch(\`\${this.apiBase}/operations/export\${instQuery()}\`, { method: "POST", body: "{}" });
      });
      this.container?.querySelector("[data-teaching-save]")?.addEventListener("click", async () => {
        const fd = new FormData(this.container.querySelector("[data-teaching-form]"));
        await apiFetch(\`\${this.apiBase}/operations/create\${instQuery()}\`, { method: "POST", body: JSON.stringify({ title: \`Plan week \${fd.get("week")}\`, grade: fd.get("grade"), learning_area: fd.get("learning_area") }) });
        await this.init(this.container);
      });
      this.container?.querySelector("[data-generic-create]")?.addEventListener("click", async () => {
        const fd = new FormData(this.container.querySelector("[data-generic-form]"));
        await apiFetch(\`\${this.apiBase}/operations/create\${instQuery()}\`, { method: "POST", body: JSON.stringify({ title: fd.get("title"), description: fd.get("notes") }) });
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
        el.innerHTML = '<option value="">—</option>' + list.map((v) => \`<option>\${esc(typeof v === "string" ? v : v[key] || v)}</option>\`).join("");
      };
      const grade = () => encodeURIComponent(g.value);
      g.addEventListener("change", async () => { await load(\`/api/meta/lesson-plan-cascade?grade=\${grade()}\`, la, "learning_area"); });
      la.addEventListener("change", async () => { await load(\`/api/meta/lesson-plan-cascade?grade=\${grade()}&learning_area=\${encodeURIComponent(la.value)}\`, st, "strand"); });
      st?.addEventListener("change", async () => { await load(\`/api/meta/lesson-plan-cascade?grade=\${grade()}&learning_area=\${encodeURIComponent(la.value)}&strand=\${encodeURIComponent(st.value)}\`, sub, "sub_strand"); });
      await load(\`/api/meta/lesson-plan-cascade?grade=\${grade()}\`, la, "learning_area");
    }
    async saveCurriculum() {
      const g = this.container?.querySelector("[data-cascade-grade]")?.value;
      const la = this.container?.querySelector("[data-cascade-la]")?.value;
      const st = this.container?.querySelector("[data-cascade-strand]")?.value;
      const sub = this.container?.querySelector("[data-cascade-sub]")?.value;
      if (!g || !la) return alert("Select grade and learning area");
      await apiFetch(\`/api/academic-engine/curriculum/map\${instQuery()}\`, { method: "POST", body: JSON.stringify({ grade: g, learning_area: la, strand: st, sub_strand: sub, status: "Mapped" }) });
      await this.init(this.container);
    }
    async scanCoverage() {
      const d = await apiFetch(\`/api/academic-engine/curriculum/coverage\${instQuery()}\`);
      alert(\`Institution coverage: \${d.coverage_pct}%\`);
    }
    async releaseResults() {
      await apiFetch(\`\${this.apiBase}/operations/release\${instQuery()}\`, { method: "POST", body: JSON.stringify({}) });
      await this.init(this.container);
    }
    async generatePaper() {
      const fd = new FormData(this.container?.querySelector("[data-content-form]"));
      await apiFetch(\`\${this.apiBase}/operations/create\${instQuery()}\`, { method: "POST", body: JSON.stringify({ title: fd.get("paper_title") || "Exam paper", metadata: { total_marks: fd.get("total_marks"), duration: fd.get("duration") } }) });
      await this.init(this.container);
    }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { map: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.map[${JSON.stringify(entry.examTab)}] = { Workspace: ${cls}Workspace, rev: REV };
})(typeof window !== "undefined" ? window : globalThis);
`;
}

function genericWorkspaceBody(entry, cls) {
  return `(function (global) {
  const REV = "${REV}";
  const F = global.IMIS_EXAM_MODULE_FOUNDATION;
  if (!F?.ImisModuleFoundation) return;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = F;
  class ${cls}Workspace extends ImisModuleFoundation {
    constructor() {
      super({ moduleId: ${JSON.stringify(entry.examTab)}, label: ${JSON.stringify(entry.label)}, apiBase: ${JSON.stringify(`/api/${entry.engine}-engine/${entry.examTab}`)}, workflowStates: ${JSON.stringify(entry.workflowStates)}, initialState: ${JSON.stringify(entry.workflowStates[0])} });
    }
    async fetchData() { return apiFetch(\`\${this.apiBase}/workspace\${instQuery()}\`); }
    buildDedicatedHTML(data) {
      const items = data.items || [];
      return \`<div class="imis-exam-dedicated" data-module="${entry.examTab}"><h5>\${esc(this.label)}</h5><p class="small-note">${entry.group} · Phase ${entry.phase} · \${REV}</p>
        \${this.analytics.renderKpis([{ id:"n", label:"Records", value: items.length }])}
        <table class="imis-exam-table"><tbody>\${items.map((i)=>\`<tr><td>\${esc(i.title)}</td><td>\${esc(i.status)}</td></tr>\`).join("")}</tbody></table></div>\`;
    }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { map: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.map[${JSON.stringify(entry.examTab)}] = { Workspace: ${cls}Workspace, rev: REV };
})(typeof window !== "undefined" ? window : globalThis);
`;
}

function pillarWorkflow(entry, cls) {
  return `(function (global) {
  class ${cls}Workflow {
    constructor(ctx) { this.ctx = ctx; this.states = ${JSON.stringify(entry.workflowStates)}; }
    transition(to) { return this.ctx.workflow?.transition?.(to); }
    monitor() { return setInterval(() => this.ctx.fetchData?.(), 30000); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { workflows: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.workflows[${JSON.stringify(entry.examTab)}] = ${cls}Workflow;
})(typeof window !== "undefined" ? window : globalThis);
`;
}

function pillarAudit(entry, cls) {
  return `(function (global) {
  class ${cls}Audit {
    constructor(ctx) { this.ctx = ctx; }
    async log(action, detail) {
      return fetch(\`\${this.ctx.apiBase}/audit-log\${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}\`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (localStorage.getItem("token")||"") }, body: JSON.stringify({ action, detail }) });
    }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { audits: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.audits[${JSON.stringify(entry.examTab)}] = ${cls}Audit;
})(typeof window !== "undefined" ? window : globalThis);
`;
}

function pillarAnalytics(entry, cls) {
  return `(function (global) {
  class ${cls}Analytics {
    constructor(ctx) { this.ctx = ctx; }
    async refresh() { const d = await fetch(\`\${this.ctx.apiBase}/workspace\${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}\`, { headers: { Authorization: "Bearer " + (localStorage.getItem("token")||"") } }); return d.json(); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { analytics: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.analytics[${JSON.stringify(entry.examTab)}] = ${cls}Analytics;
})(typeof window !== "undefined" ? window : globalThis);
`;
}

function pillarNotifications(entry, cls) {
  return `(function (global) {
  class ${cls}Notifications {
    constructor(ctx) { this.ctx = ctx; }
    renderAlerts(alerts) { return (alerts||[]).map((a) => \`<p class="small-note">\${a.message}</p>\`).join("") || ""; }
    async onPublish(payload) { if (global.IMIS_EXAM_EVENT_BUS?.publishExam) await global.IMIS_EXAM_EVENT_BUS.publishExam("MODULE_PUBLISHED", { module: ${JSON.stringify(entry.examTab)}, ...payload }); }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { notifications: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.notifications[${JSON.stringify(entry.examTab)}] = ${cls}Notifications;
})(typeof window !== "undefined" ? window : globalThis);
`;
}

function pillarArchive(entry, cls) {
  return `(function (global) {
  class ${cls}Archive {
    constructor(ctx) { this.ctx = ctx; }
    async list() { const r = await fetch(\`\${this.ctx.apiBase.replace(/\\/workspace$/,"")}/archive\${global.IMIS_EXAM_MODULE_FOUNDATION?.instQuery?.()||""}\`).catch(() => null); return r?.ok ? r.json() : { items: [] }; }
  }
  global.IMIS_EXAM_PILLAR_REGISTRY = global.IMIS_EXAM_PILLAR_REGISTRY || { archives: {} };
  global.IMIS_EXAM_PILLAR_REGISTRY.archives[${JSON.stringify(entry.examTab)}] = ${cls}Archive;
})(typeof window !== "undefined" ? window : globalThis);
`;
}

let count = 0;
MANIFEST.modules.forEach((entry) => {
  const dir = path.join(ROOT, entry.engine, entry.examTab);
  fs.mkdirSync(dir, { recursive: true });
  const cls = slugClass(entry.examTab, entry.engine);
  const wsBody = domainWorkspaceBody(entry, cls);
  writePillar(dir, "workspace", wsBody);
  writePillar(dir, "workflow", pillarWorkflow(entry, cls));
  writePillar(dir, "audit", pillarAudit(entry, cls));
  writePillar(dir, "analytics", pillarAnalytics(entry, cls));
  writePillar(dir, "notifications", pillarNotifications(entry, cls));
  writePillar(dir, "archive", pillarArchive(entry, cls));
  count += 6;
});

const manifestOut = {
  rev: REV,
  modules: MANIFEST.modules.map((m) => ({ examTab: m.examTab, engine: m.engine, path: `/js/workspaces/${m.engine}/${m.examTab}` }))
};
fs.writeFileSync(path.join(ROOT, "pillar-manifest.json"), JSON.stringify(manifestOut, null, 2));
console.log(`Generated ${count} pillar files for ${MANIFEST.modules.length} modules`);
