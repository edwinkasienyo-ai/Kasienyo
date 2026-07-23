"use strict";

const fs = require("fs");
const path = require("path");
const paths = require("../../config/paths");
const uploadConfig = require("../../config/uploads");
const tenancyConfig = require("../../config/tenancy");

function ensureEnterpriseStorageLayout() {
  paths.ensureEnterpriseLayout();
}

function getUploadsRoot() {
  return paths.resolveUploadsRoot();
}

function getPublicRoot() {
  return paths.resolvePublicRoot();
}

/**
 * Resolve absolute path for a stored upload file name (flat inst-* layout).
 * Checks primary storage then legacy /uploads for backward compatibility.
 */
function resolveUploadAbsolutePath(fileName = "") {
  const safe = String(fileName || "").trim();
  if (!safe || safe.includes("..") || safe.includes("/") || safe.includes("\\")) {
    return null;
  }
  const candidates = [
    path.join(getUploadsRoot(), safe),
    path.join(uploadConfig.legacyRoot, safe)
  ];
  for (const absolutePath of candidates) {
    if (fs.existsSync(absolutePath)) return absolutePath;
  }
  return null;
}

function buildUploadFileName({ institutionId = 0, originalName = "file", prefix = "" } = {}) {
  const id = Number(institutionId || 0);
  const safeOriginal = String(originalName || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
  const basePrefix =
    prefix ||
    (id > 0 ? `inst-${id}-` : "public-");
  return `${basePrefix}${Date.now()}-${safeOriginal}`;
}

function canAccessUploadFile(user = {}, fileName = "") {
  const safe = String(fileName || "").trim();
  if (!safe || safe.includes("..") || safe.includes("/") || safe.includes("\\")) return false;
  if (/^index-hero/.test(safe)) return true;
  const role = String(user?.role || "").toUpperCase();
  if (tenancyConfig.superRoles.includes(role)) return true;
  const institutionId = Number(user?.institution_id || 0);
  if (!institutionId) return false;
  if (safe.startsWith(`inst-${institutionId}-`)) return true;
  if (safe.startsWith(`index-hero-inst-${institutionId}-`)) return true;
  return false;
}

function multerDestination(_req, _file, cb) {
  try {
    ensureEnterpriseStorageLayout();
    cb(null, getUploadsRoot());
  } catch (error) {
    cb(error);
  }
}

function multerFilenameFactory({ prefixResolver } = {}) {
  return (req, file, cb) => {
    if (typeof prefixResolver === "function") {
      const custom = prefixResolver(req, file);
      if (custom) return cb(null, String(custom));
    }
    const institutionId = Number(req?.user?.institution_id || 0);
    const prefix = institutionId > 0 ? `inst-${institutionId}-` : "public-";
    cb(
      null,
      buildUploadFileName({
        institutionId,
        originalName: file.originalname,
        prefix
      })
    );
  };
}

/** Placeholder for S3/Azure drivers — local driver is default. */
const storageDrivers = {
  local: {
    id: "local",
    resolvePath: resolveUploadAbsolutePath,
    uploadRoot: getUploadsRoot
  },
  s3: {
    id: "s3",
    enabled: Boolean(uploadConfig.cloudBucket),
    resolvePath(fileName) {
      return resolveUploadAbsolutePath(fileName);
    }
  }
};

function getActiveStorageDriver() {
  const key = String(uploadConfig.allowCloudDriver || "local").toLowerCase();
  return storageDrivers[key] || storageDrivers.local;
}

/**
 * Placeholder for ClamAV / cloud malware scanning — wire ENGINE_URL when ready.
 */
async function malwareScanPlaceholder(absolutePath = "") {
  const enabled = String(process.env.MALWARE_SCAN_ENABLED || "0").toLowerCase() === "1";
  return {
    scanned: true,
    clean: true,
    skipped: !enabled,
    engine: process.env.MALWARE_SCAN_ENGINE || "placeholder",
    path: absolutePath ? String(absolutePath) : null
  };
}

function storageMetadataRecord({
  fileName = "",
  institutionId = 0,
  uploadedBy = null,
  mimeType = "",
  sizeBytes = 0
} = {}) {
  return {
    storage_path: fileName,
    institution_id: Number(institutionId || 0),
    uploaded_by_user_id: uploadedBy,
    mime_type: mimeType,
    size_bytes: sizeBytes,
    stored_at: new Date().toISOString()
  };
}

module.exports = {
  ensureEnterpriseStorageLayout,
  getUploadsRoot,
  getPublicRoot,
  resolveUploadAbsolutePath,
  buildUploadFileName,
  canAccessUploadFile,
  multerDestination,
  multerFilenameFactory,
  getActiveStorageDriver,
  malwareScanPlaceholder,
  storageMetadataRecord,
  paths
};
