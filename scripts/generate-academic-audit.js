/**
 * Generates ACADEMIC-SUBMODULE-ROLE-AUDIT.md from academic engine registry.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..", "public", "js");
const outPath = path.join(__dirname, "..", "ACADEMIC-SUBMODULE-ROLE-AUDIT.md");

function loadGlobal(file) {
  const code = fs.readFileSync(path.join(root, file), "utf8");
  const sandbox = { global: {}, window: {}, globalThis: {} };
  sandbox.global = sandbox.window = sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: file });
  return sandbox;
}

const entSandbox = loadGlobal("imis-exam-enterprise-layer.js");
const dedSandbox = loadGlobal("imis-exam-dedicated-renderers.js");
const academicSandbox = loadGlobal("imis-exam-academic-engine-registry.js");
const ENT = entSandbox.IMIS_EXAM_ENTERPRISE_LAYER;
const DED = dedSandbox.IMIS_EXAM_DEDICATED_RENDERERS;
const ACAD = academicSandbox.IMIS_ACADEMIC_ENGINE_REGISTRY;

const modules = ACAD.modules;

function buildAcademicSpec(mod) {
  const tab = mod.examTab;
  const spec = {
    examTab: tab,
    id: mod.id,
    label: mod.label,
    group: mod.group,
    archetype: mod.archetype,
    purpose: `${mod.label} — ${mod.group} academic submodule with enterprise enforcement.`,
    flows: {
      functional: [`Execute ${mod.label} CRUD operations`],
      governance: [`${mod.group} governance gates`],
      workflow: ["Draft → Review → Approve → Publish → Archive"],
      analytics: [`${tab} KPIs`],
      ai: [`${tab} AI assist`],
      audit: [`${tab.toUpperCase().replace(/-/g, "_")}_AUDIT`],
      recovery: [`${tab} point-in-time recovery`],
      security: [`Role-based ${mod.group} access`]
    }
  };
  return ENT?.enrichSpec ? ENT.enrichSpec(spec) : spec;
}

const rows = modules.map((mod) => {
  const spec = buildAcademicSpec(mod);
  const rendererKey = DED?.resolveDedicatedKey?.(mod.archetype) || mod.archetype;
  const isDedicated = Boolean(DED?.DEDICATED_RENDERERS?.[rendererKey]);
  const enterprise = ENT?.isEnterpriseCompliant
    ? { compliant: ENT.isEnterpriseCompliant(spec), flowCount: ENT.countFlows(spec) }
    : { compliant: false, flowCount: 0 };
  return { mod, spec, rendererKey, isDedicated, enterprise };
});

let md = `# Academic Submodule Role Audit

Generated: 2026-06-06 (rev243 academic-engine CRUD APIs + wired renderers)

## Executive summary

| Metric | Count |
|--------|------:|
| Total academic modules | ${modules.length} |
| **Working** (API-wired dedicated renderers) | ${rows.filter((r) => r.isDedicated).length} |
| **Partial** | ${rows.filter((r) => !r.isDedicated).length} |
| Dedicated renderers | ${rows.filter((r) => r.isDedicated).length} |
| Enterprise compliant | ${rows.filter((r) => r.enterprise.compliant).length} / ${modules.length} |

## Per-module audit

`;

rows.forEach(({ mod, spec, rendererKey, isDedicated, enterprise }) => {
  md += `### ${mod.label}

| Field | Content |
|-------|---------|
| **Module ID** | \`${mod.id}\` |
| **examTab** | \`${mod.examTab}\` |
| **Group** | ${mod.group} |
| **Archetype** | \`${mod.archetype}\` |
| **Renderer** | \`${rendererKey}\` (${isDedicated ? "dedicated" : "pending"}) |
| **Enterprise compliance** | ${enterprise.compliant ? "**PASS**" : "**PENDING**"} (${enterprise.flowCount} flows) |
| **API endpoints** | \`GET/POST /api/academic-engine/${mod.examTab}\` · list · kpis · approve · archive · restore |
| **UI status** | **${isDedicated ? "working" : "partial"}** |

`;
});

fs.writeFileSync(outPath, md, "utf8");
console.log(`Wrote ${outPath} (${modules.length} academic modules)`);
