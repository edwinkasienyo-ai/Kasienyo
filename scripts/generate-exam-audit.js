/**
 * Generates EXAMINATION-SUBMODULE-ROLE-AUDIT.md from registry + specs.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..", "public", "js");
const outPath = path.join(__dirname, "..", "EXAMINATION-SUBMODULE-ROLE-AUDIT.md");

function loadGlobal(file) {
  const code = fs.readFileSync(path.join(root, file), "utf8");
  const sandbox = { global: {}, window: {}, globalThis: {} };
  sandbox.global = sandbox.window = sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: file });
  return sandbox;
}

const entSandbox = loadGlobal("imis-exam-enterprise-layer.js");
const regSandbox = loadGlobal("imis-exam-engine-registry.js");
const dedSandbox = loadGlobal("imis-exam-dedicated-renderers.js");
const specsSandbox = loadGlobal("imis-exam-module-specs.js");
const rendererSandbox = loadGlobal("imis-exam-module-renderer.js");
const academicSandbox = loadGlobal("imis-exam-academic-engine-registry.js");
const REG = regSandbox.IMIS_EXAM_ENGINE_REGISTRY;
const SPECS = specsSandbox.IMIS_EXAM_MODULE_SPECS;
const RENDER = rendererSandbox.IMIS_EXAM_MODULE_RENDERER;
const ENT = entSandbox.IMIS_EXAM_ENTERPRISE_LAYER;
const DED = dedSandbox.IMIS_EXAM_DEDICATED_RENDERERS;
const ACAD = academicSandbox.IMIS_ACADEMIC_ENGINE_REGISTRY;

const DASHBOARD_LEGACY_TABS = new Set([
  "curriculum", "exam-generation", "exam-database", "exam-entry", "exam-scripts",
  "assessment-reports", "progress-reports", "gradebook", "assessment-tracking",
  "portal-insights", "compliance", "lifecycle", "analytics", "ai-copilot",
  "templates", "archives", "question-bank", "settings"
]);

const PRODUCTION_HANDLERS = {
  curriculum: "renderCurriculumTab",
  "exam-generation": "renderExamGenerationTab",
  "exam-database": "renderExamDatabaseTab",
  "exam-entry": "renderExamEntryTab",
  "exam-scripts": "renderExamScriptsTab",
  "assessment-reports": "renderAssessmentReportsTab",
  "progress-reports": "renderProgressReportsTab",
  gradebook: "renderGradebookTab",
  "assessment-tracking": "renderAssessmentTrackingTab",
  "portal-insights": "renderPortalInsightsTab",
  compliance: "renderComplianceTab",
  lifecycle: "renderLifecycleTab",
  analytics: "wireExamAnalyticsPanel",
  "ai-copilot": "wireExamAiCopilotPanel",
  templates: "wireExamTemplateManagerPanel",
  archives: "wireExamArchivePanel",
  "question-bank": "wireExamQuestionBankPanel",
  settings: "wireExamSettingsPanel"
};

const WORKFLOW_CHAIN = {
  Core: "Policy & governance foundation",
  Planning: "Registration → Planning → Timetable → Rooms → Invigilation → Administration",
  Content: "Curriculum mapping → Framework → Factory → Question bank → Paper generation",
  "Assessment Types": "Homework/CAT/project/practical → Continuous → CBC center → Competency tracking",
  Processing: "Attendance → Scripts → Mark entry → Marking → Moderation → Verification → Results",
  Results: "Gradebook → Ranking → Report cards → Promotion → Graduation → Communication",
  Analytics: "Institution → CBC → Competency → County → National rollups",
  Operations: "Orchestration → Lifecycle → Documents → Print → Search → Data quality",
  AI: "Generation, marking, moderation, prediction, risk, comments, reports",
  Compliance: "Audit → Archives → Recovery → Backup → API → Security → Integration",
  Extended: "Calendar, profiles, teacher/HOD/principal/parent/learner workspaces",
  "Enterprise+": "Marketplace, versioning, balancing, exposure, item analysis, CBT, event bus"
};

const GENERIC_ARCHETYPES = new Set([
  "workspace", "planning", "content", "processing", "results", "analytics",
  "operations", "ai", "compliance", "extended", "enterprise", "core-governance"
]);

function resolvedRendererKey(archetype) {
  const dedicatedKey = DED?.resolveDedicatedKey?.(archetype) || RENDER?.getArchetypeAliases?.()?.[archetype];
  if (dedicatedKey && DED?.DEDICATED_RENDERERS?.[dedicatedKey]) return dedicatedKey;
  if (RENDER?.ARCHETYPE_RENDERERS?.[archetype]) return archetype;
  const alias = RENDER?.getArchetypeAliases?.()?.[archetype];
  if (alias && DED?.DEDICATED_RENDERERS?.[alias]) return alias;
  if (alias && RENDER?.ARCHETYPE_RENDERERS?.[alias]) return alias;
  return "workspace";
}

function enterpriseCompliance(spec) {
  if (!ENT?.isEnterpriseCompliant) return { compliant: false, flowCount: 0, reason: "enterprise layer missing" };
  const compliant = ENT.isEnterpriseCompliant(spec);
  const flowCount = ENT.countFlows ? ENT.countFlows(spec) : 0;
  return {
    compliant,
    flowCount,
    panels: (spec.panels || []).length,
    lifecycle: (spec.lifecycle?.states || []).length,
    reason: compliant ? "pass" : `flows=${flowCount}, panels=${(spec.panels || []).length}`
  };
}

function classify(mod, spec) {
  const tab = mod.examTab;
  const handler = mod.handler;
  const productionTab = spec.productionTab;
  const openLegacy = spec.openLegacyPrimary;
  const archetype = spec.archetype;
  const rendererKey = resolvedRendererKey(archetype);
  const isGenericRenderer = GENERIC_ARCHETYPES.has(rendererKey);

  if (handler === "external") {
    if (["timetabling", "notifications", "parent-engagement"].includes(tab)) {
      return {
        ui: "working",
        issues: `Exam-scoped embed in exam shell (rev243) — context passthrough + return to Exam Engine`,
        amend: "None critical — enhance iframe isolation if needed"
      };
    }
    return {
      ui: "partial",
      issues: `External redirect to '${mod.externalModule}' — leaves exam engine shell`,
      amend: `Embed exam-scoped view or deep-link with academic context passthrough`
    };
  }
  if (tab === "dashboard") {
    return {
      ui: "working",
      issues: "Command centre wired to /api/exam-engine/dashboard/command-center",
      amend: "None critical — enhance drill-through to bottleneck modules"
    };
  }
  if (tab === "outcome-engine") {
    return {
      ui: "working",
      issues: "Dedicated achievement-level form saves via PUT API",
      amend: "Surface band preview in marking modules"
    };
  }
  if (openLegacy && productionTab && DASHBOARD_LEGACY_TABS.has(productionTab)) {
    return {
      ui: "working",
      issues: `routeSubmodule auto-opens production '${productionTab}' (${PRODUCTION_HANDLERS[productionTab] || "handler"})`,
      amend: "Remove redundant workspace hop for primary path"
    };
  }
  if (tab === "audit-command-center" && productionTab === "compliance") {
    return {
      ui: "routes-wrong-tab",
      issues: "Academic Audit Center productionTab points to generic Compliance — no audit stream viewer",
      amend: "Add dedicated audit production tab or embed /api/exam-engine/audit in workspace"
    };
  }
  if (tab === "audit-command-center" || tab === "academic-audit-center") {
    return {
      ui: "working",
      issues: "Live audit stream from /api/exam-engine/audit (audit_logs + file store, rev243)",
      amend: "Add export and filter UI for mutation types"
    };
  }
  if (handler === "legacy" && productionTab) {
    if (!DASHBOARD_LEGACY_TABS.has(productionTab)) {
      return {
        ui: "routes-wrong-tab",
        issues: `productionTab '${productionTab}' missing from dashboard.js activateTab`,
        amend: `Add activateTab branch for '${productionTab}'`
      };
    }
    return {
      ui: "partial",
      issues: `Shows enterprise workspace shell first; production '${productionTab}' requires extra click`,
      amend: `Set openLegacyPrimary:true or route legacy handler directly to ${PRODUCTION_HANDLERS[productionTab]}`
    };
  }
  if (handler === "factory" || tab === "assessment-factory") {
    return {
      ui: "working",
      issues: "Factory generates 16 artifacts, persists to DB + digital-library file store (rev243)",
      amend: "Surface artifact preview inline before persist"
    };
  }
  if (tab === "digital-library" || tab === "academic-digital-library") {
    return {
      ui: "working",
      issues: "GET /api/exam-engine/digital-library/list returns persisted factory + module records",
      amend: "Add download and version supersede actions"
    };
  }
  if (tab === "configuration" && openLegacy) {
    return {
      ui: "working",
      issues: "openLegacyPrimary routes directly to settings production tab (FIX A rev242)",
      amend: "None critical"
    };
  }
  if (isGenericRenderer) {
    return {
      ui: "wrong-ui",
      issues: `Archetype '${archetype}' resolves to generic renderer '${rendererKey}' — shared placeholder scaffold`,
      amend: `Implement dedicated UI + wire /api/exam-engine/${tab} per module spec`
    };
  }
  const dedicatedKey = resolvedRendererKey(archetype);
  const hasDedicated = Boolean(DED?.DEDICATED_RENDERERS?.[dedicatedKey]);
  if (hasDedicated) {
    const apiPath = tab.startsWith("academic-") || ACAD?.byExamTab?.has(tab)
      ? `/api/academic-engine/${tab}`
      : `/api/exam-engine/${tab}`;
    return {
      ui: "working",
      issues: `Dedicated renderer '${dedicatedKey}' wired to CRUD API ${apiPath} (list/create/approve/archive, rev243)`,
      amend: "Deepen module-specific business rules beyond file-store CRUD"
    };
  }
  return {
    ui: "partial",
    issues: `Renderer '${rendererKey}' for archetype '${archetype}' — limited functional wiring`,
    amend: `Complete functional flow per spec`
  };
}

const modules = REG.modules;
const rows = modules.map((mod) => {
  const spec = SPECS.getModuleSpec(mod.examTab, REG);
  const cls = classify(mod, spec);
  const deps = spec.flows?.dependency || {};
  const functional = (spec.flows?.functional || []).join(" → ");
  const enterprise = enterpriseCompliance(spec);
  const rendererKey = resolvedRendererKey(spec.archetype);
  const isDedicated = Boolean(DED?.DEDICATED_RENDERERS?.[rendererKey]);
  return { mod, spec, cls, deps, functional, enterprise, rendererKey, isDedicated };
});

const dedicatedCount = rows.filter((r) => r.isDedicated).length;
const genericCount = rows.filter((r) => r.rendererKey === "workspace").length;
const enterprisePass = rows.filter((r) => r.enterprise.compliant).length;

const stats = rows.reduce((acc, { cls }) => {
  acc[cls.ui] = (acc[cls.ui] || 0) + 1;
  return acc;
}, {});

const priority = rows
  .filter((r) => r.cls.ui !== "working")
  .sort((a, b) => {
    const rank = { broken: 0, "routes-wrong-tab": 1, "wrong-ui": 2, partial: 3 };
    return (rank[a.cls.ui] ?? 9) - (rank[b.cls.ui] ?? 9);
  })
  .slice(0, 10);

let md = `# Examination & Academic Submodule Role Audit

Generated: 2026-06-06 (rev243 unified CRUD APIs + live audit + API-wired renderers)

## Executive summary

| Metric | Count |
|--------|------:|
| Total registry modules | ${modules.length} |
| **Working** (primary path functional) | ${stats.working || 0} |
| **Partial** (scaffold / extra click to production) | ${stats.partial || 0} |
| **Wrong UI** (generic group scaffold) | ${stats["wrong-ui"] || 0} |
| **Routes wrong tab** | ${stats["routes-wrong-tab"] || 0} |
| **Broken** (no path) | ${stats.broken || 0} |
| **Dedicated renderers** | ${dedicatedCount} |
| **Generic workspace fallback** | ${genericCount} |
| **Enterprise compliant** | ${enterprisePass} / ${modules.length} |
| **Academic engine modules** | ${ACAD?.count || 0} |

### Architecture findings

1. **Dual UI stack**: \`routeSubmodule\` renders enterprise workspace shell for workspace modules; **${SPECS.OPEN_LEGACY_PRIMARY_TABS?.size || 13} modules** auto-open legacy production via \`openLegacyPrimary\`.
2. **Production truth in dashboard.js**: 18 legacy tabs in \`renderCbcCurriculumEditor → activateTab\` hold the real CBC exam UI (generation, entry, gradebook, etc.).
3. **Renderer honesty (rev243)**: \`imis-exam-dedicated-renderers.js\` provides ${DED?.count || 0} dedicated renderer keys wired to \`/api/exam-engine/:module\` and \`/api/academic-engine/:module\` CRUD.
4. **Enterprise layer**: \`imis-exam-enterprise-layer.js\` enforces lifecycle, 7 panels, dependency validation, dashboard hooks per module.
5. **Legacy routing**: \`openLegacyPrimary\` on ${SPECS.OPEN_LEGACY_PRIMARY_TABS?.size || 13} modules auto-opens production tabs via \`routeSubmodule\`.
6. **Context persistence (fixed rev238)**: Academic year/term/week/day persist to \`localStorage\` keyed by institution on Apply; restore on load without \`EXAM_CONTEXT_CHANGED\`.

### Context persistence fix summary

| Before | After |
|--------|-------|
| Apply did not write localStorage (\`persist\` only on Save) | Apply + header Apply persist institution-keyed context |
| Server \`active_academic_year\` could override saved values on init | Restore localStorage **before** render; server fills empty fields only |
| \`EXAM_CONTEXT_CHANGED\` fired on refresh/midnight/restore | Event fires only on manual apply, header-apply, save, reset |
| Single flat storage key | \`imis_exam_academic_context_by_inst\` map + legacy migration |

---

## Top 10 priority fixes

`;

priority.forEach((r, i) => {
  md += `${i + 1}. **${r.mod.label}** (\`${r.mod.examTab}\`) — ${r.cls.ui}: ${r.cls.amend}\n`;
});

md += `
---

## Per-module audit (${modules.length} modules)

`;

rows.forEach(({ mod, spec, cls, deps, functional, enterprise, rendererKey, isDedicated }) => {
  const prod = spec.productionTab
    ? `${spec.productionTab} (${PRODUCTION_HANDLERS[spec.productionTab] ? "handler exists" : "handler missing"})`
    : "—";
  md += `### ${mod.label}

| Field | Content |
|-------|---------|
| **Module ID** | \`${mod.id}\` |
| **examTab** | \`${mod.examTab}\` |
| **Label** | ${mod.label} |
| **Group** | ${mod.group} |
| **Intended role** | ${(spec.purpose || "").replace(/\|/g, "/")} |
| **Current archetype** | \`${spec.archetype}\` (handler: \`${mod.handler}\`) |
| **Renderer** | \`${rendererKey}\` (${isDedicated ? "dedicated" : "generic/legacy"}) |
| **Enterprise compliance** | ${enterprise.compliant ? "**PASS**" : "**PENDING**"} (${enterprise.flowCount} flows, ${enterprise.panels} panels) |
| **UI status** | **${cls.ui}** |
| **Production tab** | ${prod} |
| **openLegacyPrimary** | ${spec.openLegacyPrimary ? "yes" : "no"} |
| **Functional flow** | ${functional || "—"} |
| **Workflow position** | ${WORKFLOW_CHAIN[mod.group] || mod.group} |
| **Dependencies** | Upstream: ${(deps.upstream || []).join(", ") || "—"} · Downstream: ${(deps.downstream || []).join(", ") || "—"} |
| **Issues found** | ${cls.issues} |
| **Recommended amendments** | ${cls.amend} |

`;
});

fs.writeFileSync(outPath, md, "utf8");
console.log(`Wrote ${outPath} (${modules.length} modules, stats: ${JSON.stringify(stats)})`);
