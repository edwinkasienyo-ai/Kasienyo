const fs = require("fs");
const path = require("path");
const { loadOrBuildCatalog } = require("../src/services/cbcCurriculumCatalogService");
const { MANIFEST } = require("../config/exam-academic-module-manifest");

const catalog = loadOrBuildCatalog();
const examMods = MANIFEST.modules.filter((m) => m.engine === "exam");
const acadMods = MANIFEST.modules.filter((m) => m.engine === "academic");

const EXAM_FOCUS = {
  core: ["dashboard", "configuration", "outcome-engine", "workflow", "approval-matrix", "settings"],
  plan: ["exam-planning", "exam-registration", "exam-timetabling", "room-seating", "invigilation", "exam-administration"],
  generate: ["assessment-factory", "document-generation", "ai-exam-generator"],
  "upload-entry": ["exam-entry", "marking", "moderation", "verification", "exam-attendance"],
  "exam-generation": ["exam-generation", "digital-exam"],
  "printed-exams": ["print-management", "exam-scripts", "script-security"],
  "exam-session": ["configuration", "assessment-framework"],
  process: ["results-processing"],
  "exam-database": ["operations-center", "enterprise-search", "archives"],
  curriculum: ["curriculum-mapping", "question-bank", "assessment-bank", "marking-scheme"],
  content: examMods.filter((m) => m.group === "Content" || m.group === "Assessment Types").map((m) => m.examTab),
  results: examMods.filter((m) => m.group === "Results").map((m) => m.examTab),
  analytics: examMods.filter((m) => m.group === "Analytics").map((m) => m.examTab),
  operations: examMods.filter((m) => m.group === "Operations").map((m) => m.examTab),
  ai: examMods.filter((m) => m.group === "AI").map((m) => m.examTab),
  compliance: examMods.filter((m) => m.group === "Compliance").map((m) => m.examTab),
  extended: examMods.filter((m) => m.group === "Extended").map((m) => m.examTab),
  enterprise: examMods.filter((m) => m.group === "Enterprise+").map((m) => m.examTab)
};

const ACAD_FOCUS = {
  "curriculum-editor": acadMods.filter((m) => m.group === "Curriculum").map((m) => m.examTab),
  teaching: acadMods.filter((m) => m.group === "Teaching").map((m) => m.examTab),
  operations: acadMods.filter((m) => m.group === "Academic Operations").map((m) => m.examTab),
  learner: acadMods.filter((m) => m.group === "Learner Academic Management").map((m) => m.examTab),
  analytics: acadMods.filter((m) => m.group === "Academic Analytics").map((m) => m.examTab),
  ai: acadMods.filter((m) => m.group === "Academic AI").map((m) => m.examTab),
  governance: acadMods.filter((m) => m.group === "Academic Governance").map((m) => m.examTab)
};

function listMods(tabs, allMods) {
  return tabs
    .map((t) => allMods.find((m) => m.examTab === t))
    .filter(Boolean)
    .map((m) => `- ${m.label} (\`${m.examTab}\`)`)
    .join("\n");
}

const lines = [];
lines.push("# EXAM-MODULE-MANIFEST");
lines.push("");
lines.push(`Generated: ${new Date().toISOString()}`);
lines.push("Revision: rev297");
lines.push("");
lines.push("## Curriculum catalog (KICD-aligned CBC Kenya)");
lines.push("");
lines.push("| Metric | Count |");
lines.push("|--------|------:|");
lines.push(`| Learning areas | ${catalog.counts.learning_areas} |`);
lines.push(`| Strands | ${catalog.counts.strands} |`);
lines.push(`| Sub-strands / entries | ${catalog.counts.sub_strands} |`);
lines.push(`| CBC levels | ${catalog.counts.levels} |`);
lines.push("");
lines.push("### All learning areas");
lines.push("");
catalog.learning_areas.forEach((a) => lines.push(`- ${a}`));
lines.push("");
lines.push("## Submodule wiring");
lines.push("");
lines.push("| Engine | Submodules | Demo seed endpoint |");
lines.push("|--------|----------:|-------------------|");
lines.push(`| Examination & Assessment (\`system-cbc-editor\`) | ${MANIFEST.counts.exam} | \`POST /api/exam-engine/demo-data\` |`);
lines.push(`| Academic Engine (\`system-academic-engine\`) | ${MANIFEST.counts.academic} | \`POST /api/exam-engine/demo-data\` |`);
lines.push(`| **Total** | **${MANIFEST.counts.total}** | \`POST /api/exam-engine/demo-data/seed-all\` |`);
lines.push("");
lines.push("## Focus groups — Examination & Assessment");
lines.push("");
Object.entries(EXAM_FOCUS).forEach(([focus, tabs]) => {
  const listed = listMods(tabs, examMods);
  if (!listed) return;
  lines.push(`### ${focus}`);
  lines.push(listed);
  lines.push("");
});
lines.push("## Focus groups — Academic Engine");
lines.push("");
Object.entries(ACAD_FOCUS).forEach(([focus, tabs]) => {
  const listed = listMods(tabs, acadMods);
  if (!listed) return;
  lines.push(`### ${focus}`);
  lines.push(listed);
  lines.push("");
});
lines.push("## Demo record counts");
lines.push("");
lines.push(`- Per submodule: **1** readable Published demo record (via Load demo data button)`);
lines.push(`- Batch seed-all: **${MANIFEST.counts.total}** records across all submodules`);
lines.push(`- Curriculum catalog seed: **${catalog.counts.sub_strands}** mapping + curriculum entries`);
lines.push("");
lines.push("## API endpoints");
lines.push("");
lines.push("- `GET /api/cbc/curriculum/catalog` — full KICD-aligned curriculum");
lines.push("- `GET /api/cbc/curriculum/catalog/summary` — counts and learning areas");
lines.push("- `POST /api/cbc/curriculum/catalog/seed` — seed institution mappings + entries");
lines.push("- `POST /api/exam-engine/demo-data` — seed single submodule");
lines.push("- `POST /api/exam-engine/demo-data/seed-all` — seed all submodules");
lines.push("- `GET /api/exam-engine/demo-data/preview` — readable demo preview");
lines.push("- `POST /api/academic/exams/allocate-serials` — QR + serial per learner");
lines.push("- `POST /api/academic/exams/auto-generate` — exam generation (existing, preserved)");
lines.push("");
lines.push("## Assets reused");
lines.push("");
lines.push("- `QuestionBank/Pre-Technical-Studies/` — strand structure");
lines.push("- `src/config/cbcLibrary.js` — Social Studies + Pre-Technical JSS");
lines.push("- `public/js/imis-exam-*.js` — workspace hub, engine, registries");
lines.push("- Legacy production tabs preserved: exam-generation, exam-entry, exam-database, gradebook");
lines.push("");
lines.push("## Catalog data file");
lines.push("");
lines.push("`data/kicd-cbc-curriculum-catalog.json`");

const outPath = path.join(__dirname, "..", "EXAM-MODULE-MANIFEST.md");
fs.writeFileSync(outPath, lines.join("\n"), "utf8");
console.log("Wrote", outPath);
console.log("Catalog counts:", catalog.counts);
