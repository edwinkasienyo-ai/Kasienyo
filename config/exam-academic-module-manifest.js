/**
 * IMIS Exam & Academic Module Manifest (rev299).
 * Programmatic export of all exam + academic registry modules.
 */
const fs = require("fs");
const path = require("path");

const REV = "rev299";

const PHASE3_EXAM_TABS = new Set([
  "exam-registration",
  "exam-planning",
  "timetabling",
  "room-seating",
  "invigilation",
  "exam-administration"
]);

const PHASE4_ACADEMIC_TABS = new Set([
  "curriculum-management",
  "learning-areas",
  "strands",
  "sub-strands",
  "competencies",
  "values",
  "pcis",
  "curriculum-coverage"
]);

const PHASE7_ACADEMIC_GROUPS = new Set([
  "Teaching",
  "Academic Operations",
  "Learner Academic Management"
]);

const PRODUCTION_TAB_MAP = {
  "curriculum-mapping": "curriculum",
  "exam-generation": "exam-generation",
  "question-bank": "question-bank",
  "exam-entry": "exam-entry",
  "exam-scripts": "exam-scripts",
  gradebook: "gradebook",
  "report-cards": "assessment-reports",
  "competency-tracking": "assessment-tracking",
  analytics: "analytics",
  "ai-assistant": "ai-copilot",
  compliance: "compliance",
  archives: "archives",
  settings: "settings",
  configuration: "settings"
};

const GROUP_WORKFLOW = {
  Planning: ["Draft", "Scheduled", "Confirmed", "Published", "Archived"],
  Curriculum: ["Draft", "Mapped", "Validated", "Approved", "Published", "Archived"],
  Content: ["Draft", "In Review", "Approved", "Published", "Archived"],
  "Assessment Types": ["Draft", "Active", "Closed", "Archived"],
  Processing: ["Pending", "In Progress", "Validated", "Moderated", "Verified", "Completed"],
  Results: ["Draft", "Calculated", "Reviewed", "Released", "Archived"],
  Analytics: ["Collecting", "Analyzing", "Published", "Archived"],
  AI: ["Idle", "Processing", "Review", "Published", "Archived"],
  Operations: ["Draft", "Active", "Monitoring", "Archived"],
  Compliance: ["Draft", "Compliant", "Exception", "Archived"],
  Extended: ["Draft", "Active", "Monitoring", "Archived"],
  "Enterprise+": ["Draft", "Testing", "Production", "Archived"],
  Core: ["Draft", "Active", "Published", "Archived"],
  Teaching: ["Draft", "Scheduled", "Delivered", "Archived"],
  "Academic Operations": ["Draft", "Active", "Published", "Archived"],
  "Learner Academic Management": ["Draft", "Active", "Reviewed", "Archived"],
  "Academic Analytics": ["Collecting", "Analyzing", "Published", "Archived"],
  "Academic AI": ["Idle", "Processing", "Review", "Published", "Archived"],
  "Academic Governance": ["Draft", "Under Review", "Approved", "Published", "Archived"]
};

const GROUP_OPERATIONS = {
  Planning: [
    { id: "create", label: "Create record", action: "create" },
    { id: "submit", label: "Submit plan", action: "submit" },
    { id: "approve", label: "Approve", action: "approve" },
    { id: "publish", label: "Publish schedule", action: "publish" }
  ],
  Curriculum: [
    { id: "create", label: "Add entry", action: "create" },
    { id: "validate", label: "Validate mapping", action: "validate" },
    { id: "approve", label: "Approve curriculum", action: "approve" },
    { id: "publish", label: "Publish", action: "publish" }
  ],
  Content: [
    { id: "create", label: "Create artifact", action: "create" },
    { id: "submit", label: "Submit for review", action: "submit" },
    { id: "approve", label: "Approve", action: "approve" },
    { id: "publish", label: "Publish", action: "publish" }
  ],
  "Assessment Types": [
    { id: "create", label: "Create assessment", action: "create" },
    { id: "distribute", label: "Distribute", action: "distribute" },
    { id: "close", label: "Close cycle", action: "close" },
    { id: "archive", label: "Archive", action: "archive" }
  ],
  Processing: [
    { id: "create", label: "Create batch", action: "create" },
    { id: "submit", label: "Submit marks", action: "submit" },
    { id: "moderate", label: "Moderate", action: "moderate" },
    { id: "verify", label: "Verify", action: "verify" },
    { id: "process", label: "Process results", action: "process" }
  ],
  Results: [
    { id: "create", label: "Create record", action: "create" },
    { id: "calculate", label: "Calculate", action: "calculate" },
    { id: "review", label: "Review", action: "review" },
    { id: "release", label: "Release", action: "release" },
    { id: "notify", label: "Notify stakeholders", action: "notify" }
  ],
  Analytics: [
    { id: "refresh", label: "Refresh metrics", action: "refresh" },
    { id: "export", label: "Export report", action: "export" },
    { id: "publish", label: "Publish dashboard", action: "publish" }
  ],
  AI: [
    { id: "run", label: "Run analysis", action: "run" },
    { id: "review", label: "Review output", action: "review" },
    { id: "approve", label: "Approve suggestions", action: "approve" },
    { id: "publish", label: "Apply recommendations", action: "publish" }
  ],
  Operations: [
    { id: "create", label: "Create job", action: "create" },
    { id: "execute", label: "Execute", action: "execute" },
    { id: "monitor", label: "Monitor", action: "monitor" },
    { id: "archive", label: "Archive", action: "archive" }
  ],
  Compliance: [
    { id: "scan", label: "Compliance scan", action: "scan" },
    { id: "remediate", label: "Remediate", action: "remediate" },
    { id: "certify", label: "Certify", action: "certify" },
    { id: "archive", label: "Archive", action: "archive" }
  ],
  Extended: [
    { id: "create", label: "Create record", action: "create" },
    { id: "assign", label: "Assign role", action: "assign" },
    { id: "monitor", label: "Monitor", action: "monitor" },
    { id: "escalate", label: "Escalate", action: "escalate" }
  ],
  "Enterprise+": [
    { id: "create", label: "Create config", action: "create" },
    { id: "test", label: "Test", action: "test" },
    { id: "deploy", label: "Deploy", action: "deploy" },
    { id: "rollback", label: "Rollback", action: "rollback" }
  ],
  Core: [
    { id: "create", label: "Create record", action: "create" },
    { id: "save", label: "Save draft", action: "save" },
    { id: "approve", label: "Approve", action: "approve" },
    { id: "publish", label: "Publish", action: "publish" }
  ],
  Teaching: [
    { id: "create", label: "Create plan", action: "create" },
    { id: "schedule", label: "Schedule", action: "schedule" },
    { id: "deliver", label: "Mark delivered", action: "deliver" },
    { id: "archive", label: "Archive", action: "archive" }
  ],
  "Academic Operations": [
    { id: "create", label: "Create record", action: "create" },
    { id: "allocate", label: "Allocate", action: "allocate" },
    { id: "publish", label: "Publish", action: "publish" },
    { id: "archive", label: "Archive", action: "archive" }
  ],
  "Learner Academic Management": [
    { id: "create", label: "Enroll / create", action: "create" },
    { id: "track", label: "Update progress", action: "track" },
    { id: "intervene", label: "Trigger intervention", action: "intervene" },
    { id: "archive", label: "Archive", action: "archive" }
  ],
  "Academic Analytics": [
    { id: "refresh", label: "Refresh metrics", action: "refresh" },
    { id: "export", label: "Export report", action: "export" },
    { id: "publish", label: "Publish", action: "publish" }
  ],
  "Academic AI": [
    { id: "run", label: "Run analysis", action: "run" },
    { id: "review", label: "Review output", action: "review" },
    { id: "approve", label: "Approve", action: "approve" },
    { id: "publish", label: "Apply", action: "publish" }
  ],
  "Academic Governance": [
    { id: "create", label: "Create policy", action: "create" },
    { id: "review", label: "Submit review", action: "review" },
    { id: "approve", label: "Approve", action: "approve" },
    { id: "publish", label: "Publish", action: "publish" }
  ]
};

const DEFAULT_OPERATIONS = [
  { id: "create", label: "Create record", action: "create" },
  { id: "submit", label: "Submit", action: "submit" },
  { id: "approve", label: "Approve", action: "approve" },
  { id: "archive", label: "Archive", action: "archive" }
];

const DEFAULT_WORKFLOW = ["Draft", "Pending Review", "Approved", "Published", "Archived"];

function parseRegistryModules(relativePath) {
  const file = path.join(__dirname, "..", relativePath);
  const text = fs.readFileSync(file, "utf8");
  const arrayMatch = text.match(/const MODULES = \[([\s\S]*?)\n  \];/);
  if (!arrayMatch) return [];
  const body = arrayMatch[1];
  const entries = [];
  const entryRe = /(?:mod\(\{|\{)\s*id:\s*"([^"]+)"[\s\S]*?examTab:\s*"([^"]+)"/g;
  let match;
  while ((match = entryRe.exec(body)) !== null) {
    const block = match[0];
    const pick = (key) => {
      const m = block.match(new RegExp(`${key}:\\s*"([^"]*)"`));
      return m ? m[1] : null;
    };
    const id = match[1];
    const examTab = match[2];
    if (!id || !examTab) continue;
    entries.push({
      id,
      label: pick("label") || examTab,
      examTab,
      group: pick("group") || "Core",
      handler: pick("handler") || "workspace",
      legacyTab: pick("legacyTab"),
      externalModule: pick("externalModule")
    });
  }
  return entries;
}

function resolvePhase(mod, engine) {
  const { examTab, group } = mod;
  if (engine === "exam" && PHASE3_EXAM_TABS.has(examTab)) return 3;
  if (engine === "academic" && PHASE4_ACADEMIC_TABS.has(examTab)) return 4;
  if (engine === "exam" && group === "Processing") return 5;
  if (engine === "exam" && group === "Results") return 6;
  if (engine === "academic" && PHASE7_ACADEMIC_GROUPS.has(group)) return 7;
  if (
    group === "Analytics" ||
    group === "AI" ||
    group === "Academic Analytics" ||
    group === "Academic AI"
  ) {
    return 8;
  }
  if (group === "Compliance" || group === "Academic Governance") return 9;
  return 10;
}

function buildManifestEntry(mod, engine) {
  const group = mod.group || "Core";
  const workflowStates = GROUP_WORKFLOW[group] || DEFAULT_WORKFLOW;
  const operations = GROUP_OPERATIONS[group] || DEFAULT_OPERATIONS;
  const productionTab = PRODUCTION_TAB_MAP[mod.examTab] || null;
  return {
    id: mod.id,
    examTab: mod.examTab,
    label: mod.label,
    group,
    phase: resolvePhase(mod, engine),
    engine,
    handler: mod.handler === "external" ? "external" : "workspace",
    workflowStates,
    operations,
    productionTab,
    externalModule: mod.externalModule || null
  };
}

function buildManifest() {
  const examRaw = parseRegistryModules("public/js/imis-exam-engine-registry.js");
  const academicRaw = parseRegistryModules("public/js/imis-exam-academic-engine-registry.js");
  const exam = examRaw.map((m) => buildManifestEntry(m, "exam"));
  const academic = academicRaw.map((m) => buildManifestEntry(m, "academic"));
  const modules = [...exam, ...academic];
  const byExamTab = Object.fromEntries(modules.map((m) => [m.examTab, m]));
  const byPhase = {};
  modules.forEach((m) => {
    if (!byPhase[m.phase]) byPhase[m.phase] = [];
    byPhase[m.phase].push(m.examTab);
  });
  return {
    rev: REV,
    generated_at: new Date().toISOString(),
    counts: { exam: exam.length, academic: academic.length, total: modules.length },
    modules,
    byExamTab,
    byPhase,
    examTabs: exam.map((m) => m.examTab),
    academicTabs: academic.map((m) => m.examTab)
  };
}

const MANIFEST = buildManifest();

module.exports = {
  REV,
  MANIFEST,
  buildManifest,
  resolvePhase,
  GROUP_WORKFLOW,
  GROUP_OPERATIONS,
  PRODUCTION_TAB_MAP
};
