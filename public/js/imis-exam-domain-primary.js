/**
 * Domain-primary module list — dedicated pillars replace legacy auto-open (rev253).
 */
(function (global) {
  const REV = "rev301";
  const PRIMARY = new Set();
  const LEGACY_SECONDARY = new Set([
    "curriculum-mapping", "question-bank", "competency-tracking", "exam-scripts",
    "exam-entry", "gradebook", "report-cards", "analytics", "ai-assistant",
    "compliance", "archives", "settings", "configuration"
  ]);

  function registerTabs(tabs) {
    (tabs || []).forEach((t) => PRIMARY.add(t));
  }

  function hydrateFromRegistries() {
    global.IMIS_EXAM_ENGINE_REGISTRY?.modules?.forEach((m) => PRIMARY.add(m.examTab));
    global.IMIS_ACADEMIC_ENGINE_REGISTRY?.modules?.forEach((m) => PRIMARY.add(m.examTab));
  }

  function isDomainPrimary(examTab) {
    return PRIMARY.has(String(examTab || "").trim());
  }

  const WORKFLOW_PIPELINE_TABS = new Set([
    "assessment-mapping", "batch-number-database",
    "exam-timetabling", "exam-ai-auto-timetable", "timetabling-database", "room-seating", "exam-marking-authorization",
    "exam-registration", "exam-learners-registration", "exam-nominal-roll",
    "exam-generation", "exam-malpractice", "exam-entry", "moderation", "emergency-marks-entry", "generate-zonal-script", "generate-zonal-script",
    "verification", "merit-list", "final-merit-list", "subject-analysis", "stream-analysis",
    "transcripts", "report-cards", "gradebook", "ranking", "exam-results-hub", "result-database"
  ]);

  function shouldBlockLegacyAutoOpen(examTab) {
    const tab = String(examTab || "").trim();
    if (WORKFLOW_PIPELINE_TABS.has(tab)) return true;
    const specs = global.IMIS_EXAM_MODULE_SPECS;
    if (specs?.getModuleSpec) {
      const reg = global.IMIS_EXAM_ENGINE_REGISTRY || global.IMIS_ACADEMIC_ENGINE_REGISTRY;
      const spec = specs.getModuleSpec(tab, reg);
      if (spec?.openLegacyPrimary) return false;
    }
    return isDomainPrimary(tab);
  }

  hydrateFromRegistries();

  global.IMIS_EXAM_DOMAIN_PRIMARY = {
    REV,
    PRIMARY,
    LEGACY_SECONDARY,
    registerTabs,
    isDomainPrimary,
    shouldBlockLegacyAutoOpen,
    allowLegacySecondary: (tab) => LEGACY_SECONDARY.has(tab)
  };
})(typeof window !== "undefined" ? window : globalThis);
