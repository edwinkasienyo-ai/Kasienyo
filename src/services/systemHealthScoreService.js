"use strict";

const os = require("os");
const fs = require("fs");
const path = require("path");
const redisService = require("./redisService");

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function scoreFromRatio(ratio, weight) {
  if (ratio >= 1) return weight;
  if (ratio <= 0) return 0;
  return Math.round(weight * ratio);
}

async function getBackupRecencyScore(maxWeight = 15) {
  const backupDir = process.env.BACKUP_DIR || path.join(process.cwd(), "backups");
  try {
    const files = fs.readdirSync(backupDir).filter((f) => /\.(sql|gz|tar)/i.test(f));
    if (!files.length) return { score: 0, detail: "No backups found" };
    const newest = files
      .map((f) => ({ f, m: fs.statSync(path.join(backupDir, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m)[0];
    const ageHours = (Date.now() - newest.m) / 3600000;
    if (ageHours <= 26) return { score: maxWeight, detail: `Latest backup ${newest.f} (${Math.round(ageHours)}h ago)` };
    if (ageHours <= 72) return { score: Math.round(maxWeight * 0.5), detail: `Backup stale: ${Math.round(ageHours)}h` };
    return { score: 0, detail: `Backup very stale: ${Math.round(ageHours)}h` };
  } catch (_) {
    return { score: Math.round(maxWeight * 0.3), detail: "Backup dir not readable (dev OK)" };
  }
}

async function buildSystemHealthScore(query) {
  const weights = {
    uptime: 20,
    api: 20,
    db: 20,
    redis: 10,
    backup: 15,
    resources: 15
  };

  const factors = [];
  let total = 0;

  const uptimeSec = os.uptime();
  const uptimeScore = scoreFromRatio(Math.min(uptimeSec / 86400, 1), weights.uptime);
  total += uptimeScore;
  factors.push({
    key: "uptime",
    label: "Server uptime",
    score: uptimeScore,
    max: weights.uptime,
    recommendation: uptimeSec < 3600 ? "Recent reboot — watch for recurring crashes" : null
  });

  let apiLatencyMs = 0;
  let apiOk = true;
  const t0 = Date.now();
  try {
    if (typeof query === "function") {
      await query("SELECT 1 AS ok");
    }
    apiLatencyMs = Date.now() - t0;
  } catch (err) {
    apiOk = false;
    apiLatencyMs = Date.now() - t0;
    factors.push({
      key: "api",
      label: "API / DB probe",
      score: 0,
      max: weights.api,
      recommendation: `DB probe failed: ${err.message}`
    });
  }
  if (apiOk) {
    const apiRatio = apiLatencyMs <= 200 ? 1 : apiLatencyMs <= 1000 ? 0.7 : apiLatencyMs <= 3000 ? 0.4 : 0.1;
    const apiScore = scoreFromRatio(apiRatio, weights.api);
    total += apiScore;
    factors.push({
      key: "api",
      label: "API / DB latency",
      score: apiScore,
      max: weights.api,
      detail: `${apiLatencyMs}ms`,
      recommendation: apiLatencyMs > 1000 ? "Investigate slow queries and indexes" : null
    });
  }

  let dbScore = weights.db;
  try {
    if (typeof query === "function") {
      const rows = await query("SHOW STATUS LIKE 'Threads_connected'");
      const threads = Number(rows?.[0]?.Value || 0);
      const maxRows = await query("SHOW VARIABLES LIKE 'max_connections'");
      const maxConn = Number(maxRows?.[0]?.Value || 150);
      const ratio = threads / maxConn;
      if (ratio > 0.8) {
        dbScore = Math.round(weights.db * 0.4);
        factors.push({
          key: "db",
          label: "Database connections",
          score: dbScore,
          max: weights.db,
          detail: `${threads}/${maxConn}`,
          recommendation: "Connection pool near limit — tune max_connections or fix leaks"
        });
      } else {
        factors.push({
          key: "db",
          label: "Database connections",
          score: dbScore,
          max: weights.db,
          detail: `${threads}/${maxConn}`
        });
      }
    }
  } catch (_) {
    dbScore = Math.round(weights.db * 0.5);
    factors.push({ key: "db", label: "Database", score: dbScore, max: weights.db });
  }
  total += dbScore;

  const redisHealth = await redisService.getHealth();
  const redisScore = redisHealth.ok ? weights.redis : Math.round(weights.redis * 0.5);
  total += redisScore;
  factors.push({
    key: "redis",
    label: "Redis cache",
    score: redisScore,
    max: weights.redis,
    detail: redisHealth.backend,
    recommendation: !redisHealth.ok ? "Redis degraded — app uses in-memory fallback" : null
  });

  const backup = await getBackupRecencyScore(weights.backup);
  total += backup.score;
  factors.push({
    key: "backup",
    label: "Backup recency",
    score: backup.score,
    max: weights.backup,
    detail: backup.detail,
    recommendation: backup.score < weights.backup ? "Run deploy/backup-cron.sh daily" : null
  });

  const freePct = (os.freemem() / os.totalmem()) * 100;
  const load = os.loadavg()[0];
  const cores = os.cpus().length || 1;
  let resRatio = 1;
  if (freePct < 10) resRatio -= 0.4;
  if (load > cores * 0.8) resRatio -= 0.3;
  resRatio = clamp(resRatio, 0, 1);
  const resScore = scoreFromRatio(resRatio, weights.resources);
  total += resScore;
  factors.push({
    key: "resources",
    label: "CPU / memory headroom",
    score: resScore,
    max: weights.resources,
    detail: `mem free ${freePct.toFixed(1)}%, load ${load.toFixed(2)}/${cores}`,
    recommendation: resScore < weights.resources * 0.6 ? "Consider Phase 2 tuning or log rotation" : null
  });

  return {
    score: clamp(total, 0, 100),
    grade: total >= 85 ? "healthy" : total >= 65 ? "watch" : "at_risk",
    factors,
    generated_at: new Date().toISOString()
  };
}

module.exports = { buildSystemHealthScore };
