/**
 * All exam/academic modules use dedicated domain pillar workspaces as primary UI (rev253).
 * Legacy production tabs are secondary (toolbar link only).
 */
const { MANIFEST } = require("./exam-academic-module-manifest");

const DOMAIN_PRIMARY_MODULES = new Set(MANIFEST.modules.map((m) => m.examTab));

/** Phase-2 modules that previously used openLegacyPrimary — now domain-primary. */
const LEGACY_SECONDARY_ONLY = new Set([
  "curriculum-mapping", "question-bank", "competency-tracking", "exam-scripts",
  "exam-entry", "gradebook", "report-cards", "analytics", "ai-assistant",
  "compliance", "archives", "settings", "configuration"
]);

function isDomainPrimary(examTab) {
  return DOMAIN_PRIMARY_MODULES.has(String(examTab || "").trim());
}

function allowLegacySecondary(examTab) {
  return LEGACY_SECONDARY_ONLY.has(String(examTab || "").trim());
}

module.exports = {
  DOMAIN_PRIMARY_MODULES,
  LEGACY_SECONDARY_ONLY,
  isDomainPrimary,
  allowLegacySecondary
};
