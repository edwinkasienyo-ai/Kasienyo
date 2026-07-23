"use strict";

const fs = require("fs");
const path = require("path");
const { runDiagnostics, fetchRecentErrors } = require("./systemDiagnosticsService");

const LOG_CANDIDATES = [
  path.join(process.cwd(), "logs", "error.log"),
  path.join(process.cwd(), "logs", "app.log"),
  path.join(process.cwd(), "data", "error-intelligence.log")
];

const SAFE_AUTO_ACTIONS = new Set([
  "cache_rebuild",
  "permission_sync",
  "queue_recovery",
  "connection_retry"
]);

function readTail(filePath, maxBytes = 120000) {
  try {
    if (!fs.existsSync(filePath)) return "";
    const stat = fs.statSync(filePath);
    const start = Math.max(0, stat.size - maxBytes);
    const fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(stat.size - start);
    fs.readSync(fd, buffer, 0, buffer.length, start);
    fs.closeSync(fd);
    return buffer.toString("utf8");
  } catch (_) {
    return "";
  }
}

function collectLogCorpus() {
  const chunks = LOG_CANDIDATES.map((p) => readTail(p)).filter(Boolean);
  return chunks.join("\n---\n");
}

function scoreLogLines(errorText = "", corpus = "") {
  const needle = String(errorText || "").trim();
  if (!needle) return [];
  const tokens = needle
    .split(/\W+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4)
    .slice(0, 12);
  const lines = String(corpus || "")
    .split(/\r?\n/)
    .filter(Boolean);
  const scored = lines
    .map((line) => {
      const lower = line.toLowerCase();
      let score = 0;
      tokens.forEach((tok) => {
        if (lower.includes(tok.toLowerCase())) score += 1;
      });
      return { line, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);
  return scored;
}

async function analyzePastedError({ errorText = "", moduleKey = null, browserHint = null, user = null }) {
  const text = String(errorText || "").trim();
  if (!text) return { error: "error_text is required." };

  const corpus = collectLogCorpus();
  const matchedLogLines = scoreLogLines(text, corpus);
  const diagnostics = await runDiagnostics({
    description: text,
    moduleKey,
    browserHint,
    user
  });

  const safeActions = [];
  const lower = text.toLowerCase();
  if (/cache|stale|etag|304/.test(lower)) safeActions.push({ id: "cache_rebuild", label: "Rebuild application cache", safe: true });
  if (/permission|access denied|403|module right/.test(lower)) {
    safeActions.push({ id: "permission_sync", label: "Sync permission cache", safe: true });
  }
  if (/queue|sms|backlog|stuck/.test(lower)) {
    safeActions.push({ id: "queue_recovery", label: "Recover message queue pressure", safe: true });
  }
  if (/connect|econnrefused|timeout|mysql|redis/.test(lower)) {
    safeActions.push({ id: "connection_retry", label: "Retry database/redis connection", safe: true });
  }

  return {
    error_text: text,
    matched_log_lines: matchedLogLines,
    log_sources_checked: LOG_CANDIDATES.filter((p) => fs.existsSync(p)),
    diagnostics,
    safe_actions: safeActions.filter((a) => SAFE_AUTO_ACTIONS.has(a.id)),
    simulation_note:
      "Simulation mode returns planned actions only — no schema changes or bulk data mutations without admin approval."
  };
}

async function simulateSafeActions(actionIds = []) {
  const ids = (Array.isArray(actionIds) ? actionIds : [])
    .map((id) => String(id || "").trim())
    .filter((id) => SAFE_AUTO_ACTIONS.has(id));
  return {
    simulated: true,
    actions: ids.map((id) => ({
      id,
      outcome: "Would execute safe repair in production after explicit confirm.",
      destructive: false
    }))
  };
}

async function generateAnalysisReport(analysisResult = {}) {
  return {
    report_id: `ERR-${Date.now()}`,
    generated_at: new Date().toISOString(),
    summary: analysisResult?.diagnostics?.diagnosis || "No diagnosis available.",
    severity: analysisResult?.diagnostics?.severity || "unknown",
    suggested_steps: analysisResult?.diagnostics?.suggested_steps || [],
    matched_logs: (analysisResult?.matched_log_lines || []).slice(0, 10),
    safe_actions: analysisResult?.safe_actions || [],
    recent_errors: analysisResult?.diagnostics?.recent_errors || []
  };
}

module.exports = {
  analyzePastedError,
  simulateSafeActions,
  generateAnalysisReport,
  fetchRecentErrors,
  SAFE_AUTO_ACTIONS
};
