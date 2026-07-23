"use strict";

const fs = require("fs");
const path = require("path");
const { query } = require("../config/db");
const paths = require("../../config/paths");

const TEMP_MAX_AGE_MS = Math.max(Number(process.env.TEMP_UPLOAD_MAX_AGE_HOURS || 48), 1) * 60 * 60 * 1000;
const OTP_RETENTION_DAYS = Math.max(Number(process.env.OTP_RETENTION_DAYS || 7), 1);
const CACHE_SWEEP_MAX_AGE_MS = Math.max(Number(process.env.CACHE_SWEEP_MAX_AGE_HOURS || 72), 1) * 60 * 60 * 1000;

let schedulerHandle = null;

function parseTruthy(value, fallback = true) {
  if (value == null || value === "") return fallback;
  const v = String(value).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function cleanupExpiredOtp() {
  const result = await query(
    `DELETE FROM otp_verifications
     WHERE verified = 1
       AND created_at < DATE_SUB(NOW(), INTERVAL ? DAY)`,
    [OTP_RETENTION_DAYS]
  ).catch((err) => ({ error: err.message, affectedRows: 0 }));
  return {
    task: "otp_expired",
    removed: Number(result?.affectedRows || 0),
    error: result?.error || null
  };
}

async function cleanupFailedOtpAttempts() {
  const result = await query(
    `DELETE FROM otp_verifications
     WHERE verified = 0
       AND expiry < DATE_SUB(NOW(), INTERVAL 2 DAY)`
  ).catch((err) => ({ error: err.message, affectedRows: 0 }));
  return {
    task: "otp_stale_unverified",
    removed: Number(result?.affectedRows || 0),
    error: result?.error || null
  };
}

function sweepDirectory(dirPath, maxAgeMs) {
  if (!dirPath || !fs.existsSync(dirPath)) {
    return { scanned: 0, removed: 0, bytes_freed: 0 };
  }
  const cutoff = Date.now() - maxAgeMs;
  let scanned = 0;
  let removed = 0;
  let bytesFreed = 0;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.forEach((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        try {
          if (!fs.readdirSync(full).length) fs.rmdirSync(full);
        } catch {
          /* ignore */
        }
        return;
      }
      scanned += 1;
      try {
        const stat = fs.statSync(full);
        if (stat.mtimeMs < cutoff) {
          bytesFreed += stat.size;
          fs.unlinkSync(full);
          removed += 1;
        }
      } catch {
        /* ignore */
      }
    });
  };
  walk(dirPath);
  return { scanned, removed, bytes_freed: bytesFreed };
}

function cleanupTempUploads() {
  const tempDirs = [
    path.join(paths.resolveStorageRoot(), "temp"),
    path.join(paths.resolveUploadsRoot(), "tmp"),
    path.join(paths.resolveUploadsRoot(), "temp")
  ];
  const results = tempDirs.map((dir) => ({
    path: dir,
    ...sweepDirectory(dir, TEMP_MAX_AGE_MS)
  }));
  return { task: "temp_uploads", dirs: results };
}

function cleanupFileCache() {
  const cacheDirs = [
    path.join(paths.resolveStorageRoot(), "cache"),
    path.join(paths.ROOT, "cache")
  ];
  const results = cacheDirs.map((dir) => ({
    path: dir,
    ...sweepDirectory(dir, CACHE_SWEEP_MAX_AGE_MS)
  }));
  return { task: "file_cache", dirs: results };
}

async function runEnterpriseCleanup() {
  const started = Date.now();
  const results = [];
  results.push(await cleanupExpiredOtp());
  results.push(await cleanupFailedOtpAttempts());
  results.push(cleanupTempUploads());
  results.push(cleanupFileCache());
  return {
    ran_at: new Date().toISOString(),
    elapsed_ms: Date.now() - started,
    results
  };
}

function startEnterpriseCleanupScheduler() {
  if (schedulerHandle) return;
  if (!parseTruthy(process.env.ENTERPRISE_CLEANUP_ENABLED, true)) return;
  const intervalHours = Math.max(Number(process.env.ENTERPRISE_CLEANUP_INTERVAL_HOURS || 12), 1);
  const intervalMs = intervalHours * 60 * 60 * 1000;
  setTimeout(() => {
    runEnterpriseCleanup().catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[enterprise-cleanup] initial run failed:", err.message);
    });
  }, 60_000);
  schedulerHandle = setInterval(() => {
    runEnterpriseCleanup().catch((err) => {
      // eslint-disable-next-line no-console
      console.warn("[enterprise-cleanup] scheduled run failed:", err.message);
    });
  }, intervalMs);
  // eslint-disable-next-line no-console
  console.log(`[enterprise-cleanup] Scheduler active (every ${intervalHours}h).`);
}

function stopEnterpriseCleanupScheduler() {
  if (schedulerHandle) {
    clearInterval(schedulerHandle);
    schedulerHandle = null;
  }
}

module.exports = {
  runEnterpriseCleanup,
  startEnterpriseCleanupScheduler,
  stopEnterpriseCleanupScheduler,
  cleanupExpiredOtp,
  cleanupTempUploads
};
