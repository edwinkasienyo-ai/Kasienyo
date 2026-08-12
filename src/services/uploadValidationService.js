"use strict";

const FileType = require("file-type");
const { buildGeneralUploadMimeSet, PHOTO_IMAGE_MIME_TYPES } = require("../config/uploadMimeConfig");

/** Strict default for public admission document uploads. */
const ALLOWED_MIME = {
  "image/jpeg": true,
  "image/png": true,
  "application/pdf": true
};

const ADMISSION_DOC_MIME = { ...ALLOWED_MIME };

const IMAGE_MIME = Object.fromEntries(
  [...PHOTO_IMAGE_MIME_TYPES].filter((m) => m.startsWith("image/")).map((m) => [m, true])
);

const DOCUMENT_MIME = Object.fromEntries(
  [...buildGeneralUploadMimeSet()].map((m) => [m, true])
);

const OCR_UPLOAD_MIME = {
  "application/pdf": true,
  "image/jpeg": true,
  "image/png": true,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": true,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": true
};

const TEMPLATE_UPLOAD_MIME = {
  "application/pdf": true,
  "application/msword": true,
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": true,
  "text/html": true
};

function mimeSetToLookup(setOrObj) {
  if (setOrObj instanceof Set) {
    return Object.fromEntries([...setOrObj].map((m) => [m, true]));
  }
  return setOrObj || ALLOWED_MIME;
}

function isLikelyText(buffer) {
  const sample = buffer.slice(0, Math.min(buffer.length, 4096));
  for (let i = 0; i < sample.length; i += 1) {
    const code = sample[i];
    if (code === 9 || code === 10 || code === 13) continue;
    if (code < 32 || code === 127) return false;
  }
  return sample.length > 0;
}

async function validateUpload(buffer, opts = {}) {
  const allowed = mimeSetToLookup(opts.allowedMime || ALLOWED_MIME);
  const detected = await FileType.fromBuffer(buffer);
  if (!detected) {
    const fallback = opts.undetectedMime;
    if (fallback && allowed[fallback] && (!String(fallback).startsWith("text/") || isLikelyText(buffer))) {
      return { mime: fallback, ext: "" };
    }
    const err = new Error("File type not permitted or could not be verified");
    err.code = "INVALID_FILE_TYPE";
    throw err;
  }
  if (!allowed[detected.mime]) {
    const err = new Error("File type not permitted or could not be verified");
    err.code = "INVALID_FILE_TYPE";
    throw err;
  }
  const maxBytes = opts.maxBytes || 10 * 1024 * 1024;
  if (buffer.length > maxBytes) {
    const err = new Error(`File exceeds maximum size of ${maxBytes} bytes`);
    err.code = "FILE_TOO_LARGE";
    throw err;
  }
  return detected;
}

function isImageMime(mime = "") {
  return String(mime || "").toLowerCase().startsWith("image/");
}

module.exports = {
  validateUpload,
  ALLOWED_MIME,
  ADMISSION_DOC_MIME,
  IMAGE_MIME,
  DOCUMENT_MIME,
  OCR_UPLOAD_MIME,
  TEMPLATE_UPLOAD_MIME,
  isImageMime
};
