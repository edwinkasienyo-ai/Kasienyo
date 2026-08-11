"use strict";
/**
 * Delete import source files (PDF/photo) after successful DB save.
 * Only removes paths explicitly listed — never auto-deletes desktop defaults.
 *
 * Usage:
 *   const { purgeImportSourceFiles } = require("./utils/purgeImportSourceFile");
 *   await purgeImportSourceFiles({ files: [pdfPath], dryRun, keepSource });
 */
const fs = require("fs");
const path = require("path");

const SAFE_PREFIXES = [
  "/tmp/",
  "/app/tmp/",
  "/var/www/imis/uploads/",
  "/app/uploads/"
];

const SKIP_IF_INCLUDES = [
  "\\desktop\\",
  "/desktop/",
  "downloads/",
  "scripts/data/"
];

function isSafeToPurge(filePath) {
  const resolved = path.resolve(String(filePath || ""));
  if (!resolved || !fs.existsSync(resolved)) return false;
  const lower = resolved.toLowerCase().replace(/\\/g, "/");
  if (SKIP_IF_INCLUDES.some((s) => lower.includes(s.replace(/\\/g, "/")))) return false;
  const norm = lower.replace(/\\/g, "/");
  return SAFE_PREFIXES.some((p) => norm.startsWith(p.replace(/\\/g, "/")));
}

function purgeImportSourceFiles(opts = {}) {
  const dryRun = Boolean(opts.dryRun);
  const keepSource = Boolean(opts.keepSource) || process.argv.includes("--keep-source");
  if (keepSource) {
    console.log("[purge] --keep-source: source files retained");
    return { deleted: [], skipped: opts.files || [], kept: true };
  }
  const files = [...new Set((opts.files || []).filter(Boolean))];
  const deleted = [];
  const skipped = [];
  for (const f of files) {
    if (!isSafeToPurge(f)) {
      skipped.push(f);
      continue;
    }
    try {
      const stat = fs.statSync(f);
      const sizeKb = Math.round(stat.size / 1024);
      if (!dryRun) fs.unlinkSync(f);
      deleted.push({ path: f, sizeKb });
      console.log(`[purge] ${dryRun ? "would delete" : "deleted"} ${f} (${sizeKb} KB)`);
    } catch (e) {
      console.warn(`[purge] skip ${f}: ${e?.message || e}`);
      skipped.push(f);
    }
  }
  if (deleted.length) {
    const totalKb = deleted.reduce((s, d) => s + d.sizeKb, 0);
    console.log(`[purge] Freed ~${totalKb} KB disk from ${deleted.length} import source file(s)`);
  }
  return { deleted, skipped, kept: false };
}

module.exports = { purgeImportSourceFiles, isSafeToPurge };
