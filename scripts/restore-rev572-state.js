#!/usr/bin/env node
"use strict";
/** Restore Assessment & Academic + asset revs to rev572-v1 / aa-v12 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const AA = path.join(ROOT, "public/js/modules/assessment-academic");

function write(rel, contents) {
  const p = path.join(ROOT, rel.replace(/\//g, path.sep));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, contents, "utf8");
  console.log("wrote", rel);
}

function bumpAaVer(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) bumpAaVer(p);
    else if (/\.(js|css)$/.test(f.name)) {
      let c = fs.readFileSync(p, "utf8");
      const n = c.replace(/aa-v\d+/g, "aa-v12");
      if (n !== c) fs.writeFileSync(p, n);
    }
  }
}

const bridge = `/**
 * IMIS Assessment & Academic — embed legacy Examination & Assessment workflow tabs
 * without navigating away from the AA module (avoids dashboard reload / merit-row storm).
 */
(function (global) {
  "use strict";

  const AA = () => global.IMIS_AA_SHARED;

  function syncInstitutionScope(options = {}) {
    const instId = global.IMIS_AA_INST_SCOPE?.resolveInstId?.(options) || 0;
    if (instId) {
      global.dashboardSummaryInstitutionId = Number(instId);
      global.dashboardInstitutionOverride = Number(instId);
    }
    return instId;
  }

  async function ensureLegacyExamDeps() {
    if (typeof global.stopDashboardAutoRefresh === "function") global.stopDashboardAutoRefresh();
    const loader = global.IMIS_MODULE_LOADER;
    if (loader?.ensureExamScriptsLoaded) await loader.ensureExamScriptsLoaded();
    if (AA()?.ensureCsrfToken) await AA().ensureCsrfToken();
  }

  async function mountLegacyWorkflowTab(container, examTab, options = {}, meta = {}) {
    if (!container) return;
    syncInstitutionScope(options);

    if (!global.IMIS_AA_INST_SCOPE && AA()?.loadScript) {
      await AA().loadScript("/js/modules/assessment-academic/aa-institution-scope.js?v=aa-v12");
    }

    const title = meta.title || examTab;
    const desc = meta.description || "";
    container.innerHTML = \`
      <div class="aa-legacy-workflow-wrap submodule-section-gold">
        \${title ? \`<div class="module-header-card"><h3>\${AA().escapeHtml(title)}</h3>\${desc ? \`<p class="small-note">\${desc}</p>\` : ""}</div>\` : ""}
        <div data-aa-legacy-wf-host class="imis-exam-phase-module aa-legacy-workflow-host"></div>
      </div>\`;

    const host = container.querySelector("[data-aa-legacy-wf-host]");
    host.innerHTML = \`<div class="aa-loading">Loading \${AA().escapeHtml(title)}…</div>\`;

    try {
      await ensureLegacyExamDeps();
      const WF = global.IMIS_EXAM_WORKFLOW;
      if (!WF?.render || !WF?.wire) {
        throw new Error("Exam workflow scripts not available. Hard refresh (Ctrl+Shift+R).");
      }

      WF.stopHeavyExamBackgroundWork?.("aa-legacy-tab-open");

      const tab = String(examTab || "").trim();
      host.innerHTML = WF.render(tab);
      const wireOpts = {
        aaEmbed: true,
        fresh: options.fresh === true,
        modMeritPanel: meta.modMeritPanel || options.modMeritPanel
      };
      await AA().withTimeout(
        Promise.resolve(WF.wire(host, tab, wireOpts)),
        AA().SCOPED_LOAD_TIMEOUT_MS || 90000,
        title
      );
    } catch (err) {
      host.innerHTML = \`<div class="aa-error">\${AA().escapeHtml(err.message || String(err))}</div>\`;
    }
  }

  function createLegacyMount(examTab, meta = {}) {
    return async function mount(container, options = {}) {
      if (!AA()?.loadScript) {
        container.innerHTML = \`<p class="aa-error">AA shared utilities not loaded.</p>\`;
        return;
      }
      return mountLegacyWorkflowTab(container, examTab, options, meta);
    };
  }

  global.IMIS_AA_LEGACY_BRIDGE = {
    mountLegacyWorkflowTab,
    createLegacyMount,
    syncInstitutionScope,
    ensureLegacyExamDeps
  };
})(typeof window !== "undefined" ? window : globalThis);
`;

write("public/js/modules/assessment-academic/aa-legacy-workflow-bridge.js", bridge);

function legacyTab(file, globalKey, sectionId, examTab, title, desc, extra = "") {
  write(
    file,
    `/** ${title} — legacy workflow embed (rev572) */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;

  async function mount(container, options = {}) {
    if (!BRIDGE()?.mountLegacyWorkflowTab) {
      await AA().loadScript("/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=aa-v12");
    }
    return BRIDGE().mountLegacyWorkflowTab(container, "${examTab}", options, {
      title: "${title}",
      description: "${desc}"${extra}
    });
  }

  global.${globalKey} = { mount, sectionId: "${sectionId}" };
})(typeof window !== "undefined" ? window : globalThis);
`
  );
}

legacyTab(
  "public/js/modules/assessment-academic/upcoming-assessments/exam-generation.js",
  "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_GENERATION",
  "exam-generation",
  "exam-generation",
  "Examination Generation",
  "Full CBC examination generation — session, grade, learning area, strands and sub-strands (same as legacy Examination & Assessment)."
);
legacyTab(
  "public/js/modules/assessment-academic/upcoming-assessments/exam-batch-generation.js",
  "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_BATCH_GENERATION",
  "exam-batch-generation",
  "assessment-mapping",
  "Exam Batch Generation",
  "Map learning areas, strands and sub-strands per grade — generates examination batches (legacy Assessment Mapping)."
);
legacyTab(
  "public/js/modules/assessment-academic/upcoming-assessments/examination-planning.js",
  "IMIS_AA_UPCOMING_ASSESSMENTS_EXAMINATION_PLANNING",
  "examination-planning",
  "exam-planning-curriculum",
  "Examination Planning",
  "Curriculum design — learning areas, strands, sub-strands and examination planning (legacy Curriculum Design)."
);
legacyTab(
  "public/js/modules/assessment-academic/upcoming-assessments/in-session-management.js",
  "IMIS_AA_UPCOMING_ASSESSMENTS_IN_SESSION_MANAGEMENT",
  "in-session-management",
  "exam-registration",
  "In-Session Management",
  "Exam session setup, registration windows and learner nominal roll (legacy Session Setup)."
);
legacyTab(
  "public/js/modules/assessment-academic/marks-entry/summative.js",
  "IMIS_AA_MARKS_ENTRY_SUMMATIVE",
  "summative",
  "exam-entry",
  "Marks Entry",
  "Enter marks by batch, grade, stream and learning area — full legacy marks entry with authorization gates."
);
legacyTab(
  "public/js/modules/assessment-academic/marks-entry/formative.js",
  "IMIS_AA_MARKS_ENTRY_FORMATIVE",
  "formative",
  "emergency-marks-entry",
  "Emergency Marks Entry",
  "Emergency marks capture when normal entry windows are closed."
);
legacyTab(
  "public/js/modules/assessment-academic/marks-entry/practical.js",
  "IMIS_AA_MARKS_ENTRY_PRACTICAL",
  "practical",
  "entry-trail",
  "Entry Trail",
  "Audit trail of marks entry and amendments."
);
legacyTab(
  "public/js/modules/assessment-academic/marks-entry/project.js",
  "IMIS_AA_MARKS_ENTRY_PROJECT",
  "project",
  "generate-zonal-script",
  "Generate Zonal Script",
  "Generate zonal examination scripts from entered marks."
);
legacyTab(
  "public/js/modules/assessment-academic/result-processing/moderation.js",
  "IMIS_AA_RESULT_PROCESSING_MODERATION",
  "moderation",
  "moderation",
  "Moderation & Merit Lists",
  "Process moderation, provisional merit, final merit and learner reports (legacy hub)."
);
legacyTab(
  "public/js/modules/assessment-academic/result-processing/provisional-merit-list.js",
  "IMIS_AA_RESULT_PROCESSING_PROVISIONAL_MERIT",
  "provisional-merit-list",
  "merit-list",
  "Provisional Merit List",
  "Official provisional merit list layout with print and export.",
  ',\n      modMeritPanel: "provisional"'
);
legacyTab(
  "public/js/modules/assessment-academic/result-processing/final-merit-list.js",
  "IMIS_AA_RESULT_PROCESSING_FINAL_MERIT",
  "final-merit-list",
  "final-merit-list",
  "Final Merit List",
  "Final moderated merit list for publication.",
  ',\n      modMeritPanel: "final"'
);
legacyTab(
  "public/js/modules/assessment-academic/result-processing/verification.js",
  "IMIS_AA_RESULT_PROCESSING_VERIFICATION",
  "verification",
  "verification",
  "Exam Verification",
  "Verify marks and run moderation processing before merit publication."
);
legacyTab(
  "public/js/modules/assessment-academic/result-processing/approval-centre.js",
  "IMIS_AA_RESULT_PROCESSING_APPROVAL_CENTRE",
  "approval-centre",
  "batch-status",
  "Batch Status",
  "Activate, deactivate and review examination batches."
);
legacyTab(
  "public/js/modules/assessment-academic/reports-centre/learner-report-cards.js",
  "IMIS_AA_REPORTS_CENTRE_LEARNER_REPORT_CARDS",
  "learner-report-cards",
  "learner-result-scripts",
  "Learner Assessment Reports",
  "Individual learner examination scripts and assessment reports.",
  ',\n      modMeritPanel: "learner-reports"'
);

write(
  "public/js/modules/assessment-academic/academic-analytics/ai-insights.js",
  `/** Assessment Intelligence Centre — legacy intelligence dashboard */
(function (global) {
  "use strict";
  const AA = () => global.IMIS_AA_SHARED;
  const BRIDGE = () => global.IMIS_AA_LEGACY_BRIDGE;

  async function mount(container, options = {}) {
    if (!BRIDGE()?.mountLegacyWorkflowTab) {
      await AA().loadScript("/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=aa-v12");
    }
    if (global.IMIS_ASSESSMENT_INTELLIGENCE?.mountCentre) {
      container.innerHTML = \`<div data-aa-aic-host></div>\`;
      return global.IMIS_ASSESSMENT_INTELLIGENCE.mountCentre(container.querySelector("[data-aa-aic-host]"), options);
    }
    return BRIDGE().mountLegacyWorkflowTab(container, "assessment-intelligence-centre", options, {
      title: "Assessment Intelligence Centre",
      description: "Institution-wide assessment intelligence, alerts and analytics."
    });
  }

  global.IMIS_AA_ACADEMIC_ANALYTICS_AI_INSIGHTS = { mount, sectionId: "assessment-intelligence" };
})(typeof window !== "undefined" ? window : globalThis);
`
);

write(
  "public/js/modules/assessment-academic/marks-entry/index.js",
  `/**
 * IMIS Assessment & Academic — marks-entry router
 */
(function (global) {
  "use strict";
  const SECTIONS = [
    {
      id: "summative",
      label: "Marks Entry",
      script: "/js/modules/assessment-academic/marks-entry/summative.js?v=aa-v12",
      globalKey: "IMIS_AA_MARKS_ENTRY_SUMMATIVE"
    },
    {
      id: "formative",
      label: "Emergency Marks Entry",
      script: "/js/modules/assessment-academic/marks-entry/formative.js?v=aa-v12",
      globalKey: "IMIS_AA_MARKS_ENTRY_FORMATIVE"
    },
    {
      id: "practical",
      label: "Entry Trail",
      script: "/js/modules/assessment-academic/marks-entry/practical.js?v=aa-v12",
      globalKey: "IMIS_AA_MARKS_ENTRY_PRACTICAL"
    },
    {
      id: "project",
      label: "Generate Zonal Script",
      script: "/js/modules/assessment-academic/marks-entry/project.js?v=aa-v12",
      globalKey: "IMIS_AA_MARKS_ENTRY_PROJECT"
    },
    {
      id: "bulk-upload",
      label: "Bulk Marks Upload",
      script: "/js/modules/assessment-academic/marks-entry/bulk-upload.js?v=aa-v12",
      globalKey: "IMIS_AA_MARKS_ENTRY_BULK_UPLOAD"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "marks-entry" });
  }
  global.IMIS_AA_MARKS_ENTRY = { mount, moduleId: "marks-entry" };
})(typeof window !== "undefined" ? window : globalThis);
`
);

write(
  "public/js/modules/assessment-academic/upcoming-assessments.js",
  `/**
 * IMIS Assessment & Academic — upcoming-assessments router
 */
(function (global) {
  "use strict";
  const SECTIONS = [
    {
      id: "performance-summary",
      label: "Performance Summary",
      script: "/js/modules/assessment-academic/upcoming-assessments/performance-summary.js?v=aa-v12",
      globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_PERFORMANCE_SUMMARY"
    },
    {
      id: "exam-batch-generation",
      label: "Exam Batch Generation",
      script: "/js/modules/assessment-academic/upcoming-assessments/exam-batch-generation.js?v=aa-v12",
      globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_BATCH_GENERATION"
    },
    {
      id: "examination-planning",
      label: "Examination Planning",
      script: "/js/modules/assessment-academic/upcoming-assessments/examination-planning.js?v=aa-v12",
      globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAMINATION_PLANNING"
    },
    {
      id: "in-session-management",
      label: "In-Session Management",
      script: "/js/modules/assessment-academic/upcoming-assessments/in-session-management.js?v=aa-v12",
      globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_IN_SESSION_MANAGEMENT"
    },
    {
      id: "exam-generation",
      label: "Exam Generation",
      script: "/js/modules/assessment-academic/upcoming-assessments/exam-generation.js?v=aa-v12",
      globalKey: "IMIS_AA_UPCOMING_ASSESSMENTS_EXAM_GENERATION"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "upcoming-assessments" });
  }
  global.IMIS_AA_UPCOMING_ASSESSMENTS = { mount, moduleId: "upcoming-assessments" };
})(typeof window !== "undefined" ? window : globalThis);
`
);

write(
  "public/js/modules/assessment-academic/result-processing/index.js",
  `/**
 * IMIS Assessment & Academic — result-processing router
 */
(function (global) {
  "use strict";
  const SECTIONS = [
    {
      id: "moderation",
      label: "Moderation & Merit Hub",
      script: "/js/modules/assessment-academic/result-processing/moderation.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_MODERATION"
    },
    {
      id: "provisional-merit-list",
      label: "Provisional Merit List",
      script: "/js/modules/assessment-academic/result-processing/provisional-merit-list.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_PROVISIONAL_MERIT"
    },
    {
      id: "final-merit-list",
      label: "Final Merit List",
      script: "/js/modules/assessment-academic/result-processing/final-merit-list.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_FINAL_MERIT"
    },
    {
      id: "verification",
      label: "Exam Verification",
      script: "/js/modules/assessment-academic/result-processing/verification.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_VERIFICATION"
    },
    {
      id: "automatic-grading",
      label: "Automatic Grading",
      script: "/js/modules/assessment-academic/result-processing/automatic-grading.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_AUTOMATIC_GRADING"
    },
    {
      id: "ranking",
      label: "Ranking",
      script: "/js/modules/assessment-academic/result-processing/ranking.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_RANKING"
    },
    {
      id: "subject-analysis",
      label: "Subject Analysis",
      script: "/js/modules/assessment-academic/result-processing/subject-analysis.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_SUBJECT_ANALYSIS"
    },
    {
      id: "stream-analysis",
      label: "Stream Analysis",
      script: "/js/modules/assessment-academic/result-processing/stream-analysis.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_STREAM_ANALYSIS"
    },
    {
      id: "approval-centre",
      label: "Batch Status",
      script: "/js/modules/assessment-academic/result-processing/approval-centre.js?v=aa-v12",
      globalKey: "IMIS_AA_RESULT_PROCESSING_APPROVAL_CENTRE"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "result-processing" });
  }
  global.IMIS_AA_RESULT_PROCESSING = { mount, moduleId: "result-processing" };
})(typeof window !== "undefined" ? window : globalThis);
`
);

write(
  "public/js/modules/assessment-academic/academic-analytics/index.js",
  `/**
 * IMIS Assessment & Academic — academic-analytics router
 */
(function (global) {
  "use strict";
  const SECTIONS = [
    {
      id: "learner-performance",
      label: "Learner Performance Analytics",
      script: "/js/modules/assessment-academic/academic-analytics/learner-performance.js?v=aa-v12",
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_LEARNER_PERFORMANCE"
    },
    {
      id: "teacher-performance",
      label: "Teacher Performance Analytics",
      script: "/js/modules/assessment-academic/academic-analytics/teacher-performance.js?v=aa-v12",
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_TEACHER_PERFORMANCE"
    },
    {
      id: "learning-area",
      label: "Learning Area Analytics",
      script: "/js/modules/assessment-academic/academic-analytics/learning-area.js?v=aa-v12",
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_LEARNING_AREA"
    },
    {
      id: "competency",
      label: "Competency Analytics",
      script: "/js/modules/assessment-academic/academic-analytics/competency.js?v=aa-v12",
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_COMPETENCY"
    },
    {
      id: "trend",
      label: "Trend Analysis",
      script: "/js/modules/assessment-academic/academic-analytics/trend.js?v=aa-v12",
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_TREND"
    },
    {
      id: "ai-insights",
      label: "Assessment Intelligence",
      script: "/js/modules/assessment-academic/academic-analytics/ai-insights.js?v=aa-v12",
      globalKey: "IMIS_AA_ACADEMIC_ANALYTICS_AI_INSIGHTS"
    }
  ];
  function mount(container, options = {}) {
    const HOST = global.IMIS_AA_SUBTAB_HOST;
    if (!HOST?.mountWithSubtabs) {
      container.innerHTML = '<p class="small-note">Sub-tab host not loaded.</p>';
      return;
    }
    return HOST.mountWithSubtabs(container, SECTIONS, { ...options, primaryTab: "academic-analytics" });
  }
  global.IMIS_AA_ACADEMIC_ANALYTICS = { mount, moduleId: "academic-analytics" };
})(typeof window !== "undefined" ? window : globalThis);
`
);

bumpAaVer(AA);

// module-loader core scripts (rev572)
const mlPath = path.join(ROOT, "public/js/module-loader.js");
let ml = fs.readFileSync(mlPath, "utf8");
ml = ml.replace(
  /const ASSESSMENT_ACADEMIC_CORE_SCRIPTS = \[[\s\S]*?\];/,
  `const ASSESSMENT_ACADEMIC_CORE_SCRIPTS = [
    "/js/modules/assessment-academic/aa-shared.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-institution-scope.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-scope-selector.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-scoped-view.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-tab-factory.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-marks-entry-shared.js?v=aa-v12",
    "/js/modules/assessment-academic/aa-subtab-host.js?v=aa-v12",
    "/js/modules/assessment-academic/shell.js?v=aa-v12"
  ];`
);
fs.writeFileSync(mlPath, ml);

// aa-shared timeouts + fetchAuth (rev572)
const sharedPath = path.join(AA, "aa-shared.js");
let shared = fs.readFileSync(sharedPath, "utf8");
shared = shared.replace(/const DEFAULT_TIMEOUT_MS = \d+;/, "const DEFAULT_TIMEOUT_MS = 90000;");
shared = shared.replace(/const SCOPED_LOAD_TIMEOUT_MS = \d+;/, "const SCOPED_LOAD_TIMEOUT_MS = 120000;");
if (!shared.includes("isAaApi")) {
  shared = shared.replace(
    /async function fetchAuth\(url, options = {}, csrfRetry = false\) \{[\s\S]*?\n  async function fetchJson/,
    `async function fetchAuth(url, options = {}, csrfRetry = false) {
    const method = String(options.method || "GET").toUpperCase();
    const timeoutMs = Number(options.timeoutMs ?? (SAFE_METHODS.has(method) ? 60000 : 120000));
    const isAaApi = String(url).includes("/api/assessment-academic/");

    if (typeof global.request === "function" && !isAaApi) {
      const data = await global.request(url, { ...options, timeoutMs });
      if (data == null) throw new Error("Request timed out — retry Apply.");
      return data;
    }

    const headers = authHeaders(options.headers || {});
    if (!SAFE_METHODS.has(method)) {
      const csrf = await ensureCsrfToken();
      if (csrf) headers["X-CSRF-Token"] = csrf;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers,
        signal: controller.signal
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 419 && !csrfRetry) {
        await fetch("/api/csrf-token", { credentials: "same-origin", cache: "no-store" });
        return fetchAuth(url, options, true);
      }
      if (!res.ok) throw new Error(data.error || res.statusText || "Request failed");
      return data;
    } catch (err) {
      if (err?.name === "AbortError") throw new Error(\`Request timed out after \${timeoutMs}ms\`);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchJson`
  );
  shared = shared.replace(
    /async function fetchJson\(url[^)]*\)[^{]*\{[\s\S]*?\n  \}/,
    `async function fetchJson(url, timeoutMs = 60000) {
    return fetchAuth(url, { method: "GET", timeoutMs });
  }`
  );
}
shared = shared.replace(/aa-v\d+/g, "aa-v12");
fs.writeFileSync(sharedPath, shared);

// asset revs
const revFiles = [
  ["public/js/imis-dashboard-asset-rev.js", /var expected = "[^"]+";/, 'var expected = "rev572-v1";'],
  ["public/js/dashboard-v2-shared.js", /const BUILD = '[^']+';/, "const BUILD = 'rev572-v1';"],
  ["public/dashboard.js", /const CLIENT_UI_BUNDLE_ID = "[^"]+";/, 'const CLIENT_UI_BUNDLE_ID = "rev572-v1";']
];
for (const [rel, re, val] of revFiles) {
  const p = path.join(ROOT, rel);
  let c = fs.readFileSync(p, "utf8");
  c = c.replace(re, val);
  fs.writeFileSync(p, c);
}

const dashHtml = path.join(ROOT, "public/dashboard.html");
let html = fs.readFileSync(dashHtml, "utf8");
html = html.replace(/imis-dashboard-asset-rev\.js\?v=[^"]+/, "imis-dashboard-asset-rev.js?v=572-v1");
html = html.replace(/dashboardFooterBuildChip[^>]+>[^<]+</, 'dashboardFooterBuildChip" class="dashboard-footer-build-chip" aria-live="polite" hidden>rev572-v1<');
html = html.replace(/dashboard-loader\.js\?v=[^"]+/, "dashboard-loader.js?v=572-v1");
html = html.replace(/module-loader\.js\?v=[^"]+/, "module-loader.js?v=572-v1");
html = html.replace(/dashboard\.js\?v=[^"]+/, "dashboard.js?v=572-v1");
if (!html.includes("module-loader.js")) {
  html = html.replace(
    /<script src="\/js\/dashboard-loader\.js[^"]*" defer><\/script>/,
    '<script src="/js/module-loader.js?v=572-v1"></script>\n    <script src="/js/dashboard-loader.js?v=572-v1" defer></script>'
  );
}
fs.writeFileSync(dashHtml, html);

console.log("rev572 restore script complete");
