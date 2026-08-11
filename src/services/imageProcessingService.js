"use strict";

const sharp = require("sharp");
const path = require("path");
const fs = require("fs");
const fsp = require("fs").promises;

const THUMB_SIZES = { thumb: 150, medium: 500, full: null };

const IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif"
]);

function isProcessableImage(mimetype = "", filename = "") {
  if (mimetype && IMAGE_MIMES.has(String(mimetype).toLowerCase())) return true;
  const ext = path.extname(String(filename || "")).toLowerCase();
  return [".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"].includes(ext);
}

async function processUploadedImage(sourcePath, destDir, baseName) {
  await fsp.mkdir(destDir, { recursive: true });
  const results = {};
  for (const [label, width] of Object.entries(THUMB_SIZES)) {
    const outPath = path.join(destDir, `${baseName}-${label}.webp`);
    const pipeline = sharp(sourcePath).rotate();
    if (width) pipeline.resize({ width, withoutEnlargement: true });
    await pipeline.webp({ quality: label === "full" ? 85 : 75 }).toFile(outPath);
    results[label] = outPath;
  }
  if (sourcePath && results.full && sourcePath !== results.full) {
    await fsp.unlink(sourcePath).catch(() => {});
  }
  return results;
}

function resolveImageVariantUrl(webPath, variant = "thumb") {
  const raw = String(webPath || "").trim();
  if (!raw) return raw;
  const [pathPart, query = ""] = raw.split("?");
  if (/-(thumb|medium|full)\.webp$/i.test(pathPart)) {
    const swapped = pathPart.replace(/-(thumb|medium|full)\.webp$/i, `-${variant}.webp`);
    return query ? `${swapped}?${query}` : swapped;
  }
  const base = pathPart.replace(/\.[^./\\]+$/, "");
  const next = `${base}-${variant}.webp`;
  return query ? `${next}?${query}` : next;
}

function webPathFromAbsolute(absolutePath, webRootDir, urlPrefix = "") {
  const rel = path.relative(webRootDir, absolutePath).split(path.sep).join("/");
  const prefix = String(urlPrefix || "").replace(/\/$/, "");
  return prefix ? `${prefix}/${rel}` : `/${rel}`;
}

function fileSizeKb(absolutePath) {
  try {
    const stats = fs.statSync(absolutePath);
    return Math.round((stats.size / 1024) * 10) / 10;
  } catch (_) {
    return null;
  }
}

module.exports = {
  THUMB_SIZES,
  isProcessableImage,
  processUploadedImage,
  resolveImageVariantUrl,
  webPathFromAbsolute,
  fileSizeKb
};
