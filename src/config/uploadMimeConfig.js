"use strict";

/**
 * Multer fileFilter helpers (client-declared MIME / extension pre-check).
 * Magic-byte validation is enforced by src/services/uploadValidationService.js on every upload route.
 */
const path = require("path");

/** All common photo/image MIME types — no format restrictions for photos. */
const PHOTO_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/x-png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/x-ms-bmp",
  "image/tiff",
  "image/tif",
  "image/x-tiff",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "image/avif",
  "image/svg+xml",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/jp2",
  "image/jpx",
  "image/jpm",
  "image/x-raw",
  "application/octet-stream"
]);

const PHOTO_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".jpe",
  ".jfif",
  ".png",
  ".webp",
  ".gif",
  ".bmp",
  ".tif",
  ".tiff",
  ".heic",
  ".heif",
  ".avif",
  ".svg",
  ".ico",
  ".raw",
  ".jp2",
  ".jpm",
  ".jpx"
]);

function isPhotoUpload(file = {}) {
  const mime = String(file.mimetype || "").toLowerCase().trim();
  if (mime.startsWith("image/")) return true;
  if (PHOTO_IMAGE_MIME_TYPES.has(mime)) return true;
  const ext = path.extname(String(file.originalname || "")).toLowerCase();
  return PHOTO_EXTENSIONS.has(ext);
}

function buildGeneralUploadMimeSet() {
  return new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "text/csv",
    ...PHOTO_IMAGE_MIME_TYPES
  ]);
}

function photoFileFilter(file, cb) {
  if (isPhotoUpload(file)) return cb(null, true);
  return cb(new Error(`Unsupported photo format: ${file.mimetype || file.originalname || "unknown"}. All standard image formats are accepted.`));
}

function generalUploadFileFilter(file, cb) {
  const mime = String(file.mimetype || "").toLowerCase();
  if (buildGeneralUploadMimeSet().has(mime) || mime.startsWith("image/")) return cb(null, true);
  const ext = path.extname(String(file.originalname || "")).toLowerCase();
  if (PHOTO_EXTENSIONS.has(ext)) return cb(null, true);
  return cb(new Error(`Unsupported file type: ${file.mimetype || "unknown"}. Documents and all image formats are accepted.`));
}

module.exports = {
  PHOTO_IMAGE_MIME_TYPES,
  PHOTO_EXTENSIONS,
  isPhotoUpload,
  buildGeneralUploadMimeSet,
  photoFileFilter,
  generalUploadFileFilter
};
