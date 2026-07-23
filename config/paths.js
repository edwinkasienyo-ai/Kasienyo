"use strict";

const fs = require("fs");
const path = require("path");

/** Repository root (parent of /config). */
const ROOT = path.resolve(__dirname, "..");

function firstExistingDir(candidates = []) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return candidates[candidates.length - 1] || "";
}

function resolvePublicRoot() {
  const candidates = [
    path.join(ROOT, "frontend", "public"),
    path.join(ROOT, "public")
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(path.join(candidate, "index.html"))) {
      return candidate;
    }
  }
  const fallback = path.join(ROOT, "public");
  return fs.existsSync(fallback) ? fallback : candidates[0];
}

function resolveBackendRoot() {
  return firstExistingDir([path.join(ROOT, "backend", "src"), path.join(ROOT, "src")]);
}

function resolveUploadsRoot() {
  const fromEnv = String(process.env.UPLOAD_ROOT || process.env.UPLOADS_DIR || "").trim();
  if (fromEnv) return path.resolve(fromEnv);
  return firstExistingDir([
    path.join(ROOT, "storage", "uploads"),
    path.join(ROOT, "uploads")
  ]);
}

function resolveLegacyUploadsRoot() {
  return path.join(ROOT, "uploads");
}

function resolveStorageRoot() {
  return path.join(ROOT, "storage");
}

function resolveLogsRoot() {
  const fromEnv = String(process.env.LOG_ROOT || "").trim();
  return fromEnv ? path.resolve(fromEnv) : path.join(ROOT, "logs");
}

function resolveBackupsRoot() {
  const fromEnv = String(process.env.BACKUP_DIR || "").trim();
  return fromEnv ? path.resolve(fromEnv) : path.join(ROOT, "backups");
}

function resolveDatabaseSchemaPath() {
  return firstExistingDir([
    path.join(ROOT, "database", "schema.sql"),
    path.join(ROOT, "sql", "schema.sql")
  ]);
}

function institutionStorageRoot(institutionId = 0) {
  const id = Number(institutionId || 0);
  if (!id) return path.join(resolveStorageRoot(), "uploads", "public");
  return path.join(resolveStorageRoot(), "institutions", String(id));
}

function studentStorageRoot(institutionId = 0) {
  const id = Number(institutionId || 0);
  return path.join(resolveStorageRoot(), "students", id ? String(id) : "_shared");
}

function tenantUploadRoot(tenantId = 0) {
  const id = Number(tenantId || 0);
  return path.join(resolveStorageRoot(), "uploads", id ? `tenant-${id}` : "shared");
}

function ensureDir(dirPath) {
  if (!dirPath) return;
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function ensureEnterpriseLayout() {
  const dirs = [
    resolveStorageRoot(),
    resolveUploadsRoot(),
    path.join(resolveStorageRoot(), "cache"),
    path.join(resolveStorageRoot(), "temp"),
    path.join(resolveStorageRoot(), "archives"),
    path.join(resolveStorageRoot(), "backups"),
    path.join(resolveStorageRoot(), "institutions"),
    path.join(resolveStorageRoot(), "students"),
    path.join(resolveStorageRoot(), "staff"),
    path.join(resolveStorageRoot(), "notes"),
    path.join(resolveStorageRoot(), "questionbanks"),
    path.join(resolveStorageRoot(), "assignments"),
    path.join(resolveStorageRoot(), "results"),
    path.join(resolveStorageRoot(), "certificates"),
    path.join(resolveStorageRoot(), "images"),
    resolveLogsRoot(),
    path.join(resolveLogsRoot(), "system"),
    path.join(resolveLogsRoot(), "errors"),
    path.join(resolveLogsRoot(), "security"),
    path.join(resolveLogsRoot(), "uploads"),
    path.join(resolveLogsRoot(), "audit"),
    path.join(resolveLogsRoot(), "queues"),
    path.join(resolveLogsRoot(), "api"),
    path.join(ROOT, "queues", "sms"),
    path.join(ROOT, "queues", "email"),
    path.join(ROOT, "queues", "uploads"),
    path.join(ROOT, "queues", "reports"),
    path.join(ROOT, "queues", "notifications"),
    path.join(ROOT, "queues", "otp"),
    path.join(ROOT, "cache"),
    path.join(ROOT, "frontend"),
    path.join(ROOT, "backend"),
    path.join(ROOT, "api"),
    path.join(ROOT, "services"),
    path.join(ROOT, "modules"),
    path.join(ROOT, "database"),
    path.join(ROOT, "templates"),
    path.join(ROOT, "docs", "reports"),
    path.join(resolveStorageRoot(), "templates"),
    path.join(resolveStorageRoot(), "parents"),
    path.join(resolveStorageRoot(), "finance"),
    resolveLegacyUploadsRoot()
  ];
  dirs.forEach(ensureDir);
}

module.exports = {
  ROOT,
  resolvePublicRoot,
  resolveBackendRoot,
  resolveUploadsRoot,
  resolveLegacyUploadsRoot,
  resolveStorageRoot,
  resolveLogsRoot,
  resolveBackupsRoot,
  resolveDatabaseSchemaPath,
  institutionStorageRoot,
  studentStorageRoot,
  tenantUploadRoot,
  ensureEnterpriseLayout,
  ensureDir,
  /** Convenience getters (evaluated at call time for env overrides). */
  get publicRoot() {
    return resolvePublicRoot();
  },
  get backendRoot() {
    return resolveBackendRoot();
  },
  get uploadsRoot() {
    return resolveUploadsRoot();
  },
  get storageRoot() {
    return resolveStorageRoot();
  },
  get logsRoot() {
    return resolveLogsRoot();
  },
  get backupsRoot() {
    return resolveBackupsRoot();
  },
  get questionBankRoot() {
    return path.join(ROOT, "QuestionBank");
  }
};
