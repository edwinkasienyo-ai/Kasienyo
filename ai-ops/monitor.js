#!/usr/bin/env node
"use strict";

/**
 * IMIS AI Ops — separate lightweight monitor (safe auto-repair whitelist only).
 * Run: node ai-ops/monitor.js
 * Docker: see deploy/docker-compose.monitoring.yml (ai-ops service)
 */

require("dotenv").config({ path: process.env.IMIS_ENV_FILE || ".env" });

const os = require("os");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

const INTERVAL_MS = Math.max(30000, Number(process.env.AI_OPS_INTERVAL_MS || 60000));
const APP_HEALTH_URL = process.env.AI_OPS_HEALTH_URL || "http://127.0.0.1/api/health";
const ALERT_WEBHOOK = String(process.env.AI_OPS_ALERT_WEBHOOK || process.env.WATCHDOG_WEBHOOK_URL || "").trim();
const APP_CONTAINER = process.env.AI_OPS_APP_CONTAINER || "imis_app";
const REDIS_CONTAINER = process.env.AI_OPS_REDIS_CONTAINER || "imis_redis";

const state = {
  apiFails: 0,
  lastAlertAt: 0,
  lastDailyReportAt: 0,
  repairs: []
};

function log(msg, extra) {
  const line = `[ai-ops ${new Date().toISOString()}] ${msg}`;
  // eslint-disable-next-line no-console
  console.log(extra ? `${line} ${JSON.stringify(extra)}` : line);
}

async function sendAlert(title, body) {
  const now = Date.now();
  if (now - state.lastAlertAt < 120000) return;
  state.lastAlertAt = now;
  log(`ALERT: ${title}`, { body });
  if (!ALERT_WEBHOOK) return;
  try {
    await fetch(ALERT_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body, ts: new Date().toISOString() })
    });
  } catch (err) {
    log("Webhook failed", { error: err.message });
  }
}

async function dockerExec(container, cmd) {
  await execFileAsync("docker", ["exec", container, ...cmd], { timeout: 15000 });
}

async function dockerRestart(container) {
  await execFileAsync("docker", ["restart", container], { timeout: 60000 });
  state.repairs.push({ action: "docker_restart", target: container, at: new Date().toISOString() });
}

async function checkCpu() {
  const load = os.loadavg()[0];
  const cores = os.cpus().length || 1;
  if (load > cores * 0.85) {
    await sendAlert("High CPU load", `load1=${load.toFixed(2)} cores=${cores}`);
    return false;
  }
  return true;
}

async function checkMemory() {
  const free = os.freemem();
  const total = os.totalmem();
  const pctFree = (free / total) * 100;
  if (pctFree < 8) {
    await sendAlert("Low memory", `free=${Math.round(pctFree)}%`);
    return false;
  }
  return true;
}

async function checkDisk() {
  try {
    const { stdout } = await execFileAsync("df", ["-h", "/"], { timeout: 5000 });
    const line = stdout.split("\n")[1] || "";
    const usedPct = parseInt(String(line).replace(/.*?(\d+)%.*/, "$1"), 10);
    if (usedPct > 85) {
      await sendAlert("Disk usage high", `root=${usedPct}%`);
      return false;
    }
  } catch (_) {
    /* ignore on Windows dev */
  }
  return true;
}

async function checkApiHealth() {
  try {
    const res = await fetch(APP_HEALTH_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.apiFails = 0;
    return true;
  } catch (err) {
    state.apiFails += 1;
    if (state.apiFails >= 3) {
      await sendAlert("API health failing", `${state.apiFails}x: ${err.message}`);
      try {
        await dockerRestart(APP_CONTAINER);
        log("Auto-repair: restarted app container");
        state.apiFails = 0;
      } catch (repairErr) {
        log("Auto-repair failed", { error: repairErr.message });
      }
    }
    return false;
  }
}

async function checkRedisHealth() {
  try {
    await dockerExec(REDIS_CONTAINER, ["redis-cli", "ping"]);
    return true;
  } catch (err) {
    await sendAlert("Redis down", err.message);
    try {
      await dockerRestart(REDIS_CONTAINER);
      log("Auto-repair: restarted redis container");
    } catch (repairErr) {
      log("Redis restart failed", { error: repairErr.message });
    }
    return false;
  }
}

async function checkSslExpiry() {
  const domain = process.env.AI_OPS_SSL_DOMAIN || "www.theimis.com";
  try {
    const { stdout } = await execFileAsync(
      "bash",
      ["-lc", `echo | openssl s_client -servername ${domain} -connect ${domain}:443 2>/dev/null | openssl x509 -noout -enddate`],
      { timeout: 15000 }
    );
    const match = stdout.match(/notAfter=(.+)/);
    if (match) {
      const days = (new Date(match[1]) - Date.now()) / 86400000;
      if (days < 14) await sendAlert("SSL expiring soon", `${domain} in ${Math.floor(days)} days`);
    }
  } catch (_) {
    /* optional on dev */
  }
}

async function checkBackupStatus() {
  const backupDir = process.env.BACKUP_DIR || "/var/www/imis/backups";
  try {
    const { stdout } = await execFileAsync("bash", ["-lc", `find '${backupDir}' -type f -mtime -2 | head -1`], { timeout: 5000 });
    if (!stdout.trim()) {
      await sendAlert("Backup missing", `No backup file in ${backupDir} within 48h`);
      return false;
    }
  } catch (_) {
    /* ignore */
  }
  return true;
}

async function runChecks() {
  await checkCpu();
  await checkMemory();
  await checkDisk();
  await checkApiHealth();
  await checkRedisHealth();
  await checkSslExpiry();
  await checkBackupStatus();

  const hour = new Date().getHours();
  if (hour === 7 && Date.now() - state.lastDailyReportAt > 3600000) {
    state.lastDailyReportAt = Date.now();
    log("Daily summary", { repairs: state.repairs.slice(-20) });
    state.repairs = [];
  }
}

async function main() {
  log("AI Ops monitor started", { intervalMs: INTERVAL_MS, healthUrl: APP_HEALTH_URL });
  for (;;) {
    try {
      await runChecks();
    } catch (err) {
      log("Check cycle error", { error: err.message });
    }
    await new Promise((r) => setTimeout(r, INTERVAL_MS));
  }
}

main().catch((err) => {
  console.error("[ai-ops] fatal:", err);
  process.exit(1);
});
