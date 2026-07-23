/**
 * IMIS Examination & Academic Engine — Unified Workspace Hub (rev299).
 * Readable demo panels, live dashboard widget cards, curriculum editor,
 * exam generation preview (QR + serial), results per grade/stream.
 */
(function (global) {
  const REV = "rev299";

  const DASHBOARD_FOCUS_TABS = new Set([
    "dashboard",
    "outcome-engine",
    "cbc-competency-dashboard",
    "examination-analytics-dashboard",
    "assessment-analytics-dashboard",
    "exam-command-center",
    "operations-center",
    "dashboard-integration",
    "compliance",
    "lifecycle"
  ]);

  function isRev300DashboardTab(tab) {
    const set = global.IMIS_EXAM_DASHBOARDS?.DASHBOARD_TABS || DASHBOARD_FOCUS_TABS;
    return set.has(tab);
  }

  const BULK_GENERATOR_TABS = new Set([
    "bulk-exam-generator",
    "cbc-assessment-generator",
    "practical-assessment-generator",
    "oral-assessment-generator",
    "project-assessment-generator",
    "bulk-marks-upload",
    "bulk-operations-center",
    "blueprint-engine"
  ]);

  const OCR_TABS = new Set(["ocr-marks-capture"]);

  const REPOSITORY_TABS = new Set([
    "exam-repository",
    "result-repository",
    "assessment-repository",
    "script-repository",
    "competency-evidence-repository",
    "archives"
  ]);

  const AI_TABS = new Set([
    "ai-assistant",
    "ai-marking",
    "ai-moderation",
    "ai-predictor",
    "ai-blueprint-generator",
    "ai-risk",
    "ai-comments",
    "ai-report-writer",
    "ai-competency-analyzer",
    "ai-intervention-generator",
    "ai-exam-generator"
  ]);

  const COMMUNICATION_TABS = new Set([
    "parent-comm",
    "learner-comm",
    "teacher-comm",
    "sms-results-publishing",
    "email-results-publishing",
    "parent-results-portal"
  ]);

  const ANALYTICS_TABS = new Set([
    "analytics",
    "cbc-analytics",
    "competency-analytics",
    "institutional-analytics",
    "department-analytics",
    "teacher-analytics",
    "learner-analytics",
    "assessment-trend-analytics",
    "risk-prediction-analytics",
    "county-analytics",
    "national-analytics",
    "national-benchmarking",
    "examination-analytics-dashboard",
    "assessment-analytics-dashboard"
  ]);

  const DEMO_WIDGET_FALLBACK = {
    exams_generated: 100,
    exams_conducted: 94,
    assessments_conducted: 10000,
    marks_entered: 9850,
    results_published: 88,
    cbc_competencies_assessed: 1240,
    learners_at_risk: 47,
    average_score: 76.4,
    top_subject: "Mathematics",
    weakest_subject: "Kiswahili"
  };

  const APPROVAL_STATUSES = ["Draft", "Submitted", "Returned", "Approved", "Published", "Archived"];

  function esc(text) {
    if (typeof escapeHtml === "function") return escapeHtml(text);
    const d = document.createElement("div");
    d.textContent = String(text ?? "");
    return d.innerHTML;
  }

  function escAttr(t) {
    return String(t ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }

  function instQuery() {
    const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
    return inst ? `?institution_id=${inst}` : "";
  }

  async function apiFetch(path, opts = {}) {
    if (typeof request === "function") return request(path, opts);
    const token = String(localStorage.getItem("token") || "").trim();
    const res = await fetch(path, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      },
      body: opts.body
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || "Request failed");
    }
    return res.json();
  }

  const EXAM_FOCUS_ORDER = [
    { key: "dashboard", label: "Dashboard" },
    { key: "exam-planning", label: "Examination Planning" },
    { key: "session-reporting", label: "In-session Management" },
    { key: "exam-generation", label: "Exam Generation" },
    { key: "marking-entry", label: "Marking & Entry" },
    { key: "results-processing", label: "Results Processing" }
  ];

  const ACADEMIC_FOCUS_ORDER = [
    { key: "curriculum-editor", label: "Curriculum Editor" },
    { key: "teaching", label: "Teaching & Resources" },
    { key: "operations", label: "Academic Operations" },
    { key: "learner", label: "Learner Management" },
    { key: "analytics", label: "Academic Analytics" },
    { key: "ai", label: "Academic AI" },
    { key: "governance", label: "Academic Governance" }
  ];

  const EXAM_FOCUS_MAP = {
    dashboard: ["dashboard"],
    "exam-planning": [
      "exam-planning-curriculum",
      "exam-planning-curriculum-database",
      "exam-ai-auto-timetable",
      "room-seating",
      "room-seating-database"
    ],
    "session-reporting": [
      "assessment-mapping",
      "batch-number-database",
      "exam-timetabling",
      "timetabling-database",
      "exam-marking-authorization",
      "marking-auth-database",
      "exam-entry-authorization",
      "entry-auth-database",
      "exam-registration",
      "exam-nominal-roll"
    ],
    "exam-generation": ["question-bank", "ai-exam-generator", "exam-generation", "marking-scheme"],
    "marking-entry": ["exam-malpractice", "exam-entry", "moderation", "verification"],
    "results-processing": [
      "merit-list",
      "final-merit-list",
      "transcripts",
      "result-database"
    ]
  };

  const ACADEMIC_FOCUS_MAP = {
    "curriculum-editor": ["curriculum-management", "learning-areas", "strands", "sub-strands", "competencies", "values", "pcis", "curriculum-coverage"],
    teaching: ["schemes-of-work", "lesson-plans", "teaching-resources", "academic-teacher-notes", "academic-learner-notes", "academic-digital-library"],
    operations: ["academic-dashboard", "class-management", "subject-allocation", "academic-timetabling", "academic-calendar-mgmt"],
    learner: ["academic-learner-profiles", "academic-enrollment", "academic-attendance", "academic-progress-tracking", "academic-interventions"],
    analytics: ["academic-analytics-center", "academic-cbc-analytics", "academic-performance-reports"],
    ai: ["academic-ai-assistant", "academic-ai-lesson-planner", "academic-ai-competency-insights"],
    governance: ["academic-governance", "academic-approval-matrix", "academic-audit-center", "academic-compliance", "academic-archive"]
  };

  function resolveFocusKey(examTab, engine = "exam") {
    if (engine === "exam" && global.IMIS_EXAM_ENGINE_REGISTRY?.byExamTab) {
      const mod = global.IMIS_EXAM_ENGINE_REGISTRY.byExamTab.get(String(examTab || "").toLowerCase());
      if (mod) return global.IMIS_EXAM_ENGINE_REGISTRY.resolveFocusKey(mod);
    }
    const map = engine === "academic" ? ACADEMIC_FOCUS_MAP : EXAM_FOCUS_MAP;
    const tab = String(examTab || "").toLowerCase();
    for (const [focus, tabs] of Object.entries(map)) {
      if (tabs.some((t) => tab === t || tab === t.replace(/^exam-/, ""))) return focus;
    }
    return engine === "academic" ? "operations" : "dashboard";
  }

  function isEmptyWidgetValue(val) {
    if (val == null || val === "") return true;
    if (typeof val === "number" && val === 0) return true;
    const s = String(val).trim().toLowerCase();
    return s === "n/a" || s === "no data" || s === "—" || s === "-" || s === "0";
  }

  function sanitizeWidgetCards(cards, fallbackWidgets) {
    const fb = { ...DEMO_WIDGET_FALLBACK, ...(fallbackWidgets || {}) };
    const rows = Array.isArray(cards) && cards.length ? cards : Object.entries(fb).map(([key, value]) => ({
      key,
      label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      value
    }));
    return rows.map((card) => {
      let value = card.value;
      if (isEmptyWidgetValue(value)) value = fb[card.key];
      if (isEmptyWidgetValue(value) && typeof fb[card.key] !== "undefined") value = fb[card.key];
      return { ...card, value };
    });
  }

  function formatWidgetDisplay(card) {
    const val = card.value;
    if (typeof val === "number" && card.key === "average_score") return `${val}%`;
    if (typeof val === "number") return val.toLocaleString();
    return String(val ?? "—");
  }

  function renderDashboardWidgetCards(cards, sourceLabel, fallbackWidgets) {
    const safe = sanitizeWidgetCards(cards, fallbackWidgets);
    return renderReadablePanel("Live dashboard metrics", `
      <p class="small-note">Source: ${esc(sourceLabel || "demo")}. Metrics scoped to active institution.</p>
      <div class="imis-exam-os__kpis imis-exam-hub-widget-grid" role="list">${safe.map((card) =>
        `<div class="imis-exam-os-kpi imis-exam-hub-widget-card" role="listitem" data-widget-key="${escAttr(card.key)}">
          <span class="imis-exam-os-kpi__label">${esc(card.label || card.key)}</span>
          <strong class="imis-exam-os-kpi__value">${esc(formatWidgetDisplay(card))}</strong>
        </div>`
      ).join("")}</div>
    `, "dashboard");
  }

  function renderGenericBulkPanel(demo) {
    const jobs = demo.batch_jobs || demo.generation_jobs || [
      { label: "Grade 7 Mathematics — End Term", status: "Approved", count: 120 },
      { label: "Grade 8 Integrated Science — CAT", status: "Published", count: 115 },
      { label: "Grade 9 Kiswahili — Mid-Term", status: "Submitted", count: 118 }
    ];
    return renderReadablePanel("Bulk generation queue", `
      <p class="small-note">Batch exam/assessment generation with approval workflow. Statuses: ${esc(APPROVAL_STATUSES.join(", "))}.</p>
      <ul class="imis-exam-hub-batch-list">${jobs.map((j) =>
        `<li><strong>${esc(j.label || j.title)}</strong> — ${esc(j.count || j.learners || 0)} scripts · <span class="imis-exam-status-pill">${esc(j.status || "Draft")}</span></li>`
      ).join("")}</ul>
      <p class="small-note">Subjects: ${esc((demo.subjects || demo.exam_types || []).slice(0, 6).join(", "))}</p>
    `, "bulk");
  }

  function renderGenericOcrPanel(demo) {
    return renderReadablePanel("OCR marks capture", `
      <p class="small-note">Scan uploaded scripts; OCR extracts marks with teacher verification queue.</p>
      <dl class="imis-exam-hub-meta">
        <dt>Scripts scanned</dt><dd>${esc(demo.scripts_scanned ?? 248)}</dd>
        <dt>Auto-matched</dt><dd>${esc(demo.ocr_matched ?? 231)} (${esc(demo.ocr_accuracy ?? "93")}%)</dd>
        <dt>Pending verification</dt><dd>${esc(demo.pending_verification ?? 17)}</dd>
        <dt>Status</dt><dd><span class="imis-exam-status-pill">${esc(demo.status || "Published")}</span></dd>
      </dl>
    `, "ocr");
  }

  function renderGenericRepositoryPanel(demo, tab) {
    const records = demo.repository_records ?? demo.exam_count ?? 156;
    return renderReadablePanel(`${tab.replace(/-/g, " ")} — archive`, `
      <p class="small-note">Searchable repository with version history and retention policies.</p>
      <dl class="imis-exam-hub-meta">
        <dt>Records archived</dt><dd>${esc(records)}</dd>
        <dt>Last sync</dt><dd>${esc(demo.last_sync || "Today 09:42")}</dd>
        <dt>Retention</dt><dd>${esc(demo.retention || "7 years")}</dd>
        <dt>Workflow</dt><dd>${esc((demo.workflow_statuses || APPROVAL_STATUSES).join(" → "))}</dd>
      </dl>
    `, "repository");
  }

  function renderGenericAiPanel(demo, tab) {
    return renderReadablePanel("AI academic intelligence", `
      <p class="small-note">${esc(demo.ai_summary || "AI-assisted analysis with human review gates before publish.")}</p>
      <dl class="imis-exam-hub-meta">
        <dt>Model run</dt><dd>${esc(demo.ai_runs ?? 12)} completed</dd>
        <dt>Suggestions</dt><dd>${esc(demo.ai_suggestions ?? 34)} pending review</dd>
        <dt>Accuracy</dt><dd>${esc(demo.ai_accuracy ?? "91.2")}%</dd>
        <dt>Status</dt><dd><span class="imis-exam-status-pill">${esc(demo.status || "Approved")}</span></dd>
      </dl>
    `, "ai");
  }

  function renderGenericCommunicationPanel(demo) {
    const channels = demo.channels || [
      { channel: "SMS", sent: 420, status: "Published" },
      { channel: "Email", sent: 380, status: "Published" },
      { channel: "Parent portal", views: 1250, status: "Active" }
    ];
    return renderReadablePanel("Results communication", `
      <p class="small-note">Multi-channel results publishing with delivery tracking.</p>
      <ul>${channels.map((c) =>
        `<li><strong>${esc(c.channel)}</strong> — ${esc(c.sent ?? c.views ?? 0)} ${c.sent ? "sent" : "views"} · <span class="imis-exam-status-pill">${esc(c.status)}</span></li>`
      ).join("")}</ul>
    `, "communication");
  }

  function renderGenericAnalyticsPanel(demo, tab) {
    return renderReadablePanel("Analytics overview", `
      <p class="small-note">${esc(demo.analytics_summary || "Institution-scoped performance trends and cohort comparisons.")}</p>
      <dl class="imis-exam-hub-meta">
        <dt>Mean score</dt><dd>${esc(demo.mean_score ?? demo.average_score ?? "76.4")}%</dd>
        <dt>Top subject</dt><dd>${esc(demo.top_subject || "Mathematics")}</dd>
        <dt>Weakest subject</dt><dd>${esc(demo.weakest_subject || "Kiswahili")}</dd>
        <dt>Learners at risk</dt><dd>${esc(demo.learners_at_risk ?? 47)}</dd>
      </dl>
      ${demo.subjects?.length ? `<p class="small-note">Subjects tracked: ${esc(demo.subjects.join(", "))}</p>` : ""}
    `, "analytics");
  }

  function renderReadablePanel(title, bodyHtml, tone = "default") {
    return `<section class="imis-readable-panel imis-exam-hub-panel imis-exam-hub-panel--${escAttr(tone)}" role="region" aria-label="${escAttr(title)}">
      <header class="imis-exam-hub-panel__head"><h4>${esc(title)}</h4></header>
      <div class="imis-exam-hub-panel__body">${bodyHtml}</div>
    </section>`;
  }

  function renderDemoLearnerTable(records) {
    if (!records?.length) {
      return `<p class="small-note">No demo learners — click <strong>Load demo data</strong> to populate readable sample records.</p>`;
    }
    return `<div class="imis-standalone-table-wrap"><table class="dashboard-table">
      <thead><tr><th>Learner</th><th>Admission</th><th>Serial</th><th>Stream</th><th>Marks</th><th>Level</th></tr></thead>
      <tbody>${records.map((r) =>
        `<tr>
          <td>${esc(r.learner_name || r.name || "—")}</td>
          <td>${esc(r.admission_number || "—")}</td>
          <td><code>${esc(r.learner_serial_number || r.serial || "—")}</code></td>
          <td>${esc(r.stream || "—")}</td>
          <td>${esc(r.marks ?? r.percentage ?? "—")}</td>
          <td><span class="imis-exam-status-pill">${esc(r.achievement_level || "—")}</span></td>
        </tr>`
      ).join("")}</tbody>
    </table></div>`;
  }

  function renderCurriculumTree(entries) {
    if (!entries?.length) {
      return `<p class="small-note">Curriculum catalog empty — seed KICD catalog from the Curriculum Editor panel.</p>`;
    }
    const grouped = {};
    entries.slice(0, 30).forEach((e) => {
      const la = e.learning_area || "General";
      if (!grouped[la]) grouped[la] = {};
      const st = e.strand || "Strand";
      if (!grouped[la][st]) grouped[la][st] = [];
      grouped[la][st].push(e);
    });
    return `<ul class="imis-exam-curriculum-tree">${Object.entries(grouped).map(([la, strands]) =>
      `<li><strong>${esc(la)}</strong><ul>${Object.entries(strands).map(([strand, subs]) =>
        `<li>${esc(strand)} <span class="small-note">(${subs.length} sub-strands)</span>
          <ul>${subs.slice(0, 3).map((s) =>
            `<li class="small-note">${esc(s.sub_strand)} — ${esc((s.specific_learning_outcomes || "").slice(0, 80))}…</li>`
          ).join("")}</ul></li>`
      ).join("")}</ul></li>`
    ).join("")}</ul>`;
  }

  function renderHubToolbar(mod, engine) {
    const tab = mod?.examTab || "dashboard";
    return `<div class="imis-exam-hub-toolbar" role="toolbar" aria-label="Submodule actions">
      <button type="button" class="ax-btn ax-btn--process ax-btn--sm" data-hub-demo-seed><i class="fa-solid fa-database"></i> Load demo data</button>
      <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-hub-refresh><i class="fa-solid fa-rotate"></i> Refresh</button>
      ${mod?.productionTab || ["exam-generation", "exam-entry", "curriculum-mapping", "gradebook"].includes(tab)
        ? `<button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-hub-open-production><i class="fa-solid fa-arrow-up-right-from-square"></i> Open production tools</button>`
        : ""}
      ${engine === "academic" && ["curriculum-management", "strands", "sub-strands", "learning-areas"].includes(tab)
        ? `<button type="button" class="ax-btn ax-btn--save ax-btn--sm" data-hub-curriculum-seed><i class="fa-solid fa-seedling"></i> Seed KICD catalog</button>`
        : ""}
    </div>`;
  }

  function buildSubmoduleReadableHtml(mod, demoPayload, catalog, engine, widgetPayload) {
    const tab = mod?.examTab || "dashboard";
    const focus = resolveFocusKey(tab, engine);
    const focusLabel = (engine === "academic" ? ACADEMIC_FOCUS_ORDER : EXAM_FOCUS_ORDER)
      .find((f) => f.key === focus)?.label || focus;
    const demo = demoPayload || {};
    const entries = demo.entries || demo.learners || [];
    const panels = [];

    panels.push(renderReadablePanel("Submodule overview", `
      <p><strong>${esc(mod?.label || tab)}</strong> — Focus: <em>${esc(focusLabel)}</em></p>
      <p class="small-note">${esc(demo.readable_summary || demo.description || `Enterprise workspace for ${mod?.label || tab}. Use demo data to preview readable CBC examination content.`)}</p>
      <dl class="imis-exam-hub-meta">
        <dt>Status</dt><dd><span class="imis-exam-status-pill">${esc(demo.status || "Draft")}</span></dd>
        <dt>Grade</dt><dd>${esc(demo.grade || "Grade 7")}</dd>
        <dt>Stream</dt><dd>${esc(demo.stream || "North")}</dd>
        <dt>Learning area</dt><dd>${esc(demo.learning_area || "Mathematics")}</dd>
        ${demo.workflow_statuses ? `<dt>Workflow</dt><dd>${esc(demo.workflow_statuses.join(" → "))}</dd>` : ""}
      </dl>
    `));

    if (DASHBOARD_FOCUS_TABS.has(tab)) {
      const cards = widgetPayload?.cards || demo.widget_cards || [];
      const fallback = widgetPayload?.widgets || demo.dashboard_widgets || DEMO_WIDGET_FALLBACK;
      const source = widgetPayload?.source || (demo.demo ? "demo" : "live");
      panels.unshift(renderDashboardWidgetCards(cards, source, fallback));
    }

    if (BULK_GENERATOR_TABS.has(tab)) {
      panels.push(renderGenericBulkPanel(demo));
    }
    if (OCR_TABS.has(tab)) {
      panels.push(renderGenericOcrPanel(demo));
    }
    if (REPOSITORY_TABS.has(tab)) {
      panels.push(renderGenericRepositoryPanel(demo, tab));
    }
    if (AI_TABS.has(tab)) {
      panels.push(renderGenericAiPanel(demo, tab));
    }
    if (COMMUNICATION_TABS.has(tab)) {
      panels.push(renderGenericCommunicationPanel(demo));
    }
    if (ANALYTICS_TABS.has(tab) && !DASHBOARD_FOCUS_TABS.has(tab)) {
      panels.push(renderGenericAnalyticsPanel(demo, tab));
    }

    if (["exam-generation", "digital-exam", "exam-scripts", "print-management", "exam-registration"].includes(tab)) {
      panels.push(renderReadablePanel("Printed exam — per learner (QR + serial)", `
        <p class="small-note">Each printed script includes learner name, admission number, grade, stream, learning area, institution serial and QR watermark.</p>
        <pre class="imis-exam-hub-pre">${esc(demo.printed_header || demo.serial_sample || "EX-INST-G7-MATH-2026-T2-LRN2024001")}</pre>
        <p class="small-note">QR payload sample:</p>
        <code class="imis-exam-hub-code">${esc(demo.qr_sample || demo.qr_payload || "IMIS_EXAM_QR_V1|{...}")}</code>
        ${renderDemoLearnerTable(entries)}
      `, "generate"));
    }

    if (["exam-entry", "marking", "gradebook", "results-processing"].includes(tab)) {
      panels.push(renderReadablePanel("Results per grade / stream / learning area", `
        <p class="small-note">Full institution list with learners and scores per learning area. Serial numbers remain constant across grades.</p>
        ${renderDemoLearnerTable(entries)}
        ${demo.by_stream ? `<ul>${demo.by_stream.map((s) =>
          `<li><strong>${esc(s.stream)}</strong> — Mean ${esc(s.mean)}% (${esc(s.learners)} learners)</li>`
        ).join("")}</ul>` : ""}
      `, "results"));
    }

    if (["curriculum-mapping", "curriculum-management", "learning-areas", "strands", "sub-strands", "competencies"].includes(tab)) {
      const catEntries = catalog?.entries || [];
      panels.push(renderReadablePanel("Curriculum — strands, sub-strands, learning outcomes", `
        <p class="small-note">KICD-aligned CBC structure. ${esc(String(catalog?.counts?.learning_areas || 0))} learning areas, ${esc(String(catalog?.counts?.strands || 0))} strands, ${esc(String(catalog?.counts?.sub_strands || 0))} sub-strands across all levels.</p>
        ${renderCurriculumTree(catEntries)}
      `, "curriculum"));
    }

    if (["exam-planning", "configuration", "assessment-framework", "exam-administration"].includes(tab)) {
      panels.push(renderReadablePanel("Exam session & structure", `
        <p class="small-note">Sessions: ${esc((demo.sessions || ["CAT", "Midterm", "End Term"]).join(", "))}</p>
        <p class="small-note">Streams: ${esc((demo.streams || ["North", "South"]).join(", "))}</p>
        <p>Structure sections: Section A (objective), Section B (structured), Section C (essay/practical) — configurable per learning area blueprint.</p>
      `, "plan"));
    }

    if (["exam-database", "operations-center", "archives"].includes(tab)) {
      panels.push(renderReadablePanel("Exam database", `
        <p>Archived exams: <strong>${esc(demo.exam_count ?? 12)}</strong> · Result batches: <strong>${esc(demo.result_batches ?? 4)}</strong></p>
        <p class="small-note">Search by grade, stream, learning area, session, term and year. Open production Exam Database tab for full CRUD.</p>
      `));
    }

    if (demo.strand_list?.length) {
      panels.push(renderReadablePanel("Strands (readable)", `
        <ol>${demo.strand_list.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      `));
    }

    if (demo.outcomes) {
      panels.push(renderReadablePanel("Expected learning outcomes", `<p>${esc(demo.outcomes)}</p>`));
    }

    return `<div class="imis-exam-hub imis-exam-hub--${escAttr(engine)}" data-hub-tab="${escAttr(tab)}">
      ${renderHubToolbar(mod, engine)}
      <div class="imis-exam-hub-panels">${panels.join("")}</div>
      <div class="imis-exam-hub-status small-note" data-hub-status role="status" aria-live="polite"></div>
    </div>`;
  }

  function renderCurriculumEditorPanel(catalog) {
    const areas = catalog?.learning_areas || [];
    return renderReadablePanel("Curriculum Editor — add / edit / delete", `
      <p class="small-note">CRUD on strands, sub-strands, learning areas and expected learning outcomes. Changes sync to examination generation and academic engine.</p>
      <form class="exam-gen-pane-gold imis-exam-curriculum-editor-form" id="hubCurriculumEditorForm">
        <div class="exam-gen-row exam-gen-row--3">
          <label><span>Grade</span><input name="grade" value="Grade 7" placeholder="e.g. Grade 7" /></label>
          <label><span>Learning area</span>
            <select name="learning_area"><option value="">Select</option>${areas.map((a) => `<option value="${escAttr(a)}">${esc(a)}</option>`).join("")}</select>
          </label>
          <label><span>Strand</span><input name="strand" placeholder="e.g. 1.0 Numbers" /></label>
        </div>
        <div class="exam-gen-row exam-gen-row--2">
          <label><span>Sub-strand</span><input name="sub_strand" placeholder="e.g. 1.1 Whole Numbers" /></label>
          <label><span>Expected learning outcomes</span><input name="specific_learning_outcomes" placeholder="By the end of..." /></label>
        </div>
        <div class="imis-exam-hub-toolbar">
          <button type="submit" class="ax-btn ax-btn--save ax-btn--sm">Add curriculum entry</button>
          <button type="button" class="ax-btn ax-btn--view ax-btn--sm" data-hub-curriculum-list>View institution entries</button>
        </div>
      </form>
      <div id="hubCurriculumList" class="imis-exam-hub-curriculum-list"></div>
    `, "curriculum");
  }

  async function seedSubmoduleDemo(tab, engine = "exam") {
    const res = await apiFetch(`/api/exam-engine/demo-data${instQuery()}`, {
      method: "POST",
      body: JSON.stringify({ tab, engine })
    });
    return res;
  }

  async function fetchCatalogSummary() {
    try {
      return await apiFetch(`/api/cbc/curriculum/catalog/summary${instQuery()}`);
    } catch (_) {
      return { counts: { learning_areas: 0, strands: 0, sub_strands: 0 }, entries: [] };
    }
  }

  async function fetchDashboardWidgets() {
    try {
      return await apiFetch(`/api/exam-engine/dashboard-widgets${instQuery()}`);
    } catch (_) {
      return null;
    }
  }

  async function fetchDemoPayload(tab, engine) {
    try {
      return await apiFetch(`/api/exam-engine/demo-data/preview${instQuery()}&tab=${encodeURIComponent(tab)}&engine=${encodeURIComponent(engine)}`);
    } catch (_) {
      return { tab, description: `Demo preview for ${tab}` };
    }
  }

  function wireHub(root, mod, engine, refreshFn) {
    if (!root) return;
    const statusEl = root.querySelector("[data-hub-status]");

    const setStatus = (msg, tone = "info") => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `imis-exam-hub-status small-note imis-exam-hub-status--${tone}`;
    };

    root.querySelector("[data-hub-demo-seed]")?.addEventListener("click", async () => {
      try {
        setStatus("Loading demo data…");
        const res = await seedSubmoduleDemo(mod?.examTab, engine);
        setStatus(res.message || "Demo data loaded.", "success");
        if (refreshFn) await refreshFn();
        if (global.IMIS_EXAM_ENGINE?.publishExamEvent) {
          global.IMIS_EXAM_ENGINE.publishExamEvent("EXAM_DEMO_SEEDED", { tab: mod?.examTab, engine });
        }
      } catch (err) {
        setStatus(err.message || "Demo seed failed.", "error");
      }
    });

    root.querySelector("[data-hub-refresh]")?.addEventListener("click", () => {
      if (refreshFn) void refreshFn();
      setStatus("Workspace refreshed.");
    });

    root.querySelector("[data-hub-open-production]")?.addEventListener("click", () => {
      if (global.IMIS_EXAM_ENGINE?.openLegacyExamTab) {
        const spec = global.IMIS_EXAM_MODULE_SPECS?.getSpec?.(mod?.examTab);
        const legacyTab = spec?.productionTab || mod?.examTab;
        void global.IMIS_EXAM_ENGINE.openLegacyExamTab({ ...mod, legacyTab, handler: "legacy" });
      }
    });

    root.querySelector("[data-hub-curriculum-seed]")?.addEventListener("click", async () => {
      try {
        setStatus("Seeding KICD curriculum catalog…");
        const res = await apiFetch(`/api/cbc/curriculum/catalog/seed${instQuery()}`, { method: "POST", body: "{}" });
        setStatus(res.message || "KICD catalog seeded.", "success");
        if (refreshFn) await refreshFn();
      } catch (err) {
        setStatus(err.message || "Catalog seed failed.", "error");
      }
    });

    const form = root.querySelector("#hubCurriculumEditorForm");
    form?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(form);
      const body = {
        grade: fd.get("grade"),
        learning_area: fd.get("learning_area"),
        strand: fd.get("strand"),
        sub_strand: fd.get("sub_strand"),
        specific_learning_outcomes: fd.get("specific_learning_outcomes")
      };
      try {
        await apiFetch(`/api/cbc/curriculum${instQuery()}`, { method: "POST", body: JSON.stringify(body) });
        setStatus("Curriculum entry created.", "success");
        form.reset();
      } catch (err) {
        setStatus(err.message || "Could not save entry.", "error");
      }
    });

    root.querySelector("[data-hub-curriculum-list]")?.addEventListener("click", async () => {
      const listEl = root.querySelector("#hubCurriculumList");
      if (!listEl) return;
      try {
        const rows = await apiFetch(`/api/cbc/curriculum${instQuery()}`);
        const items = Array.isArray(rows) ? rows : rows?.entries || rows?.items || [];
        listEl.innerHTML = items.length
          ? `<table class="dashboard-table"><thead><tr><th>Grade</th><th>LA</th><th>Strand</th><th>Sub-strand</th><th></th></tr></thead>
            <tbody>${items.slice(0, 20).map((r) =>
              `<tr><td>${esc(r.grade || "—")}</td><td>${esc(r.learning_area || "—")}</td>
                <td>${esc(r.strand || "—")}</td><td>${esc(r.sub_strand || "—")}</td>
                <td><button type="button" class="ax-btn ax-btn--sm" data-del-curriculum="${escAttr(r.id)}">Delete</button></td></tr>`
            ).join("")}</tbody></table>`
          : `<p class="small-note">No institution curriculum entries yet.</p>`;
        listEl.querySelectorAll("[data-del-curriculum]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const id = btn.getAttribute("data-del-curriculum");
            if (!id || !global.confirm("Delete this curriculum entry?")) return;
            await apiFetch(`/api/cbc/curriculum/${id}${instQuery()}`, { method: "DELETE" });
            btn.closest("tr")?.remove();
            setStatus("Entry deleted.", "success");
          });
        });
      } catch (err) {
        listEl.innerHTML = `<p class="small-note">${esc(err.message)}</p>`;
      }
    });
  }

  async function mountReadableHub(container, mod, options = {}) {
    const engine = options._engine === "academic" || mod?.engine === "academic" ? "academic" : "exam";
    const tab = mod?.examTab || "dashboard";

    const phaseMods = [
      global.IMIS_EXAM_PLANNING,
      global.IMIS_EXAM_MARKING,
      global.IMIS_EXAM_CREATION_EXTENDED,
      global.IMIS_EXAM_RESULTS,
      global.IMIS_EXAM_CBC,
      global.IMIS_EXAM_ANALYTICS,
      global.IMIS_EXAM_AI,
      global.IMIS_EXAM_COMM,
      global.IMIS_EXAM_ARCHIVES
    ];
    const phase = phaseMods.find((m) => m?.hasTab?.(tab));
    if (phase) {
      container.innerHTML = `<div class="imis-exam-phase-hub" data-hub-tab="${tab}">${phase.render(tab)}</div>`;
      phase.wire(container.querySelector(".imis-exam-phase-hub") || container, tab);
      wireHub(container, mod, engine, () => mountReadableHub(container, mod, options));
      return container;
    }

    const refresh = async () => {
      const rev305Tabs = new Set([
        "outcome-engine",
        "cbc-competency-dashboard",
        "examination-analytics-dashboard",
        "assessment-analytics-dashboard",
        "exam-command-center"
      ]);
      if (global.IMIS_EXAM_ENGINE?.renderRev305Dashboard && rev305Tabs.has(tab)) {
        container.innerHTML = `<div class="imis-exam-rev305-dashboard" data-exam-tab="${escAttr(tab)}"></div>`;
        const slot = container.querySelector(".imis-exam-rev305-dashboard");
        if (tab === "exam-command-center" && global.IMIS_EXAM_COMMAND_CENTER) {
          try {
            const inst = Number(global.dashboardSummaryInstitutionId || global.portalContext?.institution_id || 0);
            const ctx = global.IMIS_EXAM_ACADEMIC_CONTEXT_MODULE?.getContext?.() || {};
            const parts = inst ? [`institution_id=${inst}`] : [];
            ["academic_year", "term", "grade", "stream", "learning_area"].forEach((k) => {
              if (ctx[k]) parts.push(`${k}=${encodeURIComponent(ctx[k])}`);
            });
            const q = parts.length ? `?${parts.join("&")}` : "";
            const res = await apiFetch(`/api/exam-engine/command-center/v2${q}`);
            slot.innerHTML = global.IMIS_EXAM_COMMAND_CENTER.render(res);
            global.IMIS_EXAM_COMMAND_CENTER.wire(slot, { onRefresh: refresh });
          } catch (err) {
            slot.innerHTML = `<div class="ex-d305-error">${esc(err.message)}</div>`;
          }
        } else {
          const dashMap = {
            "outcome-engine": global.IMIS_EXAM_DASHBOARD_ACHIEVEMENT,
            "cbc-competency-dashboard": global.IMIS_EXAM_DASHBOARD_CBC,
            "examination-analytics-dashboard": global.IMIS_EXAM_DASHBOARD_EXAM_ANALYTICS,
            "assessment-analytics-dashboard": global.IMIS_EXAM_DASHBOARD_ASSESSMENT_ANALYTICS
          };
          const D = dashMap[tab];
          if (D?.mount) await D.mount(slot, { onRefresh: refresh });
          else slot.innerHTML = `<p class="small-note">Dashboard not loaded.</p>`;
        }
        wireHub(container.querySelector(".imis-exam-hub") || container, mod, engine, refresh);
        return;
      }
      if (global.IMIS_EXAM_DASHBOARDS?.wireDashboard && isRev300DashboardTab(tab)) {
        const host = document.createElement("div");
        host.className = "imis-exam-rev300-dashboard";
        host.setAttribute("data-exam-tab", tab);
        container.innerHTML = "";
        container.appendChild(host);
        await global.IMIS_EXAM_DASHBOARDS.wireDashboard(host, tab);
        wireHub(container.querySelector(".imis-exam-hub") || container, mod, engine, refresh);
        return;
      }

      const fetches = [fetchCatalogSummary(), fetchDemoPayload(tab, engine)];
      if (DASHBOARD_FOCUS_TABS.has(tab)) fetches.push(fetchDashboardWidgets());
      const results = await Promise.all(fetches);
      const catalog = results[0];
      const demo = results[1];
      const widgetPayload = DASHBOARD_FOCUS_TABS.has(tab) ? results[2] : null;
      const html = buildSubmoduleReadableHtml(mod, demo, catalog, engine, widgetPayload);
      const editorHtml = ["curriculum-management", "strands", "sub-strands", "learning-areas", "curriculum-mapping"].includes(tab)
        ? renderCurriculumEditorPanel(catalog)
        : "";
      container.innerHTML = html + editorHtml;
      wireHub(container.querySelector(".imis-exam-hub") || container, mod, engine, refresh);
    };

    await refresh();
    return container;
  }

  function injectHubIntoWorkspace(workspaceRoot, mod, options = {}) {
    if (!workspaceRoot) return;
    const target = workspaceRoot.querySelector("#examOsMainBody, .imis-exam-os__main, .imis-exam-dedicated");
    const host = target || workspaceRoot;
    const hubSlot = document.createElement("div");
    hubSlot.className = "imis-exam-hub-slot imis-readable-panel";
    hubSlot.setAttribute("data-hub-slot", mod?.examTab || "");
    host.prepend(hubSlot);
    void mountReadableHub(hubSlot, mod, options);
  }

  global.IMIS_EXAM_WORKSPACE_HUB = {
    REV,
    DASHBOARD_FOCUS_TABS,
    EXAM_FOCUS_ORDER,
    ACADEMIC_FOCUS_ORDER,
    EXAM_FOCUS_MAP,
    ACADEMIC_FOCUS_MAP,
    resolveFocusKey,
    buildSubmoduleReadableHtml,
    renderDashboardWidgetCards,
    sanitizeWidgetCards,
    mountReadableHub,
    injectHubIntoWorkspace,
    seedSubmoduleDemo,
    renderReadablePanel
  };
})(typeof window !== "undefined" ? window : globalThis);
