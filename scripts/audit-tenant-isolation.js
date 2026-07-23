#!/usr/bin/env node
"use strict";
/**
 * Phase 1 — Multi-tenant isolation audit.
 * Run: node scripts/audit-tenant-isolation.js
 * Output: scripts/reports/tenant-isolation-audit.json
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const REPORT_DIR = path.join(__dirname, "reports");
const REPORT_PATH = path.join(REPORT_DIR, "tenant-isolation-audit.json");

const TENANT_TABLE_HINTS = [
  "learners", "staff", "users", "exam_", "mark", "merit", "batch", "nominal",
  "attendance", "finance", "fee", "payroll", "admission", "curriculum", "cbc",
  "timetable", "lesson", "leave", "recycle", "audit", "activity", "portal",
  "institution_", "learner_", "teacher_", "parent_", "guardian", "assessment",
  "workflow", "moderation", "result", "gradebook", "transcript", "communication"
];

const GLOBAL_TABLE_ALLOWLIST = new Set([
  "institutions", "system_", "countries", "counties", "modules", "permissions",
  "roles", "otp_", "platform_", "enterprise_", "schema_migrations", "migrations",
  "demo_", "seed_", "cbc_catalog", "national_", "curriculum_catalog",
  "institution_applicants", "institution_applications"
]);

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const full = path.join(dir, name);
    try {
      if (fs.statSync(full).isDirectory()) walk(full, acc);
      else if (/\.(js|sql|mjs)$/.test(name)) acc.push(full);
    } catch (_) { /* skip */ }
  }
  return acc;
}

function readSafe(p) {
  try { return fs.readFileSync(p, "utf8"); } catch { return ""; }
}

function extractTables(content) {
  const tables = new Map();
  const re = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`']?(\w+)[`']?\s*\(([\s\S]*?)\)\s*(?:ENGINE|;)/gi;
  let m;
  while ((m = re.exec(content))) {
    const name = m[1].toLowerCase();
    const body = m[2];
    const hasInstitution = /institution_id/i.test(body);
    const hasTenant = /tenant_id/i.test(body);
    tables.set(name, { hasInstitution, hasTenant, scoped: hasInstitution || hasTenant });
  }
  return tables;
}

function isLikelyTenantTable(name) {
  const n = name.toLowerCase();
  if (GLOBAL_TABLE_ALLOWLIST.has(n)) return false;
  if (GLOBAL_TABLE_ALLOWLIST.has(n.split("_")[0] + "_")) return false;
  return TENANT_TABLE_HINTS.some((h) => n.includes(h));
}

function auditQueries(file, content) {
  const findings = [];
  const lines = content.split("\n");
  const sqlRe = /(?:query|dbQuery|pool\.query)\s*\(\s*[`'"]([\s\S]*?)[`'"]/g;
  let match;
  while ((match = sqlRe.exec(content))) {
    const sql = match[1].replace(/\s+/g, " ").trim();
    const upper = sql.toUpperCase();
    if (!/^(SELECT|UPDATE|DELETE|INSERT)/.test(upper)) continue;
    const tableMatch = upper.match(/(?:FROM|INTO|UPDATE|JOIN)\s+[`']?(\w+)[`']?/);
    if (!tableMatch) continue;
    const table = tableMatch[1].toLowerCase();
    if (!isLikelyTenantTable(table)) continue;
    if (/INSTITUTION_ID|tenant_id/i.test(sql)) continue;
    if (/WHERE\s+id\s*=\s*\?/i.test(sql) && /learners|users|staff/i.test(table)) {
      findings.push({
        severity: "high",
        file: path.relative(ROOT, file),
        table,
        reason: "ID-only filter on tenant table — verify ID is institution-scoped",
        snippet: sql.slice(0, 160)
      });
      continue;
    }
    if (/SELECT\s+COUNT/i.test(upper) && !/WHERE/i.test(upper)) continue;
    findings.push({
      severity: "medium",
      file: path.relative(ROOT, file),
      table,
      reason: "Tenant-likely table query without institution_id filter",
      snippet: sql.slice(0, 160)
    });
  }
  return findings;
}

function auditRoutes(content, file) {
  const gaps = [];
  const routeRe = /app\.(get|post|put|patch|delete)\s*\(\s*["']([^"']+)["']/g;
  let m;
  while ((m = routeRe.exec(content))) {
    const endpoint = m[2];
    if (!/\/api\//.test(endpoint)) continue;
    const start = m.index;
    const block = content.slice(start, start + 2500);
    const hasAuth = /\bauth\b/.test(block);
    const hasScope = /resolvePlatformServiceInstitutionScope|assertInstitutionScopeAccess|resolveInstitution|institution_id/i.test(block);
    if (hasAuth && !hasScope && /\/api\/(learners|staff|exam|marks|merit|dashboard|admission|finance|attendance)/i.test(endpoint)) {
      gaps.push({
        severity: "review",
        file: path.relative(ROOT, file),
        endpoint,
        reason: "Authenticated route on tenant data path — manual scope review required"
      });
    }
  }
  return gaps;
}

const files = walk(ROOT);
const schemaSources = files.filter((f) =>
  /server\.js$|schemaGuards|examPhaseTables/i.test(f) && !/backups[\\/]/i.test(f)
);
const codeSources = files.filter((f) =>
  /^routes[\\/]/.test(path.relative(ROOT, f)) || /^src[\\/]/.test(path.relative(ROOT, f))
);

const allTables = new Map();
for (const f of schemaSources) {
  const content = readSafe(f);
  for (const [name, meta] of extractTables(content)) {
    allTables.set(name, { ...meta, sources: [...(allTables.get(name)?.sources || []), path.relative(ROOT, f)] });
  }
}

const tenantTables = [];
const missingScope = [];
for (const [name, meta] of allTables) {
  if (!isLikelyTenantTable(name)) continue;
  tenantTables.push(name);
  if (!meta.scoped) {
    missingScope.push({ table: name, sources: meta.sources || [] });
  }
}

const queryFindings = [];
const routeFindings = [];
for (const f of codeSources) {
  const content = readSafe(f);
  if (!content) continue;
  queryFindings.push(...auditQueries(f, content));
  if (/^routes[\\/]/.test(path.relative(ROOT, f))) {
    routeFindings.push(...auditRoutes(content, f));
  }
}

const scopeResolverRefs = files.reduce((n, f) => {
  const c = readSafe(f);
  return n + (c.match(/resolvePlatformServiceInstitutionScope/g) || []).length;
}, 0);

const institutionIdRefs = files.reduce((n, f) => {
  const c = readSafe(f);
  return n + (c.match(/institution_id/gi) || []).length;
}, 0);

const highQueries = queryFindings.filter((q) => q.severity === "high");
const mediumQueries = queryFindings.filter((q) => q.severity === "medium");

const report = {
  generated_at: new Date().toISOString(),
  phase: 1,
  summary: {
    tables_discovered: allTables.size,
    tenant_likely_tables: tenantTables.length,
    tenant_tables_missing_institution_id: missingScope.length,
    institution_id_references_in_codebase: institutionIdRefs,
    scope_resolver_references: scopeResolverRefs,
    query_findings_high: highQueries.length,
    query_findings_medium: mediumQueries.length,
    route_review_items: routeFindings.length,
    phase1_gate: missingScope.length === 0 && highQueries.length === 0 ? "PASS_WITH_REVIEW" : "GAPS_FOUND"
  },
  tables_missing_institution_id: missingScope,
  query_findings: queryFindings.slice(0, 200),
  route_review: routeFindings.slice(0, 100),
  protections_present: [
    "resolvePlatformServiceInstitutionScope() in app.js",
    "assertInstitutionScopeAccess() for cross-institution blocks",
    "hoiPeerIsolationService.js for dual-HOI peer isolation",
    "examRouteRoleGuard.js for exam workflow roles",
    "cacheService uses institution-scoped namespaces for merit reports"
  ],
  recommendations: [
    missingScope.length ? "Add institution_id to tables listed in tables_missing_institution_id before multi-school onboarding." : null,
    highQueries.length ? "Review high-severity query findings — ID-only filters must verify institution ownership." : null,
    "Enable Redis (Phase 0) before horizontal scaling — sessions/cache must be shared across PM2 instances.",
    "Do not onboard beyond pilot (5-10 schools) until Phase 3 load test passes.",
    "Run this audit again after each major schema change."
  ].filter(Boolean)
};

fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));

console.log("=== THE-IMIS Phase 1 Tenant Isolation Audit ===");
console.log("Tables discovered:", report.summary.tables_discovered);
console.log("Tenant-likely tables:", report.summary.tenant_likely_tables);
console.log("Missing institution_id column:", report.summary.tenant_tables_missing_institution_id);
console.log("institution_id refs in codebase:", report.summary.institution_id_references_in_codebase);
console.log("Scope resolver refs:", report.summary.scope_resolver_references);
console.log("Query findings (high/medium):", highQueries.length, "/", mediumQueries.length);
console.log("Route items for manual review:", report.summary.route_review_items);
console.log("Phase 1 gate:", report.summary.phase1_gate);
console.log("Report:", REPORT_PATH);
if (missingScope.length) {
  console.log("\nTables missing institution_id:");
  missingScope.slice(0, 15).forEach((t) => console.log(" -", t.table));
}
if (highQueries.length) {
  console.log("\nHigh-severity query samples:");
  highQueries.slice(0, 5).forEach((q) => console.log(` - ${q.file}: ${q.table} — ${q.snippet.slice(0, 80)}`));
}
