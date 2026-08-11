/**
 * IMIS module lazy-loader — Phase 1 (exam stack + Chart.js).
 * Rollback: ?lazy=0 URL or localStorage.setItem('IMIS_LAZY_MODULES','0')
 */
(function () {
  "use strict";

  const root = (function () {
    try {
      if (typeof window !== "undefined" && window.location) return window;
    } catch (_) {
      /* continue */
    }
    return typeof globalThis !== "undefined" ? globalThis : {};
  })();

  const _loadedScripts = new Set();

  function normalizeScriptSrc(src) {
    const raw = String(src || "").trim();
    if (!raw) return "";
    try {
      const base =
        typeof window !== "undefined" && window.location && window.location.origin
          ? window.location.origin
          : "http://local";
      const u = raw.startsWith("http") ? new URL(raw) : new URL(raw, base);
      return u.pathname + (u.search || "");
    } catch (_) {
      return raw;
    }
  }

  function scriptAlreadyInDocument(src) {
    const want = normalizeScriptSrc(src);
    if (!want || typeof document === "undefined") return false;
    const scripts = document.scripts || document.getElementsByTagName("script");
    for (let i = 0; i < scripts.length; i++) {
      const lazy = scripts[i].dataset?.imisLazySrc || "";
      const existing = scripts[i].getAttribute("src") || "";
      if (lazy && normalizeScriptSrc(lazy) === want) return true;
      if (existing && normalizeScriptSrc(existing) === want) return true;
    }
    return false;
  }

  function scriptPathname(src) {
    const key = normalizeScriptSrc(src);
    return key.split("?")[0] || key;
  }

  function purgeStaleScriptVariants(src) {
    const want = normalizeScriptSrc(src);
    if (!want || typeof document === "undefined") return;
    const path = scriptPathname(want);
    const scripts = document.scripts || document.getElementsByTagName("script");
    for (let i = scripts.length - 1; i >= 0; i--) {
      const node = scripts[i];
      const lazy = node.dataset?.imisLazySrc || "";
      const existing = node.getAttribute("src") || "";
      const candidate = lazy || existing;
      if (!candidate) continue;
      const norm = normalizeScriptSrc(candidate);
      if (scriptPathname(norm) !== path) continue;
      if (norm === want) continue;
      try {
        node.remove();
      } catch (_) {
        /* ignore */
      }
      _loadedScripts.delete(norm);
    }
  }

  function loadScriptOnce(src) {
    const key = normalizeScriptSrc(src);
    if (!key) return Promise.resolve();
    purgeStaleScriptVariants(src);
    if (_loadedScripts.has(key) || scriptAlreadyInDocument(key)) {
      _loadedScripts.add(key);
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = String(src || "").trim().startsWith("/") ? String(src).trim() : `/${String(src).trim().replace(/^\//, "")}`;
      s.dataset.imisLazySrc = key;
      s.onload = () => {
        _loadedScripts.add(key);
        resolve();
      };
      s.onerror = () => reject(new Error(`Failed to load ${key}`));
      document.head.appendChild(s);
    });
  }

  async function loadScriptsInOrder(srcList) {
    for (const src of srcList) {
      await loadScriptOnce(src);
    }
  }

  function ensureExamV2Flag() {
    if (typeof root.IMIS_EXAM_V2 !== "undefined") return;
    try {
      if (/[?&]exam_v2=0/i.test(root.location.search)) {
        root.IMIS_EXAM_V2 = false;
        return;
      }
      if (/[?&]exam_v2=1/i.test(root.location.search)) {
        root.IMIS_EXAM_V2 = true;
        return;
      }
      root.IMIS_EXAM_V2 = root.localStorage.getItem("imis_exam_v2") !== "0";
    } catch (_) {
      root.IMIS_EXAM_V2 = true;
    }
  }

  /** dashboard.html script order — do not reorder (IIFE global dependencies). */
  const EXAM_SCRIPTS = [
    "/js/imis-exam-engine-boundary.js?v=547-v1",
    "/js/imis-exam-academic-context.js?v=547-v1",
    "/js/imis-exam-module-foundation.js?v=547-v1",
    "/js/imis-exam-event-bus.js?v=547-v1",
    "/js/imis-exam-layout-kit.js?v=547-v1",
    "/js/imis-exam-charts.js?v=547-v1",
    "/js/imis-exam-curriculum-meta.js?v=547-v1",
    "/js/imis-exam-foundation-workspaces.js?v=547-v1",
    "/js/imis-exam-workspace-loader.js?v=547-v1",
    "/js/imis-exam-workspace-registry.js?v=547-v1",
    "/js/imis-exam-enterprise-layer.js?v=547-v1",
    "/js/imis-exam-dedicated-renderers.js?v=547-v1",
    "/js/imis-exam-workspace-catalog.js?v=547-v1",
    "/js/imis-exam-workspace-shell.js?v=547-v1",
    "/js/imis-exam-engine-registry.js?v=601-aa-full-sync",
    "/js/imis-exam-academic-engine-registry.js?v=547-v1",
    "/js/imis-exam-domain-primary.js?v=619-final-merit-flow",
    "/js/imis-exam-module-specs.js?v=547-v1",
    "/js/imis-exam-universal-workspace.js?v=547-v1",
    "/js/imis-exam-functional-forms.js?v=547-v1",
    "/js/imis-merit-grade-analytics.js?v=683-analytics-v46-merit-enrollment-serial-audit",
    "/js/vendor/html2pdf.bundle.min.js?v=683-analytics-v31-g1-composite",
    "/js/imis-merit-list-report.js?v=245-ocr-violet-wave6",
    "/js/imis-exam-script-report.js?v=547-v1",
    "/js/imis-exam-workflow-pipeline.js?v=601-aa-full-sync",
    "/js/imis-exam-ocr-upload.js?v=245-ocr-violet-wave6",
    "/js/imis-exam-planning-curriculum.js?v=547-v1",
    "/js/imis-exam-planning-curriculum-database.js?v=547-v1",
    "/js/imis-exam-planning.js?v=547-v1",
    "/js/imis-exam-registration.js?v=547-v1",
    "/js/imis-exam-creation-hub.js?v=547-v1",
    "/js/imis-exam-creation-extended.js?v=547-v1",
    "/js/imis-exam-marking.js?v=547-v1",
    "/js/imis-exam-results.js?v=619-final-merit-flow",
    "/js/imis-exam-cbc.js?v=547-v1",
    "/js/imis-exam-analytics.js?v=547-v1",
    "/js/imis-exam-ai.js?v=547-v1",
    "/js/imis-exam-comm.js?v=547-v1",
    "/js/imis-exam-archives.js?v=547-v1",
    "/js/imis-exam-dashboards.js?v=547-v1",
    "/js/imis-exam-command-center.js?v=547-v1",
    "/js/imis-exam-dashboard-achievement.js?v=547-v1",
    "/js/imis-exam-dashboard-cbc.js?v=547-v1",
    "/js/imis-exam-dashboard-exam-analytics.js?v=547-v1",
    "/js/imis-exam-dashboard-assessment-analytics.js?v=547-v1",
    "/js/imis-exam-nav.js?v=601-aa-full-sync",
    "/js/imis-exam-module-renderer.js?v=547-v1",
    "/js/imis-exam-workspace-hub.js?v=601-aa-full-sync",
    "/js/imis-exam-engine.js?v=584-aa-amendments",
    "/js/imis-marks-entry-window-comms.js?v=167"
  ];

  const CHART_SCRIPTS = [
    "/vendor/chart.umd.js?v=547-v1"
  ];

  /** Non-boot hubs — load in background after dashboard shell opens (rev632 fast boot). */
  const HUB_REV = "632-dash-gov-security";
  const DEFERRED_DASHBOARD_HUB_SCRIPTS = [
    "/vendor/jsQR.js",
    "/modules/teacher-professional/workspace.js",
    "/modules/shared/enterprise-actions.js",
    "/modules/template-engine/document-security.js",
    "/modules/template-engine/template-preview.js",
    "/modules/template-engine/template-generator.js",
    "/modules/template-engine/template-engine.js",
    "/js/imis-nav-compact.js",
    "/js/imis-polling-guard.js",
    "/js/imis-dashboard-themes.js",
    "/js/imis-exam-academic-context.js",
    "/js/imis-phase2-monitor.js",
    "/js/imis-header-utilities.js",
    "/js/imis-phase6-platform-services.js",
    "/js/imis-extensions.js",
    "/js/imis-exam-v2-flag.js",
    "/js/imis-biometric-camera.js",
    "/js/imis-biometric-enrollment.js",
    "/js/imis-biometric-attendance.js",
    "/imis-biometric.js",
    "/js/imis-admission-documents.js",
    "/js/imis-admission-ext.js",
    "/js/imis-admission-application-process-hub.js",
    "/js/imis-global-search.js",
    "/js/imis-module-gap-hub.js",
    "/js/imis-standalone-hub-shared.js",
    "/js/imis-vacancies-hub.js",
    "/js/imis-institution-letterhead.js",
    "/js/imis-institution-profile.js",
    "/js/imis-leave-recovery-hub.js",
    "/js/imis-library-hub.js",
    "/js/imis-laboratory-shared.js",
    "/js/imis-laboratory-hub.js",
    "/js/imis-duty-devotion-panel.js",
    "/js/imis-ict-hub.js",
    "/js/imis-hostel-hub.js",
    "/js/imis-transport-hub.js",
    "/js/imis-users-profile-hub.js",
    "/js/imis-parent-management-hub.js",
    "/js/imis-professional-documents-shared.js",
    "/js/imis-professional-documents-hub.js",
    "/js/imis-resource-catalog-embed.js",
    "/js/imis-assignments-hub.js",
    "/js/imis-lesson-reminder-panel.js",
    "/js/imis-national-communication-shared.js",
    "/js/imis-moe-communication-hub.js",
    "/js/imis-tsc-communication-hub.js",
    "/js/imis-resource-store-admin.js",
    "/js/imis-pre-cleanup-module-restore.js",
    "/js/imis-header-amendments-rev414.js",
    "/modules/template-management/hub.js",
    "/modules/content-management/hub.js",
    "/modules/misconduct/hub.js",
    "/modules/control-centre/requests-hub.js",
    "/pwa-register.js",
    "/js/imis-install-app.js",
    "/js/imis-no-demo.js",
    "/js/imis-institution-command-center.js",
    "/js/imis-comms-center.js",
    "/js/imis-enterprise-communication.js",
    "/js/imis-assessment-intelligence-centre.js"
  ].map((p) => (p.includes("?") ? p : `${p}?v=${HUB_REV}`));

  let deferredHubsLoaded = false;
  let deferredHubsInflight = null;

  async function ensureDeferredDashboardHubsLoaded() {
    if (deferredHubsLoaded) return;
    if (deferredHubsInflight) return deferredHubsInflight;
    deferredHubsInflight = loadScriptsInOrder(DEFERRED_DASHBOARD_HUB_SCRIPTS)
      .then(() => {
        deferredHubsLoaded = true;
      })
      .finally(() => {
        deferredHubsInflight = null;
      });
    return deferredHubsInflight;
  }

  function kickDeferredDashboardHubs() {
    const run = () => {
      void ensureDeferredDashboardHubsLoaded();
    };
    if (typeof root.requestIdleCallback === "function") {
      root.requestIdleCallback(run, { timeout: 2500 });
    } else {
      root.setTimeout(run, 400);
    }
  }

  /** Assessment & Academic module — core shell only; primary tabs lazy-load on select */
  const AA_REV = "618-aa-qbank-consolidate";
  const ASSESSMENT_ACADEMIC_CORE_SCRIPTS = [
    `/js/modules/assessment-academic/aa-rev.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-shared.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-institution-scope.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-scope-selector.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-scoped-view.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-tab-factory.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/aa-subtab-host.js?v=${AA_REV}`,
    `/js/modules/assessment-academic/shell.js?v=${AA_REV}`
  ];

  let examScriptsLoaded = false;
  let chartScriptsLoaded = false;
  let assessmentAcademicCoreLoaded = false;
  let examScriptsInflight = null;
  let chartScriptsInflight = null;
  let assessmentAcademicInflight = null;

  function lazyLoadingEnabled() {
    const w = typeof window !== "undefined" ? window : root;
    try {
      const search = w.location && w.location.search ? w.location.search : "";
      if (/[?&]lazy=0(?:&|$)/i.test(search)) return false;
      if (typeof URLSearchParams !== "undefined") {
        const params = new URLSearchParams(search);
        if (params.get("lazy") === "0") return false;
      }
    } catch (_) {
      /* continue */
    }
    try {
      if (w.localStorage && w.localStorage.getItem("IMIS_LAZY_MODULES") === "0") return false;
    } catch (_) {
      /* continue */
    }
    return true;
  }

  async function ensureExamScriptsLoaded() {
    if (examScriptsLoaded) return;
    if (examScriptsInflight) return examScriptsInflight;
    examScriptsInflight = (async () => {
      ensureExamV2Flag();
      await loadScriptsInOrder(EXAM_SCRIPTS);
      examScriptsLoaded = true;
    })();
    try {
      await examScriptsInflight;
    } finally {
      examScriptsInflight = null;
    }
  }

  async function ensureAssessmentAcademicCoreLoaded() {
    if (assessmentAcademicCoreLoaded) return;
    if (assessmentAcademicInflight) return assessmentAcademicInflight;
    assessmentAcademicInflight = (async () => {
      await loadScriptsInOrder(ASSESSMENT_ACADEMIC_CORE_SCRIPTS);
      assessmentAcademicCoreLoaded = true;
    })();
    try {
      await assessmentAcademicInflight;
    } finally {
      assessmentAcademicInflight = null;
    }
  }

  async function ensureChartScriptsLoaded() {
    if (chartScriptsLoaded) return;
    if (chartScriptsInflight) return chartScriptsInflight;
    chartScriptsInflight = (async () => {
      await loadScriptsInOrder(CHART_SCRIPTS);
      chartScriptsLoaded = true;
      if (typeof root.IMIS_CHARTS !== "undefined" && typeof root.Chart !== "undefined") {
        try {
          root.Chart.defaults.font.family = "'Rajdhani', 'Inter', sans-serif";
        } catch (_) { /* optional */ }
      }
    })();
    try {
      await chartScriptsInflight;
    } finally {
      chartScriptsInflight = null;
    }
  }

  if (lazyLoadingEnabled()) {
    root.addEventListener("DOMContentLoaded", () => kickDeferredDashboardHubs(), { once: true });
  }

  if (!lazyLoadingEnabled()) {
    root.addEventListener("DOMContentLoaded", () => {
      void ensureExamV2Flag();
      void loadScriptsInOrder(EXAM_SCRIPTS).then(() => {
        examScriptsLoaded = true;
      });
      void loadScriptsInOrder(CHART_SCRIPTS).then(() => {
        chartScriptsLoaded = true;
      });
    });
  }

  root.IMIS_MODULE_LOADER = {
    ensureExamScriptsLoaded,
    ensureChartScriptsLoaded,
    ensureAssessmentAcademicCoreLoaded,
    ensureDeferredDashboardHubsLoaded,
    kickDeferredDashboardHubs,
    loadScriptOnce,
    loadScriptsInOrder,
    lazyLoadingEnabled,
    EXAM_SCRIPTS,
    CHART_SCRIPTS,
    ASSESSMENT_ACADEMIC_CORE_SCRIPTS,
    DEFERRED_DASHBOARD_HUB_SCRIPTS
  };
})();
