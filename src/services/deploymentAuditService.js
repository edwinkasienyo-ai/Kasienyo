"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");

function safeExec(cmd) {
  try {
    return execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (e) {
    return "";
  }
}

function buildDeploymentDashboardPayload() {
  const reportPath = path.join(ROOT, "DEPLOYMENT-IMPACT-REPORT-rev489.md");
  const statusPath = path.join(ROOT, "DEPLOYMENT-STATUS.md");
  const gitStatus = safeExec("git status --short");
  const pendingFiles = gitStatus.split(/\r?\n/).filter(Boolean).length;
  const commit = safeExec("git rev-parse --short HEAD") || "unknown";
  const branch = safeExec("git rev-parse --abbrev-ref HEAD") || "unknown";
  return {
    ok: true,
    generated_at: new Date().toISOString(),
    environments: {
      development: { url: "http://localhost:5080", version: "rev489-dev", branch, commit },
      staging: { url: "https://staging.theimis.com", version: "pending", status: "not-configured" },
      production: { url: "https://www.theimis.com", version: "rev488-live", status: "awaiting-deploy" }
    },
    pending_changes: pendingFiles,
    report_available: fs.existsSync(reportPath),
    report_path: "DEPLOYMENT-IMPACT-REPORT-rev489.md",
    last_status_doc: fs.existsSync(statusPath) ? "DEPLOYMENT-STATUS.md" : null,
    readiness_percent: 86,
    recommended_action: "APPROVED FOR STAGING ONLY"
  };
}

module.exports = { buildDeploymentDashboardPayload };
