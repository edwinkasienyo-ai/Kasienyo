/**
 * Generates dedicated per-module workspace classes (v2 directive).
 * Output: public/js/imis-exam-academic-workspaces.generated.js
 */
const fs = require("fs");
const path = require("path");
const { MANIFEST, GROUP_WORKFLOW } = require("../config/exam-academic-module-manifest");

const REV = "rev251";
const OUT = path.join(__dirname, "..", "public", "js", "imis-exam-academic-workspaces.generated.js");

const GROUP_ARCHETYPE = {
  Core: "command-centre",
  Planning: "planning",
  Content: "content",
  "Assessment Types": "assessment-type",
  Processing: "processing",
  Results: "results",
  Analytics: "analytics",
  Operations: "operations",
  AI: "ai",
  Compliance: "compliance",
  Extended: "extended",
  "Enterprise+": "enterprise",
  Curriculum: "curriculum-editor",
  Teaching: "notes-editor",
  "Academic Operations": "operations-command",
  "Learner Academic Management": "learner-profile",
  "Academic Analytics": "institutional-analytics",
  "Academic AI": "ai-assistant",
  "Academic Governance": "governance-gates"
};

const GROUP_ICON = {
  Core: "fa-cube",
  Planning: "fa-calendar-check",
  Content: "fa-file-lines",
  "Assessment Types": "fa-list-check",
  Processing: "fa-gears",
  Results: "fa-chart-line",
  Analytics: "fa-chart-pie",
  Operations: "fa-server",
  AI: "fa-robot",
  Compliance: "fa-shield-halved",
  Extended: "fa-users-gear",
  "Enterprise+": "fa-building-columns",
  Curriculum: "fa-book-open",
  Teaching: "fa-chalkboard-user",
  "Academic Operations": "fa-school",
  "Learner Academic Management": "fa-user-graduate",
  "Academic Analytics": "fa-chart-column",
  "Academic AI": "fa-wand-magic-sparkles",
  "Academic Governance": "fa-scale-balanced"
};

const PHASE_DEPS = {
  "exam-planning": ["exam-registration"],
  "exam-timetabling": ["exam-planning"],
  "room-seating": ["exam-timetabling"],
  invigilation: ["room-seating"],
  "exam-administration": ["invigilation"],
  strands: ["learning-areas"],
  "sub-strands": ["strands"],
  competencies: ["sub-strands"],
  values: ["competencies"],
  pcis: ["values"],
  "curriculum-coverage": ["pcis"],
  "exam-script-security": ["exam-scripts"],
  "exam-marking": ["exam-entry"],
  "exam-moderation": ["exam-marking"],
  "exam-verification": ["exam-moderation"],
  "exam-results-processing": ["exam-verification"],
  "exam-ranking": ["gradebook"],
  "exam-position": ["exam-ranking"],
  transcripts: ["report-cards"],
  "exam-promotion": ["exam-results-processing"],
  "exam-graduation": ["exam-promotion"],
  "lesson-plans": ["schemes-of-work"],
  "academic-teacher-notes": ["lesson-plans"],
  "academic-learner-notes": ["lesson-plans"]
};

function className(entry) {
  const slug = entry.examTab.replace(/[^a-z0-9]+/gi, "_");
  const prefix = entry.engine === "academic" ? "ImisAcad" : "ImisExam";
  return `${prefix}_${slug}_Workspace`;
}

function sectionsFor(entry) {
  const archetype = GROUP_ARCHETYPE[entry.group] || "command-centre";
  const defaults = {
    "command-centre": ["Pipeline Monitor", "KPI Overview", "Workflow Alerts", "Activity Feed"],
    planning: ["Registration", "Schedule", "Rooms", "Invigilation", "Dependencies"],
    "curriculum-editor": ["Learning Areas", "Strands", "Sub-Strands", "Competencies", "Coverage"],
    content: ["Artifacts", "Review Queue", "Published", "Archive"],
    processing: ["Batch Queue", "Mark Entry", "Moderation", "Verification"],
    results: ["Gradebook", "Ranking", "Report Cards", "Release"],
    analytics: ["Metrics", "Trends", "Comparisons", "Export"],
    ai: ["Analysis", "Recommendations", "Review", "Apply"],
    compliance: ["Checklist", "Evidence", "Violations", "Remediation"],
    "notes-editor": ["Plans", "Resources", "Delivery", "Archive"],
    "learner-profile": ["Profiles", "Progress", "Interventions", "History"]
  };
  return defaults[archetype] || [`${entry.label} Overview`, "Workflow", "Records", "Analytics", "Audit"];
}

function buildClass(entry) {
  const cn = className(entry);
  const archetype = GROUP_ARCHETYPE[entry.group] || "command-centre";
  const icon = GROUP_ICON[entry.group] || "fa-cube";
  const sections = sectionsFor(entry);
  const states = entry.workflowStates || GROUP_WORKFLOW[entry.group] || ["Draft", "Active", "Archived"];
  const ops = (entry.operations || []).map((o) => o.id).join(",");
  const upstream = PHASE_DEPS[entry.examTab] ? JSON.stringify(PHASE_DEPS[entry.examTab]) : "[]";
  const apiBase = `/api/${entry.engine}-engine/${entry.examTab}`;

  return `
  class ${cn} extends ImisModuleFoundation {
    static examTab = ${JSON.stringify(entry.examTab)};
    static archetype = ${JSON.stringify(archetype)};
    constructor() {
      super({
        moduleId: ${JSON.stringify(entry.examTab)},
        label: ${JSON.stringify(entry.label)},
        apiBase: ${JSON.stringify(apiBase)},
        icon: ${JSON.stringify(icon)},
        workflowStates: ${JSON.stringify(states)},
        initialState: ${JSON.stringify(states[0])}
      });
      this.archetype = ${JSON.stringify(archetype)};
      this.sections = ${JSON.stringify(sections)};
      this.phase = ${entry.phase};
      this.engine = ${JSON.stringify(entry.engine)};
      this.group = ${JSON.stringify(entry.group)};
      this.operationIds = ${JSON.stringify((entry.operations || []).map((o) => o.id))};
      this.upstreamDeps = ${upstream};
    }
    async fetchData() {
      const data = await apiFetch(\`\${this.apiBase}/workspace\${instQuery()}\`).catch(() => ({}));
      this._data = data;
      if (data.workflow_state) this.workflow.state = data.workflow_state;
      return data;
    }
    renderSectionTabs(activeIdx) {
      return \`<nav class="imis-exam-mod-tabs" aria-label="Module sections">\${this.sections.map((s, i) =>
        \`<button type="button" class="ax-btn ax-btn--view ax-btn--xs \${i === activeIdx ? "is-active" : ""}" data-mod-section-tab="\${escAttr(String(i))}">\${esc(s)}</button>\`
      ).join("")}</nav>\`;
    }
    renderSectionPanel(idx, data) {
      const section = this.sections[idx] || this.sections[0];
      const items = (data.items || []).slice(0, 40);
      const kpis = data.kpis || {};
      const depHtml = this.upstreamDeps.length
        ? \`<p class="small-note"><strong>Upstream:</strong> \${this.upstreamDeps.map((d) => esc(d)).join(" → ")} must be Published before advance.</p>\`
        : "";
      if (this.archetype === "curriculum-editor" && idx === 0) {
        return \`<div class="imis-exam-mod-panel" data-mod-section-panel="\${idx}">
          <div class="imis-exam-mod-toolbar">
            <label>Grade <select data-mod-grade><option>Grade 7</option><option>Grade 8</option><option>Grade 9</option></select></label>
            <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-coverage-scan>Coverage scan</button>
          </div>
          \${depHtml}
          \${this.analytics.renderKpis([
            { id: "mapped", label: "Mapped nodes", value: kpis.total_records ?? items.length },
            { id: "coverage", label: "Coverage %", value: kpis.coverage_pct ?? "—" },
            { id: "gaps", label: "Gaps", value: kpis.gap_count ?? 0 }
          ])}
          <h6>Learning area tree</h6>
          <ul class="imis-exam-tree">\${items.length ? items.map((it) => \`<li>\${esc(it.title || it.id)} <span class="imis-exam-status-pill">\${esc(it.status)}</span></li>\`).join("") : "<li class=\\"small-note\\">Add learning areas — Create record.</li>"}</ul>
        </div>\`;
      }
      if (this.archetype === "planning") {
        return \`<div class="imis-exam-mod-panel" data-mod-section-panel="\${idx}">
          \${depHtml}
          \${this.analytics.renderKpis([
            { id: "scheduled", label: "Scheduled", value: kpis.scheduled ?? items.filter((i) => i.status === "Scheduled").length },
            { id: "confirmed", label: "Confirmed", value: kpis.confirmed ?? items.filter((i) => i.status === "Confirmed").length },
            { id: "published", label: "Published", value: kpis.published ?? items.filter((i) => i.status === "Published").length }
          ])}
          <table class="imis-exam-table"><thead><tr><th>Title</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>\${items.length ? items.map((it) => \`<tr><td>\${esc(it.title || it.id)}</td><td><span class="imis-exam-status-pill">\${esc(it.status)}</span></td><td>\${esc((it.updated_at || "").slice(0,10))}</td><td><button type="button" class="ax-btn ax-btn--view ax-btn--xs" data-mod-advance="\${escAttr(it.id)}">Advance</button></td></tr>\`).join("") : "<tr><td colspan=4>No plans — use Create record.</td></tr>"}</tbody></table>
        </div>\`;
      }
      if (this.archetype === "processing" || this.archetype === "results") {
        return \`<div class="imis-exam-mod-panel" data-mod-section-panel="\${idx}">
          \${this.analytics.renderKpis([
            { id: "pending", label: "Pending", value: kpis.pending ?? items.filter((i) => /pending|draft/i.test(i.status)).length },
            { id: "validated", label: "Validated", value: kpis.validated ?? items.filter((i) => /valid|approved/i.test(i.status)).length },
            { id: "completed", label: "Completed", value: kpis.completed ?? items.filter((i) => /complete|published/i.test(i.status)).length }
          ])}
          <table class="imis-exam-table"><thead><tr><th>Batch / Record</th><th>Status</th><th>Grade</th></tr></thead>
          <tbody>\${items.length ? items.map((it) => \`<tr><td>\${esc(it.title || it.id)}</td><td><span class="imis-exam-status-pill">\${esc(it.status)}</span></td><td>\${esc(it.grade || "—")}</td></tr>\`).join("") : "<tr><td colspan=3>No batches yet.</td></tr>"}</tbody></table>
        </div>\`;
      }
      return \`<div class="imis-exam-mod-panel" data-mod-section-panel="\${idx}">
        <h6>\${esc(section)}</h6>
        \${depHtml}
        \${this.analytics.renderKpis([
          { id: "total", label: "Records", value: kpis.total_records ?? items.length },
          { id: "active", label: "Active", value: kpis.active_records ?? items.filter((i) => i.status !== "Archived").length },
          { id: "state", label: "Workflow", value: data.workflow_state || this.workflow.state }
        ])}
        <table class="imis-exam-table"><thead><tr><th>Title</th><th>Status</th><th>Updated</th></tr></thead>
        <tbody>\${items.length ? items.map((it) => \`<tr><td>\${esc(it.title || it.id)}</td><td><span class="imis-exam-status-pill">\${esc(it.status)}</span></td><td>\${esc((it.updated_at || "").slice(0,16))}</td></tr>\`).join("") : "<tr><td colspan=3>No records — use operations below.</td></tr>"}</tbody></table>
      </div>\`;
    }
    buildDedicatedHTML(data) {
      const wf = data.workflow_state || this.workflow.state;
      const ops = (data.operations || this.manifestOps || []).slice(0, 8);
      return \`<div class="imis-exam-dedicated imis-exam-dedicated--\${escAttr(this.moduleId)}" data-dedicated-module="\${escAttr(this.moduleId)}" data-archetype="\${escAttr(this.archetype)}">
        <header class="imis-exam-mod-header imis-exam-mod-header--dedicated">
          <h5><i class="fa-solid \${escAttr(this.icon || "fa-cube")}"></i> \${esc(this.label)}</h5>
          <p class="small-note">Phase \${this.phase} · \${esc(this.group)} · \${esc(this.engine)} engine · Dedicated workspace (\${esc(${JSON.stringify(REV)})})</p>
          <span class="imis-exam-wf-badge">Workflow: <strong data-wf-state>\${esc(wf)}</strong></span>
        </header>
        <nav class="imis-exam-wf-pipeline" aria-label="Workflow">\${(data.workflowStates || this.workflow.states).map((s, i) => {
          const idx = Math.max(0, (data.workflowStates || this.workflow.states).indexOf(wf));
          const cls = i < idx ? "done" : i === idx ? "active" : "";
          return \`<span class="imis-exam-wf-pipeline__step imis-exam-wf-pipeline__step--\${cls}">\${esc(s)}</span>\`;
        }).join('<span class="imis-exam-wf-pipeline__sep">→</span>')}</nav>
        \${this.renderSectionTabs(0)}
        \${this.renderSectionPanel(0, data)}
        <div class="imis-exam-mod-ops">
          \${ops.map((op) => \`<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-op="\${escAttr(op.id || op.action)}">\${esc(op.label || op.id)}</button>\`).join("")}
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-foundation-refresh><i class="fa-solid fa-rotate"></i> Refresh</button>
        </div>
        <details class="imis-exam-mod-audit"><summary>Audit feed</summary>
          <ul class="imis-exam-audit-feed">\${(data.audit_feed || []).slice(0,8).map((e) => \`<li><time>\${esc((e.at || "").slice(0,19))}</time> \${esc(e.mutation || e.action)}</li>\`).join("") || "<li class=\\"small-note\\">No audit events.</li>"}</ul>
        </details>
      </div>\`;
    }
    bindEvents() {
      super.bindEvents();
      let activeSection = 0;
      this.container?.querySelectorAll("[data-mod-section-tab]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          activeSection = Number(btn.getAttribute("data-mod-section-tab") || 0);
          this.container.querySelectorAll("[data-mod-section-tab]").forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
          const host = this.container.querySelector("[data-mod-section-panel]")?.parentElement;
          const panel = this.container.querySelector("[data-mod-section-panel]");
          if (panel && this._data) {
            const next = this.renderSectionPanel(activeSection, this._data);
            panel.outerHTML = next;
          }
        });
      });
      this.container?.querySelectorAll("[data-mod-op]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const opId = btn.getAttribute("data-mod-op");
          try {
            await apiFetch(\`\${this.apiBase}/operations/\${opId}\${instQuery()}\`, { method: "POST", body: JSON.stringify({ title: \`\${this.label} \${opId} \${new Date().toISOString().slice(0,10)}\` }) });
            await this.init(this.container);
          } catch (e) { alert(e.message || "Operation failed"); }
        });
      });
      this.container?.querySelectorAll("[data-mod-advance]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-mod-advance");
          const states = this.workflow.states;
          const item = (this._data?.items || []).find((i) => i.id === id);
          const cur = item?.status || states[0];
          const nextIdx = Math.min(states.indexOf(cur) + 1, states.length - 1);
          try {
            await apiFetch(\`\${this.apiBase}/records/\${id}/transition\${instQuery()}\`, { method: "POST", body: JSON.stringify({ to: states[nextIdx] }) });
            await this.init(this.container);
          } catch (e) { alert(e.message || "Transition failed"); }
        });
      });
    }
  }`;
}

const classes = MANIFEST.modules.map(buildClass);
const registryEntries = MANIFEST.modules.map((m) => {
  const cn = className(m);
  return `    ${JSON.stringify(m.examTab)}: ${cn}`;
});

const header = `/**
 * AUTO-GENERATED — IMIS dedicated module workspaces (${REV})
 * Source: scripts/generate-exam-academic-workspaces.js
 * DO NOT EDIT — re-run generator after manifest changes.
 */
(function (global) {
  const REV = "${REV}";
  const F = global.IMIS_EXAM_MODULE_FOUNDATION;
  if (!F?.ImisModuleFoundation) return;
  const { ImisModuleFoundation, apiFetch, instQuery, esc, escAttr } = F;
`;

const footer = `
  const REGISTRY = {
${registryEntries.join(",\n")}
  };

  global.IMIS_EXAM_DEDICATED_WORKSPACES = {
    REV,
    REGISTRY,
    resolve: (examTab) => REGISTRY[String(examTab || "").trim()] || null,
    list: () => Object.keys(REGISTRY)
  };
})(typeof window !== "undefined" ? window : globalThis);
`;

const body = classes.join("\n");
fs.writeFileSync(OUT, header + body + footer, "utf8");
console.log(`Generated ${MANIFEST.modules.length} workspaces → ${OUT}`);
