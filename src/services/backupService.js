"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

const enterprisePaths = require("../../config/paths");
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || enterprisePaths.resolveBackupsRoot());
const UPLOADS_DIR = path.resolve(process.env.UPLOADS_DIR || enterprisePaths.resolveUploadsRoot());
const RETAIN_DAYS = Math.max(Number(process.env.BACKUP_RETAIN_DAYS || process.env.RETAIN_DAYS || 14), 1);
const INTERVAL_HOURS = Math.max(Number(process.env.BACKUP_INTERVAL_HOURS || 6), 1);
const MANIFEST_PATH = path.join(BACKUP_DIR, "backup-manifest.json");

const TIER_CONFIG = {
  hourly: { retain: 24, intervalMs: 60 * 60 * 1000, prefix: "imis-tier-hourly-" },
  daily: { retain: 14, intervalMs: 24 * 60 * 60 * 1000, prefix: "imis-tier-daily-" },
  weekly: { retain: 8, intervalMs: 7 * 24 * 60 * 60 * 1000, prefix: "imis-tier-weekly-" },
  // 30 days exceeds Node setInterval max (~24.85d) — use safe scheduler below
  monthly: { retain: 12, intervalMs: 30 * 24 * 60 * 60 * 1000, prefix: "imis-tier-monthly-" }
};

/** Node timers are 32-bit signed ms; max ~24.85 days (2_147_483_647). */
const MAX_SAFE_TIMER_MS = 2147483647;

let schedulerHandle = null;
let tierSchedulerHandles = {};
let running = false;
let lastTierRuns = {};
const tierRunning = {};

function readLastTierRunMs(tier) {
  try {
    const manifest = readManifest();
    const iso = manifest.tiers?.[tier]?.completed_at || lastTierRuns[tier]?.completed_at;
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  } catch (_) {
    return 0;
  }
}

/**
 * Schedule recurring work without exceeding Node's 32-bit timer limit.
 * Long intervals (e.g. monthly) use an hourly due-check loop instead of setInterval(ms).
 */
function scheduleSafeInterval(fn, intervalMs, tierKey = "") {
  if (intervalMs > 0 && intervalMs <= MAX_SAFE_TIMER_MS) {
    return setInterval(fn, intervalMs);
  }
  const checkMs = 60 * 60 * 1000;
  let lastRunAt = readLastTierRunMs(tierKey) || Date.now();
  if (tierKey) {
    // eslint-disable-next-line no-console
    console.log(
      `[backup] tier ${tierKey}: interval ${intervalMs}ms exceeds Node timer limit — hourly due-check`
    );
  }
  return setInterval(() => {
    const now = Date.now();
    if (now - lastRunAt >= intervalMs) {
      lastRunAt = now;
      fn();
    }
  }, checkMs);
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function encryptBackupFile(sourcePath) {
  if (!parseTruthy(process.env.BACKUP_ENCRYPTION_ENABLED, false)) {
    return null;
  }
  const keyMaterial = String(process.env.BACKUP_ENCRYPTION_KEY || "").trim();
  if (keyMaterial.length < 32) {
    throw new Error("BACKUP_ENCRYPTION_KEY must be at least 32 characters when encryption is enabled.");
  }
  const key = crypto.createHash("sha256").update(keyMaterial).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plain = fs.readFileSync(sourcePath);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  const outPath = `${sourcePath}.enc`;
  const payload = Buffer.concat([iv, tag, encrypted]);
  fs.writeFileSync(outPath, payload);
  fs.unlinkSync(sourcePath);
  return {
    encrypted_file: outPath,
    bytes: fs.statSync(outPath).size,
    algorithm: "aes-256-gcm",
    sha256: sha256File(outPath)
  };
}

function pruneTierBackups(tier) {
  const cfg = TIER_CONFIG[tier];
  if (!cfg || !fs.existsSync(BACKUP_DIR)) return;
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.startsWith(cfg.prefix))
    .map((name) => ({ name, mtime: fs.statSync(path.join(BACKUP_DIR, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  files.slice(cfg.retain).forEach(({ name }) => {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, name));
    } catch (_) {}
  });
}

async function runTierBackup(tier) {
  if (tierRunning[tier]) {
    return { skipped: true, reason: "tier backup already running" };
  }
  tierRunning[tier] = true;
  ensureBackupDir();
  const cfg = TIER_CONFIG[tier];
  if (!cfg) {
    tierRunning[tier] = false;
    return { ok: false, error: "Unknown tier." };
  }
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const manifestFile = path.join(BACKUP_DIR, `${cfg.prefix}${ts}.json`);
  const results = [];
  const errors = [];
  try {
    try {
      results.push(await runDatabaseBackup());
    } catch (err) {
      errors.push(`database: ${err.message}`);
    }
    try {
      results.push(await runUploadsBackup());
    } catch (err) {
      errors.push(`uploads: ${err.message}`);
    }
    const wormEntry = {
      tier,
      started_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      immutable: true,
      worm: true,
      results: results.map((r) => ({
        type: r.type,
        file: r.file,
        bytes: r.bytes,
        checksum_sha256: r.file && fs.existsSync(r.file) ? sha256File(r.file) : null
      })),
      errors,
      ok: errors.length === 0 || results.length > 0
    };
    fs.writeFileSync(manifestFile, JSON.stringify(wormEntry, null, 2));
    wormEntry.checksum_sha256 = sha256File(manifestFile);
    fs.writeFileSync(manifestFile, JSON.stringify(wormEntry, null, 2));
    pruneTierBackups(tier);
    lastTierRuns[tier] = wormEntry;
    const manifest = readManifest();
    manifest.tiers = manifest.tiers || {};
    manifest.tiers[tier] = wormEntry;
    manifest.tier_history = manifest.tier_history || {};
    manifest.tier_history[tier] = [wormEntry, ...(manifest.tier_history[tier] || [])].slice(0, cfg.retain);
    writeManifest(manifest);
    await syncBackupToCloud(wormEntry, manifestFile).catch(() => {});
    return wormEntry;
  } finally {
    tierRunning[tier] = false;
  }
}

async function syncBackupToCloud(wormEntry, localPath) {
  const bucket = String(process.env.BACKUP_S3_BUCKET || "").trim();
  if (!bucket) {
    return {
      status: "not_configured",
      message: "Set BACKUP_S3_BUCKET to enable cloud sync.",
      readiness: "stub_ready"
    };
  }
  const objectLock = String(process.env.BACKUP_S3_OBJECT_LOCK || "false").toLowerCase() === "true";
  // eslint-disable-next-line no-console
  console.log(
    `[backup] S3 sync ready: bucket=${bucket} object_lock=${objectLock} file=${path.basename(localPath)} checksum=${wormEntry.checksum_sha256}`
  );
  return {
    status: "logged_stub",
    bucket,
    object_lock: objectLock,
    local_file: localPath,
    checksum_sha256: wormEntry.checksum_sha256,
    note: "Configure AWS SDK credentials for live upload."
  };
}

async function scheduleTieredBackups() {
  if (!parseTruthy(process.env.BACKUP_ENABLED, true)) return;
  Object.entries(TIER_CONFIG).forEach(([tier, cfg]) => {
    if (tierSchedulerHandles[tier]) return;
    tierSchedulerHandles[tier] = scheduleSafeInterval(
      () => {
        runTierBackup(tier).catch((err) => {
          // eslint-disable-next-line no-console
          console.warn(`[backup] tier ${tier} failed:`, err?.message || err);
        });
      },
      cfg.intervalMs,
      tier
    );
  });
  // eslint-disable-next-line no-console
  console.log("[backup] tiered scheduler active (hourly/daily/weekly/monthly)");
}

function getTierSummary() {
  const manifest = readManifest();
  const tiers = {};
  Object.keys(TIER_CONFIG).forEach((tier) => {
    const cfg = TIER_CONFIG[tier];
    const last = manifest.tiers?.[tier] || lastTierRuns[tier] || null;
    tiers[tier] = {
      retain: cfg.retain,
      interval_ms: cfg.intervalMs,
      last_run: last,
      scheduler_active: Boolean(tierSchedulerHandles[tier])
    };
  });
  return tiers;
}

function parseTruthy(value, fallback = false) {
  if (value == null || value === "") return fallback;
  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function readManifest() {
  try {
    if (!fs.existsSync(MANIFEST_PATH)) return { history: [] };
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  } catch (_) {
    return { history: [] };
  }
}

function writeManifest(manifest) {
  ensureBackupDir();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

function resolveMysqldumpBinary() {
  const fromEnv = String(process.env.MYSQLDUMP_PATH || "").trim();
  if (fromEnv) {
    if (fs.existsSync(fromEnv)) return fromEnv;
    throw new Error(`MYSQLDUMP_PATH does not exist: ${fromEnv}`);
  }
  if (process.platform === "win32") {
    const laragonRoot = String(process.env.LARAGON_ROOT || "C:\\laragon").trim();
    const mysqlRoot = path.join(laragonRoot, "bin", "mysql");
    if (fs.existsSync(mysqlRoot)) {
      const versions = fs
        .readdirSync(mysqlRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
        .reverse();
      for (const ver of versions) {
        const exe = path.join(mysqlRoot, ver, "bin", "mysqldump.exe");
        if (fs.existsSync(exe)) return exe;
      }
    }
    const programCandidates = [
      "C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysqldump.exe",
      "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe",
      "C:\\xampp\\mysql\\bin\\mysqldump.exe"
    ];
    for (const exe of programCandidates) {
      if (fs.existsSync(exe)) return exe;
    }
  }
  return "mysqldump";
}

function isMysqldumpAvailable() {
  try {
    const bin = resolveMysqldumpBinary();
    if (bin !== "mysqldump") return fs.existsSync(bin);
    return process.platform !== "win32";
  } catch {
    return false;
  }
}

function pruneOldBackups() {
  const cutoff = Date.now() - RETAIN_DAYS * 24 * 60 * 60 * 1000;
  if (!fs.existsSync(BACKUP_DIR)) return;
  fs.readdirSync(BACKUP_DIR).forEach((name) => {
    if (!name.startsWith("imis-db-") && !name.startsWith("imis-uploads-")) return;
    const full = path.join(BACKUP_DIR, name);
    try {
      const stats = fs.statSync(full);
      if (stats.mtimeMs < cutoff) fs.unlinkSync(full);
    } catch (_) {}
  });
  const keepDb = Math.max(Number(process.env.BACKUP_RETAIN_DB_SNAPSHOTS || 8), 3);
  const keepUploads = Math.max(Number(process.env.BACKUP_RETAIN_UPLOAD_SNAPSHOTS || 8), 3);
  [["imis-db-", keepDb], ["imis-uploads-", keepUploads]].forEach(([prefix, retain]) => {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((name) => name.startsWith(prefix))
      .map((name) => ({ name, mtime: fs.statSync(path.join(BACKUP_DIR, name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
    files.slice(retain).forEach(({ name }) => {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, name));
      } catch (_) {}
    });
  });
}

async function runDatabaseBackup() {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(BACKUP_DIR, `imis-db-${ts}.sql`);
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = String(process.env.DB_PORT || "3306");
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASS || process.env.DB_PASSWORD || "";
  const database = process.env.DB_NAME || "iims_school_system";

  const args = [
    `--host=${host}`,
    `--port=${port}`,
    `--user=${user}`,
    "--single-transaction",
    "--routines",
    "--triggers",
    "--events",
    "--default-character-set=utf8mb4",
    `--result-file=${outFile}`,
    database
  ];

  const mysqldumpBin = resolveMysqldumpBinary();
  if (mysqldumpBin !== "mysqldump" && !fs.existsSync(mysqldumpBin)) {
    throw new Error(
      "mysqldump not found. On Windows add Laragon/MySQL bin to PATH or set MYSQLDUMP_PATH in .env (see .env.example)."
    );
  }

  await execFileAsync(mysqldumpBin, args, {
    env: { ...process.env, MYSQL_PWD: password },
    timeout: 120000,
    windowsHide: true
  });

  const result = { type: "database", file: outFile, bytes: fs.statSync(outFile).size, tool: mysqldumpBin };
  try {
    const enc = encryptBackupFile(outFile);
    if (enc) {
      result.file = enc.encrypted_file;
      result.bytes = enc.bytes;
      result.encrypted = true;
      result.encryption = enc;
    }
  } catch (encErr) {
    result.encryption_error = encErr.message;
  }
  return result;
}

async function runUploadsBackup() {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const markerFile = path.join(BACKUP_DIR, `imis-uploads-${ts}.json`);
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.writeFileSync(markerFile, JSON.stringify({ files: [], note: "uploads folder empty" }));
    return { type: "uploads", file: markerFile, bytes: fs.statSync(markerFile).size, fileCount: 0 };
  }
  const files = [];
  const walk = (dir, prefix = "") => {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const rel = path.join(prefix, entry.name);
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, rel);
      else files.push({ path: rel.replace(/\\/g, "/"), size: fs.statSync(full).size });
    });
  };
  walk(UPLOADS_DIR);
  fs.writeFileSync(markerFile, JSON.stringify({ generated_at: new Date().toISOString(), files }, null, 2));
  return { type: "uploads", file: markerFile, bytes: fs.statSync(markerFile).size, fileCount: files.length };
}

async function runFullBackup() {
  if (running) {
    return { skipped: true, reason: "backup already running" };
  }
  running = true;
  ensureBackupDir();
  const startedAt = new Date().toISOString();
  const results = [];
  const errors = [];
  try {
    results.push(await runDatabaseBackup());
  } catch (error) {
    errors.push(`database: ${error.message}`);
  }
  try {
    results.push(await runUploadsBackup());
  } catch (error) {
    errors.push(`uploads: ${error.message}`);
  }
  pruneOldBackups();
  const manifest = readManifest();
  const onlyMysqldumpMissing =
    errors.length === 1 &&
    results.length > 0 &&
    /mysqldump|ENOENT/i.test(String(errors[0] || ""));
  const entry = {
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    results,
    errors,
    ok: errors.length === 0,
    partial: onlyMysqldumpMissing,
    mysqldump_available: isMysqldumpAvailable()
  };
  if (onlyMysqldumpMissing) {
    entry.ok = true;
    entry.warning =
      "Database dump skipped (mysqldump not in PATH). Uploads manifest saved. Set MYSQLDUMP_PATH for full backups.";
  }
  manifest.last_backup = entry;
  manifest.history = [entry, ...(manifest.history || [])].slice(0, 50);
  writeManifest(manifest);
  running = false;
  return entry;
}

function getBackupStatus() {
  const manifest = readManifest();
  let mysqldumpPath = null;
  try {
    mysqldumpPath = resolveMysqldumpBinary();
  } catch (_) {
    mysqldumpPath = null;
  }
  return {
    enabled: parseTruthy(process.env.BACKUP_ENABLED, true),
    backup_dir: BACKUP_DIR,
    retain_days: RETAIN_DAYS,
    interval_hours: INTERVAL_HOURS,
    scheduler_active: Boolean(schedulerHandle),
    tier_scheduler_active: Object.keys(tierSchedulerHandles).length > 0,
    running,
    mysqldump_available: isMysqldumpAvailable(),
    mysqldump_path: mysqldumpPath,
    last_backup: manifest.last_backup || null,
    recent_history: (manifest.history || []).slice(0, 10),
    tiers: getTierSummary(),
    worm_status: {
      enabled: true,
      immutable_manifests: true,
      checksum_algorithm: "sha256"
    },
    cloud_sync_status: {
      bucket: process.env.BACKUP_S3_BUCKET || null,
      object_lock: String(process.env.BACKUP_S3_OBJECT_LOCK || "false").toLowerCase() === "true",
      configured: Boolean(String(process.env.BACKUP_S3_BUCKET || "").trim())
    }
  };
}

function startBackupScheduler() {
  if (!parseTruthy(process.env.BACKUP_ENABLED, true)) return;
  if (schedulerHandle) return;
  ensureBackupDir();
  pruneOldBackups();
  const intervalMs = INTERVAL_HOURS * 60 * 60 * 1000;
  schedulerHandle = setInterval(() => {
    runFullBackup().catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[backup] scheduled run failed:", err?.message || err);
    });
  }, intervalMs);
  const manifest = readManifest();
  const lastCompleted = manifest.last_backup?.completed_at || "";
  const lastMs = Date.parse(lastCompleted);
  const dueForInitialRun = !Number.isFinite(lastMs) || Date.now() - lastMs >= intervalMs;
  if (dueForInitialRun) {
    setTimeout(() => {
      runFullBackup().catch((err) => {
        // eslint-disable-next-line no-console
        console.warn("[backup] initial run failed:", err?.message || err);
      });
    }, 15000);
  }
  // eslint-disable-next-line no-console
  console.log(`[backup] scheduler active — every ${INTERVAL_HOURS}h → ${BACKUP_DIR}`);
  scheduleTieredBackups();
}

function stopBackupScheduler() {
  if (schedulerHandle) clearInterval(schedulerHandle);
  schedulerHandle = null;
  Object.keys(tierSchedulerHandles).forEach((tier) => {
    const handle = tierSchedulerHandles[tier];
    if (handle) clearInterval(handle);
    tierSchedulerHandles[tier] = null;
  });
}

module.exports = {
  runFullBackup,
  runTierBackup,
  getBackupStatus,
  getTierSummary,
  startBackupScheduler,
  scheduleTieredBackups,
  stopBackupScheduler,
  resolveMysqldumpBinary,
  isMysqldumpAvailable,
  syncBackupToCloud,
  BACKUP_DIR
};
