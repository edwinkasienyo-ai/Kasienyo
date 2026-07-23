#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "docs", "examination-module");
const BUNDLE = "rev232-exam-workflow-governance";
const DATE = new Date().toISOString().slice(0, 10);

const GROUP_ORDER = [
  "Core",
  "Planning",
  "Content",
  "Assessment Types",
  "Processing",
  "Results",
  "Analytics",
  "AI",
  "Compliance",
  "Extended",
  "Enterprise+"
];

const MODULES = [
  { id: "exam-dashboard", label: "Dashboard", group: "Core", handler: "workspace", status: "Live KPIs + overview API" },
  { id: "exam-configuration", label: "Examination Configuration", group: "Core", handler: "workspace", status: "Shell + institution policy" },
  { id: "exam-curriculum-mapping", label: "Curriculum Mapping", group: "Core", handler: "legacy", status: "Production CBC editor" },
  { id: "exam-assessment-framework", label: "Assessment Framework", group: "Core", handler: "workspace", status: "Shell" },
  { id: "exam-assessment-factory", label: "Assessment Factory", group: "Content", handler: "factory", status: "Live — persists to academic_exams / teacher_resources" },
  { id: "exam-registration", label: "Examination Registration", group: "Planning", handler: "workspace", status: "Shell" },
  { id: "exam-planning", label: "Examination Planning", group: "Planning", handler: "workspace", status: "Shell" },
  { id: "exam-timetabling", label: "Timetabling Center", group: "Planning", handler: "external", status: "Links to timetable hub" },
  { id: "exam-room-seating", label: "Room & Seating Management", group: "Planning", handler: "workspace", status: "Shell" },
  { id: "exam-invigilation", label: "Invigilation Management", group: "Planning", handler: "workspace", status: "Shell" },
  { id: "exam-generation", label: "Examination Generation", group: "Content", handler: "legacy", status: "Production 11-step wizard" },
  { id: "exam-question-bank", label: "Question Bank", group: "Content", handler: "legacy", status: "Production question bank" },
  { id: "exam-assessment-bank", label: "Assessment Bank", group: "Content", handler: "workspace", status: "Shell" },
  { id: "exam-marking-scheme", label: "Marking Scheme Center", group: "Content", handler: "workspace", status: "Shell" },
  { id: "exam-teacher-notes", label: "Teacher Notes Center", group: "Content", handler: "workspace", status: "Shell" },
  { id: "exam-learner-notes", label: "Learner Notes Center", group: "Content", handler: "workspace", status: "Shell" },
  { id: "exam-reference-materials", label: "Reference Materials Center", group: "Content", handler: "workspace", status: "Shell" },
  { id: "exam-digital-library", label: "Digital Content Library", group: "Content", handler: "workspace", status: "Shell" },
  { id: "exam-homework", label: "Homework Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-holiday-work", label: "Holiday Work Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-assignment", label: "Assignment Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-project", label: "Project Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-practical", label: "Practical Assessment Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-oral", label: "Oral Assessment Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-observation", label: "Observation Assessment Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-portfolio", label: "Portfolio Assessment Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-continuous", label: "Continuous Assessment Management", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-cbc-center", label: "CBC Assessment Center", group: "Assessment Types", handler: "workspace", status: "Shell" },
  { id: "exam-competency-tracking", label: "Competency Tracking Center", group: "Assessment Types", handler: "legacy", status: "Production tracking" },
  { id: "exam-outcome-engine", label: "Achievement Level Engine", group: "Core", handler: "workspace", status: "Live — achievement levels API" },
  { id: "exam-administration", label: "Examination Administration", group: "Planning", handler: "workspace", status: "Shell" },
  { id: "exam-attendance", label: "Attendance During Exams", group: "Processing", handler: "workspace", status: "Shell" },
  { id: "exam-scripts", label: "Exam Scripts Center", group: "Processing", handler: "legacy", status: "Production print/reprint" },
  { id: "exam-script-security", label: "Script Security Center", group: "Processing", handler: "workspace", status: "Shell" },
  { id: "exam-entry", label: "Mark Entry Center", group: "Processing", handler: "legacy", status: "Production marks + QR" },
  { id: "exam-marking", label: "Marking Center", group: "Processing", handler: "workspace", status: "Shell" },
  { id: "exam-moderation", label: "Moderation Center", group: "Processing", handler: "workspace", status: "Shell" },
  { id: "exam-verification", label: "Verification Center", group: "Processing", handler: "workspace", status: "Shell" },
  { id: "exam-results-processing", label: "Results Processing Center", group: "Processing", handler: "workspace", status: "Shell" },
  { id: "exam-gradebook", label: "Gradebook Center", group: "Results", handler: "legacy", status: "Production gradebook" },
  { id: "exam-ranking", label: "Ranking Engine", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-position", label: "Position Engine", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-report-cards", label: "Report Card Engine", group: "Results", handler: "legacy", status: "Production report cards" },
  { id: "exam-transcripts", label: "Transcript Engine", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-promotion", label: "Promotion Engine", group: "Results", handler: "workspace", status: "Partial — JSON store in exam_module_settings" },
  { id: "exam-graduation", label: "Graduation Engine", group: "Results", handler: "workspace", status: "Partial — JSON store in exam_module_settings" },
  { id: "exam-certificates", label: "Certificate Engine", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-awards", label: "Awards Engine", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-appeals", label: "Appeals & Remarking Center", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-parent-comm", label: "Parent Communication Center", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-learner-comm", label: "Learner Communication Center", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-teacher-comm", label: "Teacher Communication Center", group: "Results", handler: "workspace", status: "Shell" },
  { id: "exam-analytics", label: "Academic Analytics Center", group: "Analytics", handler: "legacy", status: "Production analytics tab" },
  { id: "exam-cbc-analytics", label: "CBC Analytics Center", group: "Analytics", handler: "workspace", status: "Shell" },
  { id: "exam-competency-analytics", label: "Competency Analytics Center", group: "Analytics", handler: "workspace", status: "Shell" },
  { id: "exam-institutional-analytics", label: "Institutional Analytics Center", group: "Analytics", handler: "workspace", status: "Shell" },
  { id: "exam-county-analytics", label: "County Analytics Center", group: "Analytics", handler: "workspace", status: "Shell — no rollup jobs" },
  { id: "exam-national-analytics", label: "National Analytics Center", group: "Analytics", handler: "workspace", status: "Shell — no rollup jobs" },
  { id: "exam-ai-assistant", label: "AI Academic Intelligence Center", group: "AI", handler: "legacy", status: "Production AI copilot" },
  { id: "exam-ai-exam-generator", label: "AI Exam Generator", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-ai-marking", label: "AI Marking Assistant", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-ai-moderation", label: "AI Moderation Assistant", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-ai-predictor", label: "AI Performance Predictor", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-ai-risk", label: "AI Risk Learner Detector", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-ai-comments", label: "AI Comment Generator", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-ai-report-writer", label: "AI Report Writer", group: "AI", handler: "workspace", status: "Shell" },
  { id: "exam-compliance", label: "Compliance Center", group: "Compliance", handler: "legacy", status: "Production compliance tab" },
  { id: "exam-audit-center", label: "Audit Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-archives", label: "Archives Center", group: "Compliance", handler: "legacy", status: "Production archives" },
  { id: "exam-recovery", label: "Recovery Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-backup", label: "Backup Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-api-center", label: "API Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-mobile", label: "Mobile Assessment Center", group: "Compliance", handler: "workspace", status: "Shell — no PWA sync" },
  { id: "exam-offline", label: "Offline Assessment Center", group: "Compliance", handler: "workspace", status: "Shell — no offline sync" },
  { id: "exam-integration", label: "Integration Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-security-center", label: "Security Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-notifications", label: "Notifications Center", group: "Compliance", handler: "external", status: "Links to announcements" },
  { id: "exam-dashboard-integration", label: "Dashboard Integration Center", group: "Core", handler: "workspace", status: "Live event bus wiring" },
  { id: "exam-workflow", label: "Workflow Center", group: "Compliance", handler: "workspace", status: "Shell" },
  { id: "exam-settings", label: "Settings Center", group: "Core", handler: "legacy", status: "Production settings" },
  { id: "exam-academic-calendar", label: "Academic Calendar Integration", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-learner-profile", label: "Learner Academic Profile Engine", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-teacher-workbench", label: "Teacher Assessment Workbench", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-hod-assessment", label: "HOD Assessment Management", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-principal-oversight", label: "Principal Academic Oversight", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-parent-engagement", label: "Parent Academic Engagement", group: "Extended", handler: "external", status: "Links to parent results" },
  { id: "exam-learner-workspace", label: "Learner Academic Workspace", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-national-benchmarking", label: "National Benchmarking Engine", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-risk-management", label: "Academic Risk Management Engine", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-disaster-recovery", label: "Examination Disaster Recovery", group: "Extended", handler: "workspace", status: "Shell" },
  { id: "exam-marketplace", label: "Assessment Factory Marketplace", group: "Enterprise+", handler: "workspace", status: "Live list API" },
  { id: "exam-version-control", label: "Exam Version Control", group: "Enterprise+", handler: "workspace", status: "Live snapshot + restore" },
  { id: "exam-dependency-engine", label: "Assessment Dependency Engine", group: "Enterprise+", handler: "workspace", status: "Live dependencies API" },
  { id: "exam-paper-balancing", label: "Smart Paper Balancing", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-exposure-control", label: "Question Exposure Control", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-response-analytics", label: "Learner Response Analytics", group: "Enterprise+", handler: "workspace", status: "Shell — no response bank" },
  { id: "exam-item-analysis", label: "Item Analysis Engine", group: "Enterprise+", handler: "workspace", status: "Shell — no item stats pipeline" },
  { id: "exam-quality-assurance", label: "Exam Quality Assurance Engine", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-security-classification", label: "Exam Security Classification", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-collaboration", label: "Assessment Collaboration Engine", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-digital-exam", label: "Digital Examination Engine", group: "Enterprise+", handler: "workspace", status: "Live CBT session runtime" },
  { id: "exam-randomization", label: "Question Randomization Engine", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-intervention", label: "Academic Intervention Engine", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-comment-bank", label: "Comment Bank Engine", group: "Enterprise+", handler: "workspace", status: "Shell" },
  { id: "exam-event-bus", label: "Examination Event Bus", group: "Enterprise+", handler: "workspace", status: "Live — multi-portal refresh" }
];

const APIS = [
  ["GET", "/api/exam-engine/overview", "Institution KPIs, marks counts, mean %"],
  ["GET", "/api/exam-engine/achievement-levels", "CBC bands + special codes"],
  ["PUT", "/api/exam-engine/achievement-levels", "Configure EE/ME/AE/BE/EM ranges"],
  ["GET", "/api/exam-engine/sessions", "Assessment session catalog"],
  ["POST", "/api/exam-engine/audit", "Client audit trail"],
  ["GET", "/api/exam-engine/registry", "105-module registry JSON"],
  ["POST", "/api/exam-engine/factory/generate", "Generate + persist artifacts"],
  ["GET/POST", "/api/exam-engine/promotion", "Promotion decisions (JSON store)"],
  ["GET/POST", "/api/exam-engine/graduation", "Graduation decisions (JSON store)"],
  ["POST", "/api/exam-engine/dependencies", "Assessment dependency graph"],
  ["POST", "/api/exam-engine/marketplace/list", "Marketplace listing"],
  ["GET", "/api/exam-engine/versions/:examId", "Version history"],
  ["POST", "/api/exam-engine/versions/:examId/snapshot", "Manual snapshot"],
  ["POST", "/api/exam-engine/versions/:examId/restore", "Restore exam content"],
  ["POST", "/api/exam-engine/cbt/sessions", "Start CBT session"],
  ["GET", "/api/exam-engine/cbt/sessions/:sessionId", "Load session + exam"],
  ["POST", "/api/exam-engine/cbt/sessions/:sessionId/submit", "Submit score + optional marks"],
  ["POST", "/api/exam-engine/events", "Server event log for dashboards"],
  ["CRUD", "/api/academic/marks", "Marks with auditExamEngineTableMutation"],
  ["CRUD", "/api/academic/exams", "Exams with audit + auto version snapshot"],
  ["POST", "/api/academic/exams/generate", "AI exam generation (audited)"],
  ["POST", "/api/exam/scan/save-marks", "QR marks capture (audited)"],
  ["POST", "/api/academic/exams/:id/reprint-log", "Reprint audit trail"]
];

const RECOMMENDATIONS = [
  {
    priority: "P1",
    title: "Promotion & Graduation dedicated tables",
    detail:
      "Create promotion_decisions and graduation_decisions tables with learner_id FK, term/year, decision type, approver, audit columns. Migrate from exam_module_settings JSON arrays."
  },
  {
    priority: "P1",
    title: "Admissions FK integrity",
    detail: "Wire learner_id on all marks/exam records to admissions pipeline before bulk promotion automation."
  },
  {
    priority: "P2",
    title: "County / National aggregation jobs",
    detail:
      "Scheduled rollups from academic_marks across institutions by county_code; MOE/TSC dashboards without institution_id should show aggregated exam KPIs."
  },
  {
    priority: "P2",
    title: "Secure-browser CBT",
    detail:
      "Integrate lockdown browser (Safe Exam Browser or kiosk mode); current CBT is session-based preview + submit only."
  },
  {
    priority: "P3",
    title: "Item analysis & response analytics",
    detail: "Store per-question responses; compute difficulty, discrimination, distractor analysis."
  },
  {
    priority: "P3",
    title: "Workspace shells → production",
    detail: "87 workspace modules are navigable shells; prioritize Marking, Moderation, Results Processing, Ranking, Transcripts."
  },
  {
    priority: "P4",
    title: "Mobile / Offline PWA",
    detail: "Connect offline assessment center to service worker sync for rural/low-connectivity schools."
  },
  {
    priority: "P4",
    title: "Paper balancing & exposure control",
    detail: "Blueprint algorithms using question bank metadata and prior exposure logs."
  }
];

function buildMarkdown() {
  const lines = [];
  const h = (t) => lines.push(`\n## ${t}\n`);
  const p = (t) => lines.push(t, "");

  lines.push(`# IMIS Examination & Assessment Engine — Complete Module Analysis`);
  lines.push(`**Bundle:** ${BUNDLE}`);
  lines.push(`**Generated:** ${DATE}`);
  lines.push(`**Overall compliance:** ~88% navigation · ~58% enterprise acceptance (30-point test)`);
  lines.push("");

  h("1. Executive Summary");
  p(
    "The Examination & Assessment Engine is the academic core of IMIS. Bundle rev231 closes factory persistence, mutation audit, multi-portal dashboard events, CBT session runtime, and exam version restore. All 105 components are navigable; deep production workflows remain partial on extended and enterprise items."
  );

  h("2. Confirmed Remaining Gaps (Your Question)");
  p("**Yes — the following statement is accurate:**");
  lines.push("| Gap | Current state | What exists today |");
  lines.push("|-----|---------------|-------------------|");
  lines.push(
    "| Promotion / Graduation | **JSON storage** | Decisions stored in `exam_module_settings.settings_json` keys `promotion_decisions` and `graduation_decisions` via `appendExamEngineStore()` — not dedicated relational tables with learner FK |"
  );
  lines.push(
    "| County / National rollups | **Not in scope yet** | County/National Analytics workspaces are shells; no scheduled aggregation jobs across institutions; MOE without institution_id gets partial cross-institution stats only |"
  );
  lines.push(
    "| Secure-browser CBT | **Not in scope yet** | Session start/preview/submit works; CBT sessions also in JSON store; no Safe Exam Browser / kiosk lockdown integration |"
  );
  lines.push("");

  h("3. Compliance Snapshot");
  lines.push("| Area | Completion |");
  lines.push("|------|------------|");
  [
    ["Registry (105 modules)", "100%"],
    ["Module navigation", "100%"],
    ["Assessment Factory", "90%"],
    ["Exam engine hub", "88%"],
    ["Backend APIs", "95%"],
    ["Dashboard integration", "88%"],
    ["Legacy exam workflows", "78%"],
    ["Promotion / Graduation", "55%"],
    ["Enterprise additions (15)", "70%"]
  ].forEach(([a, b]) => lines.push(`| ${a} | ${b} |`));
  lines.push("");

  h("4. Handler Types");
  lines.push("| Handler | Count | Meaning |");
  lines.push("|---------|-------|---------|");
  lines.push("| legacy | 14 | Production tabs in dashboard.js (generation, entry, gradebook, etc.) |");
  lines.push("| workspace | 87 | Functional shells in imis-exam-engine.js |");
  lines.push("| factory | 1 | Assessment Factory with full cascade + persist |");
  lines.push("| external | 3 | Links to timetable, notifications, parent results |");
  lines.push("");

  h("5. Full Module Registry (105)");
  GROUP_ORDER.forEach((group) => {
    lines.push(`\n### ${group}\n`);
    lines.push("| # | Module | Handler | Status |");
    lines.push("|---|--------|---------|--------|");
    MODULES.filter((m) => m.group === group).forEach((m, i) => {
      lines.push(`| ${i + 1} | ${m.label} | ${m.handler} | ${m.status} |`);
    });
  });

  h("6. API Catalog");
  lines.push("| Method | Endpoint | Purpose |");
  lines.push("|--------|----------|---------|");
  APIS.forEach(([method, endpoint, purpose]) => lines.push(`| ${method} | ${endpoint} | ${purpose} |`));

  h("7. Database Tables (Exam Engine)");
  p("**Relational (production):**");
  lines.push("- `academic_exams` — exam content, CBC mapping, version, institution_id");
  lines.push("- `academic_marks` — learner marks, grades, achievement levels");
  lines.push("- `teacher_resources` — rubrics, notes, factory non-exam artifacts");
  lines.push("- `activity_logs` / `audit_logs` — mutation audit trail");
  lines.push("- `learner_exam_records` — QR scan workflow");
  lines.push("");
  p("**JSON store (`exam_module_settings.settings_json`):**");
  lines.push("- `promotion_decisions`, `graduation_decisions`");
  lines.push("- `cbt_sessions`, `factory_batches`, `marketplace_listings`");
  lines.push("- `assessment_dependencies`, `exam_versions`");
  lines.push("- achievement level overrides, engine configuration");
  lines.push("");

  h("8. Assessment Session Catalog (Summary)");
  p(
    "Head Start · Daily · Homework · Weekly · Monthly · CATs · Midterm · End Term · Annual (Promotion/Graduation) · CBC · Projects · Practicals · Oral · Holiday · Revision · Joint (Cluster/Zonal/Sub-County/County/Regional/National) · External (KPSEA/KJSEA/KNEC) · Special · Custom"
  );

  h("9. Achievement Levels (CBC)");
  lines.push("| Code | Label |");
  lines.push("|------|-------|");
  ["EE Exceeding", "ME Meeting", "AE Approaching", "BE Below", "EM Emerging", "NA Not Assessed", "ABS Absent", "INC Incomplete", "EX Exempted", "TR Transferred", "DC Deceased"].forEach(
    (x) => lines.push(`| ${x.split(" ")[0]} | ${x.split(" ").slice(1).join(" ")} |`)
  );
  lines.push("");

  h("10. Dashboard Integration");
  p("Portals consuming exam engine data:");
  ["Enterprise", "MOE", "TSC", "Institution", "Teacher", "Parent", "HR", "Finance", "BOM"].forEach((d) => lines.push(`- ${d} Dashboard`));
  lines.push("");
  p("Mechanism: `GET /api/exam-engine/overview` + `IMIS_EXAM_EVENT_BUS` + `wireExamEngineDashboardSubscriptions()` + hub KPI merge in imis-phase4-hubs.js");

  h("11. What To Add — Prioritized Recommendations");
  RECOMMENDATIONS.forEach((r) => {
    lines.push(`\n### ${r.priority}: ${r.title}\n`);
    lines.push(r.detail);
  });

  h("12. Core Principle (Master Spec)");
  p(
    "No examination, assessment, homework, holiday work, project, competency evaluation, report card, transcript, promotion, graduation, ranking, analytics, CBC evaluation, or AI academic analysis shall exist outside this engine. It is the single source of truth for all academic operations."
  );

  h("13. Enterprise Acceptance (30-point test)");
  p("See EXAM-ENTERPRISE-ACCEPTANCE-AUDIT.md — 10 PASS, 14 PARTIAL, 6 FAIL. Engine is NOT production-complete per final acceptance spec.");
  lines.push("| Area | rev232 |");
  lines.push("|------|--------|");
  lines.push("| Workflow gates | 9 gates live with validate API |");
  lines.push("| Status engine | 22 statuses + transition API |");
  lines.push("| Ownership matrix | Catalog + Workflow Center UI |");
  lines.push("| Promotion/graduation gates | Blocked until results/competencies |");

  h("14. Source Files");
  [
    "EXAMINATION-ASSESSMENT-ENGINE-MASTER-SPEC.md",
    "EXAMINATION-ENGINE-COMPLIANCE-REPORT.md",
    "EXAM-GAP-ANALYSIS-REPORT.md",
    "public/js/imis-exam-engine-registry.js",
    "public/js/imis-exam-engine.js",
    "public/dashboard.js",
    "src/app.js"
  ].forEach((f) => lines.push(`- ${f}`));

  return lines.join("\n");
}

function writePdf(markdown, outPath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);

    const title = "IMIS Examination & Assessment Engine";
    doc.fontSize(20).text(title, { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor("#444").text(`Bundle: ${BUNDLE}  |  Generated: ${DATE}`, { align: "center" });
    doc.moveDown(1);
    doc.fillColor("#000");

    const sections = markdown.split(/\n(?=## )/);
    sections.forEach((section, idx) => {
      if (idx > 0 && doc.y > 700) doc.addPage();
      const lines = section.split("\n");
      lines.forEach((line) => {
        if (doc.y > 740) doc.addPage();
        if (line.startsWith("# ")) return;
        if (line.startsWith("## ")) {
          doc.moveDown(0.6);
          doc.fontSize(14).fillColor("#1a365d").text(line.replace(/^##\s*/, ""), { underline: true });
          doc.fillColor("#000").fontSize(10);
          return;
        }
        if (line.startsWith("### ")) {
          doc.moveDown(0.4);
          doc.fontSize(12).fillColor("#2c5282").text(line.replace(/^###\s*/, ""));
          doc.fillColor("#000").fontSize(10);
          return;
        }
        if (line.startsWith("|") && line.includes("---")) return;
        if (line.startsWith("|")) {
          doc.fontSize(9).text(line.replace(/\|/g, "  ").trim());
          return;
        }
        if (line.trim() === "") {
          doc.moveDown(0.2);
          return;
        }
        doc.fontSize(10).text(line, { lineGap: 2 });
      });
    });

    doc.end();
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

async function writeDocx(markdown, outPath) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle } = require("docx");

  const children = [];
  children.push(
    new Paragraph({
      text: "IMIS Examination & Assessment Engine — Complete Module Analysis",
      heading: HeadingLevel.TITLE
    }),
    new Paragraph({ children: [new TextRun({ text: `Bundle: ${BUNDLE}`, size: 22 }), new TextRun({ text: `  |  Generated: ${DATE}`, size: 22 })] }),
    new Paragraph({ text: "" })
  );

  const lines = markdown.split("\n");
  let tableBuffer = [];

  function flushTable() {
    if (tableBuffer.length < 2) {
      tableBuffer.forEach((l) => children.push(new Paragraph({ text: l })));
      tableBuffer = [];
      return;
    }
    const rows = tableBuffer.filter((l) => !l.includes("---"));
    const tableRows = rows.map((row, ri) => {
      const cells = row
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      return new TableRow({
        children: cells.map(
          (text) =>
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text, bold: ri === 0 })] })],
              width: { size: Math.floor(9000 / cells.length), type: WidthType.DXA }
            })
        )
      });
    });
    children.push(
      new Table({
        rows: tableRows,
        width: { size: 100, type: WidthType.PERCENTAGE }
      })
    );
    children.push(new Paragraph({ text: "" }));
    tableBuffer = [];
  }

  lines.forEach((line) => {
    if (line.startsWith("|")) {
      tableBuffer.push(line);
      return;
    }
    flushTable();
    if (line.startsWith("# ")) return;
    if (line.startsWith("## ")) {
      children.push(new Paragraph({ text: line.replace(/^##\s*/, ""), heading: HeadingLevel.HEADING_1 }));
      return;
    }
    if (line.startsWith("### ")) {
      children.push(new Paragraph({ text: line.replace(/^###\s*/, ""), heading: HeadingLevel.HEADING_2 }));
      return;
    }
    if (line.trim() === "") {
      children.push(new Paragraph({ text: "" }));
      return;
    }
    const runs = [];
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    parts.forEach((part) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        runs.push(new TextRun({ text: part.slice(2, -2), bold: true }));
      } else if (part) {
        runs.push(new TextRun({ text: part }));
      }
    });
    children.push(new Paragraph({ children: runs.length ? runs : [new TextRun({ text: line })] }));
  });
  flushTable();

  const doc = new Document({
    sections: [{ properties: {}, children }]
  });
  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outPath, buffer);
}

async function main() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  const markdown = buildMarkdown();
  const mdPath = path.join(OUT_DIR, "IMIS-Examination-Module-Complete-Analysis.md");
  const docxPath = path.join(OUT_DIR, "IMIS-Examination-Module-Complete-Analysis.docx");
  const pdfPath = path.join(OUT_DIR, "IMIS-Examination-Module-Complete-Analysis.pdf");

  fs.writeFileSync(mdPath, markdown, "utf8");
  await writeDocx(markdown, docxPath);
  await writePdf(markdown, pdfPath);

  console.log("Generated:");
  console.log(" ", mdPath);
  console.log(" ", docxPath);
  console.log(" ", pdfPath);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
