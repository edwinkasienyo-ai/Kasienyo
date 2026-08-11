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

  function scriptPathFromSrc(src) {
    const raw = String(src || "").trim();
    if (!raw) return "";
    try {
      const u = raw.startsWith("http") ? new URL(raw) : new URL(raw, "http://local");
      return u.pathname;
    } catch (_) {
      return raw.split("?")[0];
    }
  }

  function scriptAlreadyInDocument(src) {
    const want = scriptPathFromSrc(src);
    if (!want || typeof document === "undefined") return false;
    const scripts = document.scripts || document.getElementsByTagName("script");
    for (let i = 0; i < scripts.length; i++) {
      const existing = scripts[i].getAttribute("src") || "";
      if (existing && scriptPathFromSrc(existing) === want) return true;
    }
    return false;
  }

  function loadScriptOnce(src) {
    const key = String(src || "").trim();
    if (!key) return Promise.resolve();
    if (_loadedScripts.has(key) || scriptAlreadyInDocument(key)) {
      _loadedScripts.add(key);
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = key.startsWith("/") ? key : `/${key.replace(/^\//, "")}`;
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
    "/js/imis-exam-engine-registry.js?v=752-ea-type-master-v152",
    "/js/imis-exam-academic-engine-registry.js?v=547-v1",
    "/js/imis-exam-domain-primary.js?v=619-final-merit-flow",
    "/js/imis-exam-module-specs.js?v=547-v1",
    "/js/imis-exam-universal-workspace.js?v=547-v1",
    "/js/imis-exam-functional-forms.js?v=547-v1",
    "/js/imis-merit-grade-analytics.js?v=683-analytics-v46-merit-enrollment-serial-audit",
    "/js/vendor/html2pdf.bundle.min.js?v=683-analytics-v31-g1-composite",
    "/js/imis-merit-list-report.js?v=245-ocr-violet-wave6",
    "/js/imis-exam-script-report.js?v=547-v1",
    "/js/imis-exam-workflow-pipeline.js?v=584-aa-amendments",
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
    "/js/imis-exam-nav.js?v=752-ea-type-master-v152",
    "/js/imis-exam-module-renderer.js?v=547-v1",
    "/js/imis-exam-workspace-hub.js?v=619-final-merit-flow",
    "/js/imis-exam-engine.js?v=584-aa-amendments",
    "/js/imis-marks-entry-window-comms.js?v=167"
  ];

  const CHART_SCRIPTS = [
    "/vendor/chart.umd.js?v=547-v1"
  ];

  /** Assessment & Academic module — core shell only; primary tabs lazy-load on select */
  const ASSESSMENT_ACADEMIC_CORE_SCRIPTS = [
    "/js/modules/assessment-academic/aa-shared.js?v=589-exam-dedupe",
    "/js/modules/assessment-academic/aa-institution-scope.js?v=584-aa-amendments",
    "/js/modules/assessment-academic/aa-legacy-workflow-bridge.js?v=584-aa-amendments",
    "/js/modules/assessment-academic/aa-scope-selector.js?v=584-aa-amendments",
    "/js/modules/assessment-academic/aa-scoped-view.js?v=584-aa-amendments",
    "/js/modules/assessment-academic/aa-tab-factory.js?v=584-aa-amendments",
    "/js/modules/assessment-academic/aa-subtab-host.js?v=584-aa-amendments",
    "/js/modules/assessment-academic/shell.js?v=584-aa-amendments"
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
    loadScriptOnce,
    loadScriptsInOrder,
    lazyLoadingEnabled,
    EXAM_SCRIPTS,
    CHART_SCRIPTS,
    ASSESSMENT_ACADEMIC_CORE_SCRIPTS
  };
})();
