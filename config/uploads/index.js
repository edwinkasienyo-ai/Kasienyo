"use strict";

const { resolveUploadsRoot, resolveLegacyUploadsRoot } = require("../paths");

module.exports = {
  primaryRoot: resolveUploadsRoot(),
  legacyRoot: resolveLegacyUploadsRoot(),
  allowCloudDriver: String(process.env.STORAGE_DRIVER || "local").toLowerCase(),
  cloudBucket: process.env.STORAGE_S3_BUCKET || "",
  cloudRegion: process.env.STORAGE_S3_REGION || "",
  enableWebp: String(process.env.UPLOAD_ENABLE_WEBP || "0") === "1",
  malwareScanPlaceholder: String(process.env.UPLOAD_MALWARE_SCAN || "0") === "1"
};
