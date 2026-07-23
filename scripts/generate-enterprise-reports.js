#!/usr/bin/env node
"use strict";

require("dotenv").config({ path: ".env.local" });
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { runFullPlatformAudit } = require("../src/services/enterpriseAuditService");

const OUT = path.join(__dirname, "..", "docs", "reports");

function mdSection(title, body) {
  return `## ${title}\n\n${body}\n\n`;
}

function statusIcon(s) {
  if (s === "ready") return "Ready";
  if (s === "partial") return "Partial";
  return "Planned";
}

(async () => {
  const audit = await runFullPlatformAudit();
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  const phaseTable = Object.entries(audit.phases || {})
    .map(([key, row]) => `| ${key.replace(/_/g, " ")} | ${statusIcon(row.status)} | ${row.note || ""} |`)
    .join("\n");

  const readiness = audit.readiness || {};
  const readinessTable = Object.entries(readiness)
    .map(([k, v]) => `| ${k} | ${v ? "Yes" : "No"} |`)
    .join("\n");

  const master = `# THE-IMIS Enterprise Reports

Generated: ${audit.audited_at}
Build: ${audit.build_stamp}
NODE_ENV: ${audit.node_env}

${mdSection("Phase status (Parts 1–17)", `| Phase | Status | Note |\n|-------|--------|------|\n${phaseTable}`)}

${mdSection("Readiness summary", `| Area | Ready |\n|------|-------|\n${readinessTable}`)}

${mdSection("Recommendations", (audit.recommendations || []).map((r) => `- ${r}`).join("\n") || "None.")}

See docs/ENTERPRISE-MASTER-PLAN.md for implementation roadmap.
`;

  fs.writeFileSync(path.join(OUT, "FULL-PLATFORM-AUDIT.md"), master, "utf8");

  const reports = {
    "SECURITY-READINESS.md": readiness.security,
    "SCALABILITY-READINESS.md": readiness.scalability,
    "API-STABILITY.md": readiness.api_stability,
    "DEPLOYMENT-READINESS.md": readiness.deployment,
    "FAILOVER-READINESS.md": readiness.failover,
    "MULTI-TENANT-READINESS.md": readiness.multi_tenant,
    "CLOUD-READINESS.md": readiness.cloud,
    "PERFORMANCE-READINESS.md": readiness.performance
  };

  Object.entries(reports).forEach(([file, ok]) => {
    fs.writeFileSync(
      path.join(OUT, file),
      `# ${file.replace(".md", "").replace(/-/g, " ")}\n\nStatus: **${ok ? "READY" : "IN PROGRESS"}**\n\nGenerated: ${audit.audited_at}\n`,
      "utf8"
    );
  });

  fs.writeFileSync(path.join(OUT, "audit-snapshot.json"), JSON.stringify(audit, null, 2), "utf8");
  console.log("[enterprise-reports] Written to docs/reports/");
})().catch((err) => {
  console.error("[enterprise-reports] failed:", err.message);
  process.exitCode = 1;
});
