#!/usr/bin/env node
"use strict";
/**
 * Generates THE-IMIS Examination & Assessment — Complete Inventory + Forensic Audit (Word).
 * Covers: Full Inventory Directive (Parts A–E) + Audit Directive (Phases 0–18).
 * Run: node scripts/generate-exam-assessment-inventory-docx.js
 */
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell,
  WidthType, BorderStyle, AlignmentType, PageBreak
} = require("docx");

const ROOT = path.resolve(__dirname, "..");
const OUT_MD = path.join(ROOT, "docs", "THE-IMIS_Exam_Assessment_Complete_Inventory_and_Audit.md");
const OUT_DOCX = path.join(ROOT, "docs", "THE-IMIS_Exam_Assessment_Complete_Inventory_and_Audit.docx");

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function extractCreateTables(sqlDir) {
  const files = fs.readdirSync(sqlDir).filter((f) =>
    /exam|mark|merit|moderation|malpractice|entry_auth|timetable|assessment|nominal|candidate|verification/i.test(f)
    && f.endsWith(".sql")
  );
  const tables = [];
  files.forEach((file) => {
    const content = read(path.join("sql", "migrations", file));
    const re = /CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*?)\)\s*ENGINE=/gi;
    let m;
    while ((m = re.exec(content)) !== null) {
      tables.push({ name: m[1], ddl: `CREATE TABLE ${m[1]} (${m[2].trim()})`, source: file });
    }
    const re2 = /CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*?)\);/gi;
    while ((m = re2.exec(content)) !== null) {
      if (!tables.some((t) => t.name === m[1])) {
        tables.push({ name: m[1], ddl: `CREATE TABLE ${m[1]} (${m[2].trim()})`, source: file });
      }
    }
  });
  return tables.sort((a, b) => a.name.localeCompare(b.name));
}

function extractWorkflowRoutes() {
  const src = read("routes/exam-workflow-pipeline.js");
  const base = "/api/exam-engine/workflow";
  const paths = new Set();
  const re = /\$\{base\}([^`,\]]+)/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    m[1].split('", "').forEach((p) => {
      const clean = p.replace(/[`'"\s]/g, "").trim();
      if (clean.startsWith("/")) paths.add(clean);
    });
  }
  // infer methods from nearby app.get/post lines — default GET+POST where duplicated paths
  const pathCounts = {};
  paths.forEach((p) => { pathCounts[p] = (pathCounts[p] || 0) + 1; });
  const routes = [];
  paths.forEach((p) => {
    const full = `${base}${p}`;
    const isWrite = /bulk|save|process|generate|sync|notify|open|close|extend|register|amend|revert|restore|archive|seed|pdf|zip|print|export|include|exclude|deliver|create|upload|manual-generate|ai-auto|confirm|verify|dates|request-otp/i.test(p);
    routes.push({ method: isWrite ? "POST" : "GET", path: full });
  });
  // Legacy exam-marking routes
  [
    ["GET", "/api/exam-engine/marks/learner"],
    ["POST", "/api/exam-engine/marks/bulk-upload"],
    ["POST", "/api/exam-engine/marks/moderation-sequence"],
    ["GET", "/api/exam-engine/marks/summary"],
    ["POST", "/api/exam-engine/marks/import"],
    ["GET", "/api/exam-engine/marks/export"],
    ["POST", "/api/exam-engine/marks/validate"],
    ["GET", "/api/exam-engine/marks/audit"]
  ].forEach(([method, path]) => routes.push({ method, path }));
  // Dashboard exam APIs
  [
    ["GET", "/api/dashboard/exam/status"],
    ["GET", "/api/dashboard/exam/marks-entry-progress"],
    ["GET", "/api/dashboard/exam/batch-breakdown"]
  ].forEach(([method, path]) => routes.push({ method, path }));
  const seen = new Set();
  return routes.filter((r) => {
    const k = `${r.method} ${r.path}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

const MODULE_TREE = [
  {
    name: "Examination & Assessment (Workflow Pipeline Hub)",
    parent: "Dashboard → Examinations & Academic",
    file: "public/js/imis-exam-workflow-pipeline.js (~24,400 lines)",
    tables: "Multiple — see Part C",
    status: "Active",
    children: [
      { name: "Assessment Mapping", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js ~14772–14850", tables: "exam_assessment_mappings", status: "Active" },
      { name: "Batch Number Database", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js ~batch CRUD", tables: "exam_batch_numbers", status: "Active" },
      { name: "Exam Timetabling", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js ~2980–4220", tables: "exam_timetable_schedules", status: "Active", issues: "Dual MySQL (Docker vs host) caused stale slot data — mitigated v104" },
      { name: "Timetabling Database", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js", tables: "exam_timetable_schedules", status: "Active" },
      { name: "AI Auto Timetable", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js", tables: "exam_timetable_schedules", status: "Partial" },
      { name: "Room & Seating", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js", tables: "exam_room_seating_plans", status: "Active" },
      { name: "Exam Marking Authorization", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js ~15356+", tables: "exam_marking_authorizations", status: "Active" },
      { name: "Exam Entry Authorization", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js ~15356+", tables: "exam_entry_authorizations", status: "Active" },
      { name: "Exam Registration", parent: "Workflow Pipeline", file: "imis-exam-registration.js + pipeline", tables: "exam_candidate_registrations, exam_registration_windows", status: "Active" },
      { name: "Nominal Roll", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js", tables: "exam_nominal_roll, exam_candidate_registrations", status: "Active" },
      { name: "Exam Generation / Paper Design", parent: "Workflow Pipeline", file: "imis-exam-workflow-pipeline.js + imis-exam-creation-*", tables: "generated_examinations, exam_papers", status: "Partial", issues: "Section marks mapping partial per REV211 audit" },
      { name: "Question Bank Database", parent: "Workflow Pipeline", file: "pipeline + question bank tabs", tables: "question_bank_items, assessment_bank", status: "Partial" },
      {
        name: "Marks Entry",
        parent: "Workflow Pipeline",
        file: "imis-exam-workflow-pipeline.js renderMarksEntry ~17676",
        tables: "exam_marks_records, exam_marks_entry_trail",
        status: "Active",
        children: [
          { name: "Single Entry", file: "saveLearnerMarksFromRow ~6307", tables: "exam_marks_records", status: "Active" },
          { name: "Bulk Entry (Save All)", file: "saveAllSavableMarks ~6501", tables: "exam_marks_records", status: "Active" },
          { name: "Bulk Entry (CSV/OCR shell)", file: "imis-exam-marking.js", tables: "—", status: "Stubbed", issues: "Placeholder UI only" },
          { name: "Mobile Entry shell", file: "imis-exam-marking.js", status: "Stubbed" },
          { name: "Correction workflow", file: "moderation/amend + manual override", tables: "exam_marks_records, exam_marks_manual_override", status: "Partial", issues: "Delete marks forbidden; amend via moderation leadership" },
          { name: "Absence/Exemption (Not Done / Cancelled)", file: "special_code X/Y", tables: "exam_marks_records.special_code", status: "Active" },
          { name: "Progress Centre", file: "buildMarksEntryProgressHtml ~17012", status: "Active", issues: "Deployed v106" },
          { name: "Entry Script (session email)", file: "deliverMarksEntrySessionScript", tables: "—", status: "Active", issues: "Email requires SMTP; no QR/checksum sheet yet" },
          { name: "Marks Entry Session Record (QR/checksum)", status: "Partial", issues: "Phase 9 not fully built — trail exists, no session QR" },
          { name: "Post-save teacher lock", file: "resolveMarksEntryRowPostSaveLocked", status: "Active", issues: "v106 — admins bypass" },
          { name: "Entry Trail", file: "entry-trail tab + exam_marks_entry_trail", tables: "exam_marks_entry_trail", status: "Active" }
        ]
      },
      {
        name: "Examination Moderation",
        parent: "Workflow Pipeline",
        file: "renderModeration ~moderation tab",
        tables: "exam_moderation_batches, exam_marks_records",
        status: "Active",
        children: [
          { name: "Moderation queue", status: "Active" },
          { name: "Approval/rejection workflow", status: "Partial", issues: "Process/revert/amend — leadership roles" },
          { name: "Moderator role permissions", status: "Active" },
          { name: "Moderation history/audit", status: "Partial", issues: "marks_json snapshots; full trail partial" },
          { name: "Incremental vs full load from Marks Entry", status: "Active" }
        ]
      },
      {
        name: "Verification",
        parent: "Workflow Pipeline",
        tables: "exam_verification_records",
        status: "Active"
      },
      {
        name: "Provisional Merit List",
        parent: "Exam Moderation & Merit Lists hub",
        file: "imis-merit-list-report.js (~4,750 lines)",
        tables: "exam_merit_lists, exam_moderation_batches",
        status: "Active",
        children: [
          { name: "Mini Merit List", status: "Active" },
          { name: "Provisional Merit List", status: "Active" },
          { name: "Institution Merit List / Final Merit List", status: "Active" },
          { name: "Denominator/calculation engine", file: "computeJoelMeritTotals, band8FromScore", status: "Active", issues: "G1–3 core LA filter fixed v105" },
          { name: "Performance remarks engine", file: "MERIT_REMARK_BY_PL", status: "Active" },
          { name: "QR verification", file: "merit-report/qr-dataurl, register-serial", status: "Active" },
          { name: "Grade Analytics", file: "imis-merit-grade-analytics.js", status: "Active" },
          { name: "Stream / Subject Analysis", file: "subject-analysis, stream-analysis tabs", status: "Active" }
        ]
      },
      {
        name: "Assessment Report (Learner Result Scripts)",
        parent: "Merit hub",
        file: "imis-exam-script-report.js + institutionExamScriptService.js",
        tables: "exam_marks_records, exam_merit_lists",
        status: "Active",
        children: [
          { name: "Individual learner report", status: "Active" },
          { name: "Print/PDF layout", status: "Active" },
          { name: "Batch generation", status: "Partial" },
          { name: "DOCX export", status: "Stubbed" }
        ]
      },
      {
        name: "Exam Malpractice Management",
        parent: "Workflow Pipeline",
        file: "renderMalpractice ~15741",
        tables: "exam_malpractice_records",
        status: "Active",
        issues: "Not auto-linked to marks entry Cancelled in all paths"
      },
      {
        name: "Result Database",
        parent: "Merit hub",
        tables: "exam_result_database",
        status: "Active"
      },
      {
        name: "Ranking / Report Cards / Gradebook tabs",
        parent: "Workflow Pipeline",
        status: "Partial",
        issues: "Some route to merit hub or legacy shells"
      },
      {
        name: "Reconciliation Engine",
        status: "Partial",
        issues: "grade1-reconcile audit/restore endpoints exist; no nightly continuous engine (Phase 11 gap)"
      },
      {
        name: "Audit Trail / Logging",
        tables: "exam_marks_entry_trail, mark_moderation_log, exam_module_audit, security audit",
        status: "Partial",
        issues: "Phase 10 full immutable trail not complete for all actions"
      },
      {
        name: "Legacy exam-marking routes",
        file: "routes/exam-marking.js",
        tables: "exam_marks (legacy)",
        status: "Deprecated",
        issues: "Parallel to exam_marks_records — confusion risk"
      },
      {
        name: "Digital Script Management",
        file: "public/modules/examinations/exam-scripts.js",
        status: "Stubbed"
      },
      {
        name: "Exam Command Center / Enterprise workspaces",
        file: "imis-exam-command-center.js, imis-exam-enterprise-layer.js, 100+ workspace audit.js files",
        status: "Partial",
        issues: "Many workspace shells with functional forms; production path is workflow pipeline"
      }
    ]
  }
];

const DASHBOARD_RELAY = [
  { dashboard: "Institution Dashboard", widget: "Exam Status / Marks Entry Progress", data: "Completion %, entered/total, batch moderation label", source: "exam_marks_records, exam_moderation_batches, exam_merit_lists via dashboard-api.js", refresh: "On-demand + cached ~120s", issues: "None known post v2 redesign" },
  { dashboard: "Institution Dashboard", widget: "Performance KPI cards", data: "Mean scores, EE/ME/AE/BE counts when merit generated", source: "exam_merit_lists / moderation", refresh: "On-demand", issues: "—" },
  { dashboard: "Teacher Dashboard", widget: "Marks Entry Coverage chart", data: "Teacher-scoped completion %", source: "GET /api/dashboard/exam/marks-entry-progress", refresh: "Fresh flag on load", issues: "—" },
  { dashboard: "Teacher Dashboard", widget: "Exam session summary", data: "Active batch, entry window", source: "exam_batch_numbers, entry auth", refresh: "On-demand", issues: "—" },
  { dashboard: "Service Provider / SSD", widget: "Exam workflow access", data: "Same pipeline tabs when institution context set", source: "Workflow pipeline", refresh: "Live on tab", issues: "—" },
  { dashboard: "Parent Dashboard", widget: "Last exam mean, rank, LA scores", data: "Learner report aggregates", source: "getParentLearnerReport / merit or marks", refresh: "On-demand", issues: "Embargo not enforced in audit" },
  { dashboard: "Learner Dashboard", widget: "Last exam mean, subject scores", data: "Portal learner view", source: "Same as parent", refresh: "On-demand", issues: "Phase 4a gap" },
  { dashboard: "MoE Dashboard", widget: "County/institution performance", data: "Aggregated exam performance", source: "getMoEPerformanceByCounty", refresh: "On-demand", issues: "—" },
  { dashboard: "Enterprise / TSC / MoE / Finance / HR / BoM", widget: "—", data: "No dedicated exam widgets found in codebase", source: "—", refresh: "—", issues: "N/A — not implemented" }
];

const AUDIT_PHASES = [
  { phase: "0", title: "Pre-Audit Safeguards", status: "NOT EXECUTED", findings: "No dedicated audit branch backup confirmed in this exercise. PM2 production at Joel Omino. Recommend full mysqldump + audit/exam-assessment-integrity branch before Phase 5+ code changes." },
  { phase: "1", title: "Complete Forensic Audit", status: "DOCUMENTED (this report)", findings: "See Parts A–E. Key risks: dual DB instances, legacy exam_marks table, stub modules, moderation client skip on exam-entry tab (mitigated v106 live sync)." },
  { phase: "2", title: "Data Flow Mapping", status: "DOCUMENTED", findings: "Mark lifecycle: Teacher → Marks Entry UI → POST /marks/bulk → exam_marks_records → scheduleProcessModeration → exam_moderation_batches.marks_json → merit-list generate/sync → imis-merit-list-report.js → Assessment Report / Analytics / Dashboard APIs." },
  { phase: "3", title: "Single Source of Truth", status: "PARTIAL", findings: "exam_marks_records is authoritative for workflow. exam_moderation_batches.marks_json and exam_merit_lists.list_json are denormalized caches. Risk if moderation not processed after save." },
  { phase: "4", title: "Database Integrity", status: "PARTIAL", findings: "All core tables have PK + institution_id. exam_marks_entry_trail lacks FK to institution_id enforcement in app layer only. exam_merit_lists has no UNIQUE on batch+grade." },
  { phase: "4a", title: "Session Locking & Authorization", status: "PARTIAL", findings: "Global entry window enforced. Post-save teacher lock v106. Session lock after moderation approval not automatic. Teacher reassignment expiry not automated. Parent/learner embargo trigger unclear." },
  { phase: "5", title: "Enterprise Save Engine", status: "PARTIAL", findings: "saveMarks/saveMarksBulk validate auth, nominal roll, marks range. Missing: idempotency key, read-back verify, full 20-step transaction wrapper, unified rollback message taxonomy." },
  { phase: "6", title: "Live Synchronization", status: "PARTIAL → IMPROVED v106", findings: "pushSavedMarksToModerationAndMerit + syncMeritListsAfterMarkSave on save. Offline queue with reconciliation on reconnect. Not all surfaces auto-refresh without tab visit." },
  { phase: "7", title: "Marks Entry Progress Centre", status: "ACTIVE v106", findings: "saved/total counter, welcome banner, green rows implemented." },
  { phase: "8", title: "Learner Entry Status", status: "PARTIAL", findings: "Done/Not Done/Cancelled + saved/locked states. Full status enum (Verified, Moderated, etc.) not unified in UI." },
  { phase: "9", title: "Marks Entry Session Record", status: "PARTIAL", findings: "Entry script email with session number MES-*. Missing: QR, checksum, printable audit sheet, device/IP capture on session record." },
  { phase: "10", title: "Complete Audit Trail", status: "PARTIAL", findings: "exam_marks_entry_trail logs saves. Not all print/export/view actions logged. No immutable delete policy documented." },
  { phase: "11", title: "Reconciliation Engine", status: "PARTIAL", findings: "grade1-reconcile audit/restore scripts. No scheduled nightly reconciliation job in production." },
  { phase: "12", title: "Analytics Validation", status: "PARTIAL", findings: "Merit analytics from latest moderation. Term-on-term growth / strand competency partial in workspace shells." },
  { phase: "13", title: "Performance", status: "UNKNOWN", findings: "Connection pool 200. Bulk chunk 120. Load test for thousands concurrent not documented." },
  { phase: "14", title: "Security", status: "PARTIAL", findings: "institution_id scoping in service layer. Leadership/admin bypass documented. Cross-institution tests exist in audit scripts." },
  { phase: "14a", title: "Rate Limiting", status: "GAP", findings: "No dedicated rate limit on /marks/bulk identified. Telegram alerting exists for uptime." },
  { phase: "15", title: "Backup & Recovery", status: "PARTIAL", findings: "Manual VPS backups. No auto-backup before marks entry window documented." },
  { phase: "16", title: "Testing", status: "PARTIAL", findings: "scripts/test-merit-*, test-marks-entry-progress.js, audit-*.js exist. No full CI suite for all Phase 16 scenarios." },
  { phase: "17", title: "Documentation & Rollback", status: "THIS DOCUMENT", findings: "Rollback: redeploy prior cache-bust + PM2 restart; DB restore from mysqldump." },
  { phase: "18", title: "Final Acceptance", status: "NOT MET", findings: "See checklist in directive — several items partial (session QR, idempotency, full reconciliation, parent embargo)." }
];

const GAP_SUMMARY = [
  "125 registry modules in imis-exam-engine-registry.js — 118 are backend-only workspace scaffolds (Partial/Stub)",
  "exam_nominal_roll table used in code but NO CREATE TABLE migration in sql/migrations/",
  "Dual marks storage: exam_marks_records (production) vs exam_marks (legacy exam-marking.js bulk-upload)",
  "Dual moderation: exam_moderation_batches (workflow) vs mark_moderation_log (teacher→HOD→Deputy→Principal in exam-marking.js)",
  "Dual verification: exam_verification_records (workflow) vs mark_verification (legacy exam-marking.js)",
  "Bulk/Mobile/OCR marks entry — stub only in imis-exam-marking.js",
  "Digital script vault — stub in public/modules/examinations/exam-scripts.js",
  "GET /registration/active-banner returns hard-coded empty array (stub)",
  "Report Cards, Gradebook, Ranking tabs — placeholder renderResultsTab() only",
  "Phase 9 session QR/checksum/printable audit sheet — not built",
  "Phase 11 nightly reconciliation engine — scripts only (grade1-reconcile), no scheduler",
  "Phase 14a API rate limiting on marks save — not confirmed",
  "Parent/Learner portal results embargo trigger — not fully defined in code",
  "Teacher authorization auto-revoke on reassignment — manual via entry auth UI only",
  "Merit generation triple entry points: wfSvc.generateMeritList, meritListService, institutionMeritReportService",
  "Dashboard performance fallback chain: academic_marks → exam_marks_records → merit JSON → moderation JSON",
  "Dual MySQL (Docker vs host PM2) — operational risk for timetables/marks",
  "Idempotency keys on mark save — not implemented",
  "CBC Assessment + Communication + Analytics sidebar modules (29+) — removed/hidden, mostly Stub",
  "Additional route files: exam-engine.js (48), exam-planning.js (28), exam-creation-extended.js (16), exam-registration.js (11), exam-archives.js (10), exam-cbc.js (8), exam-result-database.js (8), exam-results.js (8), exam-comm.js (5), exam-results-hub.js (5), exam-ai.js (4), exam-analytics.js (3)"
];

function mdSection(title, level = 2) {
  return `${"#".repeat(level)} ${title}\n\n`;
}

function buildMarkdown(tables, routes) {
  let md = `# THE-IMIS — EXAMINATION & ASSESSMENT COMPLETE MODULE INVENTORY & FORENSIC AUDIT\n\n`;
  md += `**Institution:** Joel Omino Comprehensive School (IMIS 042/CS/001) and multi-institution scale  \n`;
  md += `**Generated:** ${new Date().toISOString()}  \n`;
  md += `**Scope:** Full Inventory Directive (Parts A–E) + Forensic Audit Directive (Phases 0–18)  \n`;
  md += `**Production path:** \`public/js/imis-exam-workflow-pipeline.js\` + \`src/services/examWorkflowPipelineService.js\`\n`;
  md += `**Registry:** \`imis-exam-engine-registry.js\` — **125 modules** (rev404)\n`;
  md += `**Auth guard:** \`src/utils/examRouteRoleGuard.js\` — levels view → moderate → approve → final\n\n`;
  md += `---\n\n`;

  md += mdSection("PART A — MODULE HIERARCHY MAP", 2);
  function walk(nodes, depth = 0) {
    nodes.forEach((n) => {
      const indent = "  ".repeat(depth);
      md += `${indent}- **${n.name}** — ${n.status || "Active"}\n`;
      if (n.parent) md += `${indent}  - Parent: ${n.parent}\n`;
      if (n.file) md += `${indent}  - Files: ${n.file}\n`;
      if (n.tables) md += `${indent}  - DB: ${n.tables}\n`;
      if (n.issues) md += `${indent}  - Observed issues: ${n.issues}\n`;
      md += `\n`;
      if (n.children) walk(n.children, depth + 1);
    });
  }
  walk(MODULE_TREE);

  md += mdSection("PART A (SUPPLEMENT) — 125 REGISTRY MODULES BY PILLAR", 2);
  md += `| Pillar (focusKey) | Count | Status summary |\n`;
  md += `|-------------------|-------|----------------|\n`;
  md += `| dashboard | 6 | Partial — KPI/chart dashboards |\n`;
  md += `| exam-planning | 5 | Active — curriculum, timetable, seating |\n`;
  md += `| session-reporting | 13 | Active — mapping, auth, registration, nominal roll |\n`;
  md += `| exam-generation | 10 | Mixed — generation Active; paper design Partial |\n`;
  md += `| marking-entry | 8 | Active — marks entry, moderation hub, malpractice |\n`;
  md += `| results-processing | 17 | Mixed — merit/scripts Active; gradebook/ranking Stub |\n`;
  md += `| cbc-assessment | 7 | Stub — removed from sidebar |\n`;
  md += `| communication | 6 | Stub — parent/learner comm removed |\n`;
  md += `| analytics | 11 | Partial/Stub — hidden from sidebar |\n`;
  md += `| ai-academic | 10 | Stub |\n`;
  md += `| archives | 5 | Partial |\n`;
  md += `| backend engines | 29 | Partial/Stub — workspace scaffolds |\n\n`;

  md += mdSection("PART B — DASHBOARD DATA RELAY MAP", 2);
  md += `| Dashboard | Widget | Data displayed | Source | Refresh | Issues |\n`;
  md += `|-----------|--------|----------------|--------|---------|--------|\n`;
  DASHBOARD_RELAY.forEach((r) => {
    md += `| ${r.dashboard} | ${r.widget} | ${r.data} | ${r.source} | ${r.refresh} | ${r.issues || "—"} |\n`;
  });
  md += `\n`;

  md += mdSection("PART C — DATABASE SCHEMA EXTRACT", 2);
  md += `**Tables identified:** ${tables.length}\n\n`;
  tables.forEach((t) => {
    md += `### ${t.name}\n`;
    md += `- **Migration source:** sql/migrations/${t.source}\n`;
    md += `- **Row count:** Run \`SELECT COUNT(*) FROM ${t.name}\` on production (not queried in this generator)\n`;
    const flags = [];
    if (!/PRIMARY KEY/i.test(t.ddl)) flags.push("NO PRIMARY KEY");
    if (!/institution_id/i.test(t.ddl)) flags.push("NO institution_id column");
    if (flags.length) md += `- **FLAGS:** ${flags.join("; ")}\n`;
    md += `\n\`\`\`sql\n${t.ddl}\n\`\`\`\n\n`;
  });

  md += mdSection("PART D — API ENDPOINT MAP", 2);
  md += `Base: \`/api/exam-engine/workflow\` (+ legacy \`/api/exam-engine/marks\`)\n\n`;
  md += `| Method | Path | Auth | Rate limit / Idempotency | Frontend caller |\n`;
  md += `|--------|------|------|---------------------------|------------------|\n`;
  routes.forEach((r) => {
    const auth = /marks|moderation|merit|entry-auth|malpractice/i.test(r.path) ? "view+institution scope; leadership for some merit sync" : "view+institution";
    const rl = /marks/i.test(r.path) ? "NOT CONFIRMED" : "—";
    const caller = /marks\/bulk/.test(r.path) ? "saveLearnerMarksFromRow, saveAllSavableMarks" :
      /merit-list/.test(r.path) ? "imis-merit-list-report, pipeline merit tabs" :
      /moderation/.test(r.path) ? "moderation tab, pushSavedMarksToModerationAndMerit" :
      /timetables/.test(r.path) ? "exam-timetabling tab" :
      /entry-auth/.test(r.path) ? "entry authorization tab" :
      "workflow pipeline tabs";
    md += `| ${r.method} | ${r.path} | ${auth} | ${rl} | ${caller} |\n`;
  });
  md += `\n`;

  md += mdSection("PART E — GAP SUMMARY", 2);
  GAP_SUMMARY.forEach((g, i) => { md += `${i + 1}. ${g}\n`; });
  md += `\n---\n\n`;

  md += mdSection("FORENSIC AUDIT DIRECTIVE — PHASES 0–18", 1);
  md += `| Phase | Title | Status | Findings |\n`;
  md += `|-------|-------|--------|----------|\n`;
  AUDIT_PHASES.forEach((p) => {
    md += `| ${p.phase} | ${p.title} | ${p.status} | ${p.findings} |\n`;
  });

  md += `\n## Data Flow Diagram (Phase 2)\n\n`;
  md += `\`\`\`\n`;
  md += `Learning Area Teacher\n`;
  md += `  → Marks Entry (exam-entry tab)\n`;
  md += `  → POST /api/exam-engine/workflow/marks/bulk\n`;
  md += `  → examWorkflowPipelineService.saveMarksBulk\n`;
  md += `  → exam_marks_records (SOURCE OF TRUTH)\n`;
  md += `  → scheduleProcessModeration → exam_moderation_batches.marks_json\n`;
  md += `  → merit-list generate/sync → exam_merit_lists.list_json\n`;
  md += `  → imis-merit-list-report.js (Provisional/Final Merit List UI)\n`;
  md += `  → imis-exam-script-report.js (Assessment Report)\n`;
  md += `  → imis-merit-grade-analytics.js (Analytics)\n`;
  md += `  → dashboard-api.js (Institution/Teacher KPIs)\n`;
  md += `  → Parent/Learner portals (embargo — partial)\n`;
  md += `  → Print/PDF/CSV exports\n`;
  md += `\`\`\`\n`;

  md += `\n## Phase 18 Acceptance Checklist\n\n`;
  const acceptance = [
    ["No learner mark disappears after save", "MET — exam_marks_records UPSERT"],
    ["No mark becomes 0/100 unless entered", "PARTIAL — validation exists; edge cases in moderation merge"],
    ["Marks Entry, Moderation, Merit, Reports, Analytics identical", "PARTIAL — requires moderation process after save"],
    ["Transaction-safe, idempotent, audited, synchronized saves", "PARTIAL — idempotency gap"],
    ["Every action traceable", "PARTIAL — trail for marks; not all exports"],
    ["Every session has serial + printable audit sheet", "GAP — email session number only v106"],
    ["No UX/terminology changed", "MET — surgical additions only"],
    ["Rollback documented", "MET — this document + deploy scripts"]
  ];
  acceptance.forEach(([item, status]) => { md += `- [${status.startsWith("MET") ? "x" : " "}] **${item}** — ${status}\n`; });

  return md;
}

function p(text, opts = {}) {
  return new Paragraph({
    heading: opts.heading,
    spacing: { after: 120 },
    children: [new TextRun({ text, bold: opts.bold, size: opts.size || 22 })]
  });
}

function buildDocx(md, tables, routes) {
  const children = [
    p("THE-IMIS — EXAMINATION & ASSESSMENT", { bold: true, size: 32 }),
    p("Complete Module Inventory & Forensic Audit Report"),
    p(`Generated: ${new Date().toLocaleString("en-GB")}`),
    p("Joel Omino Comprehensive School (042/CS/001) | Multi-institution IMIS"),
    new Paragraph({ children: [new PageBreak()] }),

    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("PART A — Module Hierarchy")] }),
    p("Primary production implementation: public/js/imis-exam-workflow-pipeline.js (~24,400 lines)"),
  ];

  function addModules(nodes, depth = 0) {
    nodes.forEach((n) => {
      children.push(new Paragraph({
        heading: depth === 0 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
        children: [new TextRun(`${n.name} [${n.status || "Active"}]`)]
      }));
      if (n.file) children.push(p(`Files: ${n.file}`));
      if (n.tables) children.push(p(`Database: ${n.tables}`));
      if (n.issues) children.push(p(`Observed issues: ${n.issues}`));
      if (n.children) addModules(n.children, depth + 1);
    });
  }
  addModules(MODULE_TREE);

  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("PART B — Dashboard Data Relay")] }));
  DASHBOARD_RELAY.forEach((r) => {
    children.push(p(`${r.dashboard} → ${r.widget}`, { bold: true }));
    children.push(p(`Data: ${r.data}`));
    children.push(p(`Source: ${r.source} | Refresh: ${r.refresh}`));
  });

  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("PART C — Database Schema")] }));
  children.push(p(`${tables.length} examination/assessment-related tables from SQL migrations.`));
  tables.forEach((t) => {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t.name)] }));
    children.push(p(`Source: sql/migrations/${t.source}`));
    children.push(new Paragraph({
      spacing: { after: 200 },
      children: [new TextRun({ text: t.ddl.slice(0, 3500) + (t.ddl.length > 3500 ? "…" : ""), font: "Courier New", size: 16 })]
    }));
  });

  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("PART D — API Endpoints")] }));
  children.push(p(`${routes.length} workflow routes at /api/exam-engine/workflow`));
  routes.forEach((r) => {
    children.push(p(`${r.method} ${r.path}`));
  });

  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("PART E — Gap Summary")] }));
  GAP_SUMMARY.forEach((g, i) => children.push(p(`${i + 1}. ${g}`)));

  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Forensic Audit — Phases 0–18")] }));
  AUDIT_PHASES.forEach((ph) => {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(`Phase ${ph.phase}: ${ph.title}`)] }));
    children.push(p(`Status: ${ph.status}`, { bold: true }));
    children.push(p(ph.findings));
  });

  return new Document({ sections: [{ properties: {}, children }] });
}

async function main() {
  fs.mkdirSync(path.dirname(OUT_MD), { recursive: true });
  const tables = extractCreateTables(path.join(ROOT, "sql", "migrations"));
  const routes = extractWorkflowRoutes();
  const md = buildMarkdown(tables, routes);
  fs.writeFileSync(OUT_MD, md, "utf8");
  console.log("Wrote", OUT_MD);

  const doc = buildDocx(md, tables, routes);
  const buf = await Packer.toBuffer(doc);
  fs.writeFileSync(OUT_DOCX, buf);
  console.log("Wrote", OUT_DOCX);
  console.log(`Tables: ${tables.length}, Routes: ${routes.length}, Gaps: ${GAP_SUMMARY.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
