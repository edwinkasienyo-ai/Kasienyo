/**
 * IMIS Examination Engine — Role-specific module UI renderer (rev249).
 * Each archetype renders its own dedicated interface via enterprise layer.
 */
(function (global) {
  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function renderFlowPanels(spec) {
    const flows = spec.flows || {};
    const labels = {
      ui: "UI Flow",
      functional: "Functional Flow",
      workflow: "Workflow",
      business: "Business Process",
      operation: "Operations",
      dependency: "Dependencies",
      data: "Data Flow",
      governance: "Governance",
      audit: "Audit",
      analytics: "Analytics"
    };
    return `<aside class="imis-exam-flow-panels" aria-label="Module flows">
      ${Object.entries(labels).map(([key, title]) => {
        const val = flows[key];
        let body = "";
        if (key === "dependency" && val && typeof val === "object") {
          body = `<p><strong>Upstream:</strong> ${esc((val.upstream || []).join(" → "))}</p>
                  <p><strong>Downstream:</strong> ${esc((val.downstream || []).join(" → "))}</p>`;
        } else if (key === "data" && val && typeof val === "object") {
          body = `<p><strong>Inputs:</strong> ${esc((val.inputs || []).join(", "))}</p>
                  <p><strong>Outputs:</strong> ${esc((val.outputs || []).join(", "))}</p>`;
        } else if (key === "governance" && val && typeof val === "object") {
          body = `<p>${esc((val.gates || []).join("; "))}</p><p class="small-note">Roles: ${esc((val.roles || []).join(", "))}</p>`;
        } else if (Array.isArray(val)) {
          body = `<ol class="imis-exam-flow-list">${val.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
        } else {
          body = `<p class="small-note">—</p>`;
        }
        return `<details class="imis-exam-flow-panel"><summary>${esc(title)}</summary>${body}</details>`;
      }).join("")}
    </aside>`;
  }

  function renderModuleHeader(spec) {
    return `<header class="imis-exam-mod-header">
      <h5><i class="fa-solid fa-cube" aria-hidden="true"></i> ${esc(spec.label)}</h5>
      <p class="small-note imis-exam-mod-purpose">${esc(spec.purpose)}</p>
      ${spec.productionTab ? `<button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-open-production><i class="fa-solid fa-arrow-up-right-from-square"></i> Open production workspace</button>` : ""}
    </header>`;
  }

  const ARCHETYPE_RENDERERS = {
    "command-centre": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="imis-exam-mod-body" data-mod-section="${escAttr(section)}">
        <p class="small-note">Command centre section: <strong>${esc(section)}</strong> — use KPI strip and workflow monitor above.</p>
        <div id="examDashPipeline" class="imis-exam-workspace-grid"></div>
      </div>`,

    "policy-config": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <form class="exam-gen-pane-gold imis-exam-mod-form" id="examModPolicyForm">
        <h4>${esc(section)}</h4>
        <div class="exam-gen-row exam-gen-row--4">
          <label><span>Policy key</span><input name="policy_key" placeholder="e.g. assessment_sessions" /></label>
          <label><span>Value / JSON</span><input name="policy_value" placeholder="Policy value" /></label>
          <label><span>Effective from</span><input type="date" name="effective_from" /></label>
          <label><span>Status</span><select name="status"><option>Draft</option><option>Active</option><option>Archived</option></select></label>
        </div>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save policy</button>
      </form>`,

    "curriculum-editor": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-form">
        <h4>${esc(section)}</h4>
        <p class="small-note">Curriculum editor — map CBC structure. Use cascade: Grade → Learning Area → Strand → Sub-strand.</p>
        <div class="exam-gen-row exam-gen-row--3">
          <label><span>Grade</span><select id="modCurrGrade"><option value="">Select grade</option></select></label>
          <label><span>Learning Area</span><select id="modCurrLA" disabled><option value="">Select LA</option></select></label>
          <label><span>Action</span><select id="modCurrAction"><option>Add</option><option>Edit</option><option>Archive</option></select></label>
        </div>
        <div id="modCurrEditor" class="imis-exam-mod-editor"><p class="small-note">Select grade and learning area to edit ${esc(section)}.</p></div>
      </div>`,

    "framework-matrix": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <form class="exam-gen-pane-gold" id="examDepsForm">
        <h4>${esc(section)}</h4>
        <p class="small-note">Assessment weight matrix — must total 100%.</p>
        <div class="imis-exam-deps-grid">
          <label>CAT 1 %<input type="number" name="cat_1" min="0" max="100" value="10" /></label>
          <label>CAT 2 %<input type="number" name="cat_2" min="0" max="100" value="10" /></label>
          <label>Project %<input type="number" name="project" min="0" max="100" value="20" /></label>
          <label>End Term %<input type="number" name="end_term" min="0" max="100" value="60" /></label>
        </div>
        <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Save weights</button>
      </form><div id="depsResult" class="small-note"></div>`,

    "achievement-bands": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold"><h4>${esc(section)}</h4>
        <p class="small-note">Configure CBC achievement bands — use Outcome Engine form in workspace.</p>
        <div class="imis-exam-cbc-bands-preview">
          ${["EE", "ME", "AE", "BE", "EM"].map((c) => `<span class="imis-exam-cbc-band" style="--band-color:#2563eb"><strong>${c}</strong></span>`).join("")}
        </div>
      </div>`,

    "paper-generation": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <p class="small-note">Examination paper generation — open <strong>Production workspace</strong> for the full generator (session, strands, structure, print).</p>
        <button type="button" class="ax-btn ax-btn--generate ax-btn--sm" data-mod-open-production><i class="fa-solid fa-wand-magic-sparkles"></i> Open Exam Generation</button>
      </div>`,

    "item-repository": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <form id="questionModerationForm" class="imis-exam-moderation-form">
          <div class="exam-gen-row exam-gen-row--4">
            <label><span>Question ID</span><input name="question_id" placeholder="Item ID" /></label>
            <label><span>Action</span><select name="action"><option value="submit">Submit</option><option value="review">Review</option><option value="approve">Approve</option><option value="publish">Publish</option><option value="reject">Reject</option></select></label>
            <label><span>Difficulty</span><select name="difficulty"><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
            <label><span>Notes</span><input name="notes" placeholder="Moderation note" /></label>
          </div>
          <button type="submit" class="ax-btn ax-btn--process ax-btn--sm">Run moderation step</button>
        </form>
        <div id="questionModerationList" class="small-note">Moderation pipeline: DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PUBLISHED</div>
      </div>`,

    "artifact-factory": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <p class="small-note">Assessment Factory — use the factory panel (16 artifacts). Section: ${esc(section)}.</p>`,

    "mark-capture": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <section class="imis-exam-results-workflow submodule-section-gold">
        <h4>${esc(section)}</h4>
        <p class="small-note">Mark entry — create batch, capture per learner, submit to moderation.</p>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-mod-open-production>Open Mark Entry workspace</button>
        <div id="resultsBatchList" class="imis-exam-workspace-grid"><p class="small-note">Loading batches…</p></div>
      </section>`,

    "marking-queue": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <table class="imis-exam-table imis-exam-mod-table">
          <thead><tr><th>Script</th><th>Subject</th><th>Marker</th><th>Status</th><th>Action</th></tr></thead>
          <tbody id="markingQueueBody"><tr><td colspan="5" class="small-note">Load marking queue from results workflow.</td></tr></tbody>
        </table>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-run-workflow>Run validate step</button>
      </div>`,

    "moderation-queue": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <div class="exam-gen-row exam-gen-row--3">
          <label><span>Batch ID</span><input id="modBatchId" placeholder="Results batch" /></label>
          <label><span>Reviewer</span><input placeholder="HoD / DoS" /></label>
          <label><span>Correction note</span><input placeholder="Reason" /></label>
        </div>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-run-workflow>Run moderate step</button>
      </div>`,

    "verification-checklist": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <ul class="imis-exam-checklist">
          <li><label><input type="checkbox" /> Cross-check mark totals</label></li>
          <li><label><input type="checkbox" /> CBC band distribution reviewed</label></li>
          <li><label><input type="checkbox" /> Principal review complete</label></li>
        </ul>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-run-workflow>Run verify step</button>
      </div>`,

    "results-engine": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <section class="imis-exam-results-workflow submodule-section-gold">
        <h4>${esc(section)}</h4>
        <div id="resultsBatchList" class="imis-exam-workspace-grid"></div>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-mod-run-workflow>Process / Release</button>
      </section>`,

    "gradebook-matrix": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-mod-open-production>Load Gradebook</button>
        <div id="modGradebookHost" class="small-note">Grade/stream matrix with CBC bands per learner.</div>
      </div>`,

    "report-builder": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <div class="imis-exam-cbc-bands-preview">
          ${["EE Exceeding", "ME Meeting", "AE Approaching", "BE Below", "EM Emerging"].map((b) => `<span class="imis-exam-cbc-band">${esc(b)}</span>`).join("")}
        </div>
        <button type="button" class="ax-btn ax-btn--print ax-btn--sm" data-mod-open-production>Build Report Cards</button>
      </div>`,

    "promotion-decisions": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <p class="small-note">Promotion decisions — use decision form in workspace panel.</p>`,

    "graduation-decisions": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <p class="small-note">Graduation eligibility — use decision form in workspace panel.</p>`,

    "governance-gates": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div id="workflowGatePanel" class="imis-exam-governance__gates"><p class="small-note">Loading workflow gates…</p></div>`,

    "approval-matrix": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <form id="approvalMatrixForm" class="imis-exam-approval-matrix">
        <label>Assessment type<select name="assessment_type"><option>Homework</option><option>CAT</option><option>End Term</option></select></label>
        <label>Chain<input name="chain" value="Teacher → HoD → Principal" /></label>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save chain</button>
      </form>`,

    "operations-command": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div id="examOpsPipeline" class="imis-exam-workspace-grid"></div>`,

    "audit-trail": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <ul id="examAuditCommandList" class="imis-exam-audit-command"></ul>`,

    "analytics-dashboard": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-mod-open-production>Open Analytics workspace</button>
      <p class="small-note">Section: ${esc(section)} — charts driven by context filters.</p>`,

    "rollup-analytics": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div id="rollupAnalyticsHost" class="imis-exam-workspace-grid"><p class="small-note">Loading rollup data…</p></div>`,

    "cbt-runtime": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <p class="small-note">CBT runtime — use CBT form in workspace (secure-browser validation).</p>`,

    "assessment-type-homework": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <form class="exam-gen-pane-gold">
        <h4>${esc(section)}</h4>
        <div class="exam-gen-row exam-gen-row--4">
          <label><span>Title</span><input name="hw_title" placeholder="Homework title" /></label>
          <label><span>Due date</span><input type="date" name="due_date" /></label>
          <label><span>Max marks</span><input type="number" name="max_marks" min="1" max="100" /></label>
          <label><span>CAT weight %</span><input type="number" name="weight" min="0" max="100" /></label>
        </div>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save assignment</button>
      </form>`,

    workspace: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <article class="imis-exam-workspace-card">
        <h5>${esc(section)}</h5>
        <p class="small-note">${esc(spec.purpose)}</p>
        <div class="exam-gen-row exam-gen-row--2">
          <label><span>Reference</span><input placeholder="Record ID" /></label>
          <label><span>Status</span><select><option>Draft</option><option>Active</option></select></label>
        </div>
      </article>`,

    planning: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--planning">
        <h4>${esc(section)}</h4>
        <div class="exam-gen-row exam-gen-row--3">
          <label><span>Academic year</span><input placeholder="2026/2027" /></label>
          <label><span>Term</span><select><option>Term 1</option><option>Term 2</option><option>Term 3</option></select></label>
          <label><span>Grade / Stream</span><input placeholder="Grade 7 East" /></label>
        </div>
        <p class="small-note">Planning workspace — schedule resources, validate constraints, export plan.</p>
      </div>`,

    content: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--content">
        <h4>${esc(section)}</h4>
        <p class="small-note">Content module — curriculum-linked artifacts, not exam paper generation.</p>
        <div class="exam-gen-row exam-gen-row--2">
          <label><span>Learning area</span><input placeholder="Mathematics" /></label>
          <label><span>Content status</span><select><option>Draft</option><option>Published</option></select></label>
        </div>
      </div>`,

    "assessment-type": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <form class="exam-gen-pane-gold imis-exam-mod-layout--assessment-type">
        <h4>${esc(section)}</h4>
        <div class="exam-gen-row exam-gen-row--4">
          <label><span>Title</span><input name="title" placeholder="Assessment title" /></label>
          <label><span>Due date</span><input type="date" name="due_date" /></label>
          <label><span>Max marks</span><input type="number" name="max_marks" min="1" max="100" /></label>
          <label><span>Weight %</span><input type="number" name="weight" min="0" max="100" /></label>
        </div>
        <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Save assessment</button>
      </form>`,

    processing: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--processing">
        <h4>${esc(section)}</h4>
        <table class="imis-exam-table imis-exam-mod-table">
          <thead><tr><th>Queue</th><th>Count</th><th>SLA</th><th>Status</th></tr></thead>
          <tbody><tr><td colspan="4" class="small-note">Processing queue for ${esc(spec.label)}.</td></tr></tbody>
        </table>
      </div>`,

    results: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--results">
        <h4>${esc(section)}</h4>
        <p class="small-note">Results module — cohort selection, CBC outputs, approval gates.</p>
      </div>`,

    analytics: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="imis-exam-mod-layout--analytics">
        <h4>${esc(section)}</h4>
        <div id="modAnalyticsHost" class="imis-exam-workspace-grid"><p class="small-note">Analytics charts load from institution context.</p></div>
      </div>`,

    operations: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--operations">
        <h4>${esc(section)}</h4>
        <p class="small-note">Operations engine — orchestration, lifecycle, evidence, documents.</p>
      </div>`,

    ai: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--ai">
        <h4>${esc(section)}</h4>
        <label><span>AI prompt / context</span><textarea rows="3" placeholder="Describe the academic task for AI assistance…"></textarea></label>
        <button type="button" class="ax-btn ax-btn--process ax-btn--sm">Generate suggestions</button>
      </div>`,

    compliance: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--compliance">
        <h4>${esc(section)}</h4>
        <ul class="imis-exam-checklist">
          <li><label><input type="checkbox" /> Policy compliance verified</label></li>
          <li><label><input type="checkbox" /> Audit trail complete</label></li>
          <li><label><input type="checkbox" /> Recovery path documented</label></li>
        </ul>
      </div>`,

    extended: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <article class="imis-exam-workspace-card imis-exam-mod-layout--extended">
        <h5>${esc(section)}</h5>
        <p class="small-note">Stakeholder workspace — role-scoped academic view.</p>
      </article>`,

    enterprise: (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--enterprise">
        <h4>${esc(section)}</h4>
        <p class="small-note">Enterprise+ capability — advanced rules, analytics, and governance.</p>
      </div>`,

    "core-governance": (spec, section) => `
      ${renderModuleHeader(spec)}
      ${renderFlowPanels(spec)}
      <div class="exam-gen-pane-gold imis-exam-mod-layout--governance">
        <h4>${esc(section)}</h4>
        <p class="small-note">Core governance — institution-wide examination policy and oversight.</p>
      </div>`
  };

  /** FIX C — each archetype maps to its own dedicated renderer key (no group collapse). */
  function getArchetypeAliases() {
    const map = global.IMIS_EXAM_DEDICATED_RENDERERS?.ARCHETYPE_TO_DEDICATED || {};
    return { ...map };
  }

  function resolveRenderer(archetype, examTab) {
    const REG = global.IMIS_EXAM_WORKSPACE_REGISTRY;
    if (examTab && REG?.hasDedicatedWorkspace?.(examTab)) {
      return null;
    }
    const DED = global.IMIS_EXAM_DEDICATED_RENDERERS;
    const aliases = getArchetypeAliases();
    const dedicatedKey = DED?.resolveDedicatedKey?.(archetype) || aliases[archetype];
    if (dedicatedKey && DED?.DEDICATED_RENDERERS?.[dedicatedKey]) {
      return DED.DEDICATED_RENDERERS[dedicatedKey];
    }
    if (ARCHETYPE_RENDERERS[archetype]) return ARCHETYPE_RENDERERS[archetype];
    const aliasKey = aliases[archetype];
    if (aliasKey && DED?.DEDICATED_RENDERERS?.[aliasKey]) return DED.DEDICATED_RENDERERS[aliasKey];
    if (aliasKey && ARCHETYPE_RENDERERS[aliasKey]) return ARCHETYPE_RENDERERS[aliasKey];
    if (REG?.PHASE1_REQUIRED?.has?.(examTab)) {
      console.error(`[IMIS ARCHITECTURE VIOLATION] Module '${examTab}' has no dedicated workspace.`);
      return null;
    }
    return ARCHETYPE_RENDERERS.workspace;
  }

  function isDedicatedRenderer(archetype) {
    const DED = global.IMIS_EXAM_DEDICATED_RENDERERS;
    const key = DED?.resolveDedicatedKey?.(archetype) || getArchetypeAliases()[archetype];
    return Boolean(key && DED?.DEDICATED_RENDERERS?.[key]);
  }

  function renderModuleWorkspace(spec, sectionIdx) {
    const REG = global.IMIS_EXAM_WORKSPACE_REGISTRY;
    REG?.assertArchitecture?.(spec.examTab, spec.archetype);
    const dedicated = REG?.renderDedicatedWorkspace?.(spec, sectionIdx);
    if (dedicated?.html) {
      return dedicated.html;
    }
    const sections = spec.sections || ["Overview"];
    const section = sections[sectionIdx] || sections[0];
    const fn = resolveRenderer(spec.archetype, spec.examTab);
    if (!fn) {
      return dedicated?.html || `<div class="imis-exam-mod-wrap imis-exam-mod-wrap--violation" data-mod-tab="${escAttr(spec.examTab)}"><p class="small-note" style="color:#b45309">Dedicated workspace required for <strong>${esc(spec.examTab)}</strong>. Reload after rev251 bundle (Ctrl+F5).</p></div>`;
    }
    return `<div class="imis-exam-mod-wrap" data-mod-tab="${escAttr(spec.examTab)}" data-mod-archetype="${escAttr(spec.archetype)}">${fn(spec, section)}</div>`;
  }

  function wireModuleRenderer(root, spec, hooks = {}) {
    if (!root || root.dataset.modRendererWired === "1") return;
    root.dataset.modRendererWired = "1";
    root.querySelectorAll("[data-mod-open-production]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (hooks.onOpenProduction) hooks.onOpenProduction();
        else if (global.IMIS_EXAM_ENGINE?.openLegacyExamTab && spec.productionTab) {
          void global.IMIS_EXAM_ENGINE.openLegacyExamTab({
            examTab: spec.examTab,
            legacyTab: spec.productionTab,
            handler: "legacy",
            label: spec.label
          });
        }
      });
    });
    root.querySelector("[data-mod-run-workflow]")?.addEventListener("click", () => {
      if (hooks.onRunWorkflow) hooks.onRunWorkflow();
    });
    const dedicatedMount = root?.querySelector?.("[data-dedicated-mount]");
    if (dedicatedMount && global.IMIS_EXAM_WORKSPACE_REGISTRY?.renderDedicatedWorkspace) {
      const pack = global.IMIS_EXAM_WORKSPACE_REGISTRY.renderDedicatedWorkspace(spec, 0);
      void (async () => {
        try {
          if (pack?.mount) await pack.mount(root);
        } catch (err) {
          console.error("[IMIS_EXAM_MODULE_RENDERER] dedicated mount failed", spec.examTab, err);
        }
      })();
    }
    if (global.IMIS_EXAM_DEDICATED_RENDERERS?.wireDedicatedRenderer) {
      global.IMIS_EXAM_DEDICATED_RENDERERS.wireDedicatedRenderer(root, spec);
    }
    if (global.IMIS_EXAM_ENTERPRISE_LAYER?.wireModuleEnterprise) {
      global.IMIS_EXAM_ENTERPRISE_LAYER.wireModuleEnterprise(root, spec);
    }
  }

  global.IMIS_EXAM_MODULE_RENDERER = {
    version: "rev252",
    ARCHETYPE_RENDERERS,
    getArchetypeAliases,
    get ARCHETYPE_ALIASES() { return getArchetypeAliases(); },
    resolveRenderer,
    isDedicatedRenderer,
    renderModuleWorkspace,
    renderFlowPanels,
    wireModuleRenderer
  };
})(typeof window !== "undefined" ? window : globalThis);
