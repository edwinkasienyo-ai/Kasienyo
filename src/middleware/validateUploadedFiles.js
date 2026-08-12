"use strict";

const fs = require("fs");
const { validateUpload } = require("../services/uploadValidationService");

function collectMulterFiles(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);
  else if (req.files && typeof req.files === "object") {
    for (const key of Object.keys(req.files)) {
      const entry = req.files[key];
      if (Array.isArray(entry)) files.push(...entry);
      else if (entry) files.push(entry);
    }
  }
  return files;
}

function unlinkQuiet(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch (_) { /* ignore */ }
}

function validateUploadedFiles(opts = {}) {
  return async function validateUploadedFilesMiddleware(req, res, next) {
    const files = collectMulterFiles(req);
    if (!files.length) return next();
    try {
      for (const file of files) {
        const buffer = fs.readFileSync(file.path);
        await validateUpload(buffer, opts);
      }
      return next();
    } catch (err) {
      for (const file of files) unlinkQuiet(file.path);
      const status = err.code === "FILE_TOO_LARGE" ? 413 : 400;
      return res.status(status).json({
        error: err.message || "File validation failed.",
        code: err.code || "INVALID_FILE_TYPE"
      });
    }
  };
}

module.exports = {
  validateUploadedFiles,
  collectMulterFiles
};
