#!/usr/bin/env node
"use strict";
/**
 * HOI module audit — login as hoi.cs / hoi.ss and probe submodule API loads.
 * Run on VPS: node scripts/audit-hoi-module-clickthrough.js
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });

const fs = require("fs");
const path = require("path");

const BASE = process.env.AUDIT_BASE_URL || "http://127.0.0.1:5002";
const ACCOUNTS = [
  { username: "hoi.cs", label: "Comprehensive (900/CS/001)" },
  { username: "hoi.ss", label: "Senior Secondary (901/SS/001)" }
];
const PASSWORD = "Demo@2026";

const MODULE_PROBES = [
  { module: "dashboard-institution", apis: ["/api/dashboard/institution/summary"] },
  { module: "dashboard-finance", apis: ["/api/dashboard/finance/summary"] },
  { module: "dashboard-hr", apis: ["/api/dashboard/hr/summary"] },
  { module: "admission", apis: ["/api/admission/learners?limit=5", "/api/admission/streams"] },
  { module: "parent-management", apis: ["/api/module-gap/parent-management/overview"] },
  { module: "management-staff-service", apis: ["/api/teachers?limit=5", "/api/non-teaching-staff?limit=5"] },
  { module: "timetable-hub", apis: ["/api/timetable/teacher?limit=5", "/api/timetable/allocation/summary"] },
  { module: "teacher-professional", apis: ["/api/professional-documents/documents?limit=5"] },
  { module: "hr-staff-hub", apis: ["/api/module-gap/hr-staff-hub/overview"] },
  { module: "vacancies-hub", apis: ["/api/module-gap/vacancies-hub/dashboard"] },
  { module: "leave-recovery-hub", apis: ["/api/leave-recovery/leave/dashboard", "/api/leave-recovery/recovery/dashboard"] },
  { module: "system-cbc-editor", apis: ["/api/exam-engine/workflow/batches?limit=5", "/api/exam-engine/curriculum/catalog?limit=5"] },
  { module: "assignments-hub", apis: ["/api/assignments?limit=5", "/api/assignments/dashboard"] },
  { module: "learner-attendance-management", apis: ["/api/learner-attendance-management/dashboard", "/api/learner-attendance-management/daily-register?limit=5"] },
  { module: "staff-workforce-management", apis: ["/api/attendance-ecosystem/class-register?limit=5"] },
  { module: "learner-daily-register", apis: ["/api/attendance/learners?limit=5"] },
  { module: "misconduct-track", apis: ["/api/misconduct/incidents", "/api/misconduct/offences", "/api/misconduct/stats"] },
  { module: "hr-leave", apis: ["/api/hr/leave-requests?limit=5"] },
  { module: "finance-fee-status", apis: ["/api/finance/fee-structures?limit=5", "/api/finance/fee-payments?limit=5"] },
  { module: "procurement-hub", apis: ["/api/module-gap/procurement-hub/overview"] },
  { module: "stores-inventory-management", apis: ["/api/module-gap/stores-inventory-management/overview"] },
  { module: "institutional-registers", apis: ["/api/institutional-registers?limit=5"] },
  { module: "library-management", apis: ["/api/module-gap/library-management/catalog"] },
  { module: "laboratory-management", apis: ["/api/laboratory/resources?limit=5", "/api/laboratory/practical-requests?limit=5"] },
  { module: "ict-management", apis: ["/api/ict/duty-devotion?limit=5", "/api/module-gap/ict-management/assets"] },
  { module: "hostel-management", apis: ["/api/module-gap/hostel-management/overview"] },
  { module: "transport-management", apis: ["/api/module-gap/transport-management/overview"] },
  { module: "communication-announcements", apis: ["/api/communication/announcements?limit=5"] },
  { module: "comms-center", apis: ["/api/module-gap/comms-center/overview"] },
  { module: "event-management", apis: ["/api/module-gap/event-management/overview"] },
  { module: "welfare-members", apis: ["/api/welfare/members?limit=5", "/api/welfare/contributions?limit=5", "/api/welfare/loans?limit=5"] },
  { module: "governance-hub", apis: ["/api/governance/bom/meetings", "/api/governance/policy/policies", "/api/governance/risk/register"] },
  { module: "content-management", apis: ["/api/content/circulars?limit=5"] },
  { module: "enterprise-security", apis: ["/api/security/users?limit=5", "/api/security/audit-logs?limit=5"] },
  { module: "enterprise-registration", apis: ["/api/institution/users?limit=5"] },
  { module: "system-recycle-bin", apis: ["/api/recycle-bin?limit=5"] }
];

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let body = text;
  try { body = JSON.parse(text); } catch (_) { /* keep text */ }
  return { status: res.status, ok: res.ok, body };
}

async function login(username) {
  const res = await fetchJson(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: PASSWORD })
  });
  if (!res.ok) throw new Error(`Login failed for ${username}: ${res.status} ${JSON.stringify(res.body)}`);
  const token = res.body?.token;
  if (!token) throw new Error(`No token for ${username}`);
  return token;
}

async function probeAccount(account) {
  const token = await login(account.username);
  const auth = { Authorization: `Bearer ${token}` };
  const results = [];

  for (const probe of MODULE_PROBES) {
    for (const api of probe.apis) {
      const url = `${BASE}${api}`;
      try {
        const res = await fetchJson(url, { headers: auth });
        const errMsg = typeof res.body === "object" && res.body?.error ? res.body.error : null;
        results.push({
          account: account.username,
          module: probe.module,
          api,
          status: res.status,
          ok: res.ok,
          error: errMsg || (!res.ok ? String(res.body).slice(0, 200) : null)
        });
      } catch (err) {
        results.push({
          account: account.username,
          module: probe.module,
          api,
          status: 0,
          ok: false,
          error: err.message
        });
      }
    }
  }
  return results;
}

(async () => {
  console.log(`[audit] Base URL: ${BASE}`);
  const all = [];
  for (const account of ACCOUNTS) {
    console.log(`[audit] Probing ${account.username} (${account.label})…`);
    try {
      const rows = await probeAccount(account);
      all.push(...rows);
    } catch (err) {
      console.error(`[audit] Account ${account.username} failed:`, err.message);
      all.push({ account: account.username, module: "*", api: "*", status: 0, ok: false, error: err.message });
    }
  }

  const failures = all.filter((r) => !r.ok);
  const realFailures = failures.filter((f) => f.status === 404 || f.status >= 500);
  const reportPath = path.join(__dirname, "../reports/hoi-module-audit.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify({ generated_at: new Date().toISOString(), total: all.length, failures: failures.length, results: all }, null, 2));

  console.log(`\n=== HOI MODULE AUDIT ===`);
  console.log(`Total probes: ${all.length}`);
  console.log(`Failures (all): ${failures.length}`);
  console.log(`Failures (404/5xx): ${realFailures.length}`);
  if (realFailures.length) {
    console.log("\n--- CRITICAL FAILURES ---");
    realFailures.forEach((f) => {
      console.log(`${f.account} | ${f.module} | ${f.api} | ${f.status} | ${f.error || "HTTP error"}`);
    });
  }
  if (failures.length && !realFailures.length) {
    console.log("\n--- NON-CRITICAL (401/403 expected for some probes) ---");
    failures.slice(0, 10).forEach((f) => {
      console.log(`${f.account} | ${f.module} | ${f.api} | ${f.status}`);
    });
  }
  console.log(`\nReport: ${reportPath}`);
  process.exit(realFailures.length ? 1 : 0);
})().catch((err) => {
  console.error("[audit] Fatal:", err.message || err);
  process.exit(1);
});
