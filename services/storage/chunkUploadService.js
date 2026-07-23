"use strict";

/**
 * Resumable / chunked upload scaffold (local driver).
 * Full client protocol can be wired without changing existing multer routes.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const paths = require("../../config/paths");

function chunkSessionDir(uploadId = "") {
  const safe = String(uploadId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(paths.resolveStorageRoot(), "temp", "chunks", safe);
}

function createUploadSession({ institutionId = 0, originalName = "file", totalChunks = 1 } = {}) {
  const uploadId = crypto.randomBytes(16).toString("hex");
  const dir = chunkSessionDir(uploadId);
  fs.mkdirSync(dir, { recursive: true });
  const meta = {
    upload_id: uploadId,
    institution_id: Number(institutionId || 0),
    original_name: String(originalName || "file"),
    total_chunks: Math.max(Number(totalChunks) || 1, 1),
    received_chunks: [],
    created_at: new Date().toISOString()
  };
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2));
  return meta;
}

function writeChunk(uploadId, chunkIndex, buffer) {
  const dir = chunkSessionDir(uploadId);
  if (!fs.existsSync(dir)) throw new Error("Upload session not found.");
  const chunkPath = path.join(dir, `part-${Number(chunkIndex)}`);
  fs.writeFileSync(chunkPath, buffer);
  const metaPath = path.join(dir, "meta.json");
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  if (!meta.received_chunks.includes(Number(chunkIndex))) {
    meta.received_chunks.push(Number(chunkIndex));
    meta.received_chunks.sort((a, b) => a - b);
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
  }
  return meta;
}

function finalizeChunkUpload(uploadId, { prefix = "chunk-" } = {}) {
  const dir = chunkSessionDir(uploadId);
  if (!fs.existsSync(dir)) throw new Error("Upload session not found.");
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
  const uploadRoot = paths.resolveUploadsRoot();
  const safeName = String(meta.original_name || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
  const finalName = `${prefix}${meta.institution_id ? `inst-${meta.institution_id}-` : ""}${Date.now()}-${safeName}`;
  const finalPath = path.join(uploadRoot, finalName);
  const writeStream = fs.createWriteStream(finalPath);
  for (let i = 0; i < meta.total_chunks; i += 1) {
    const part = path.join(dir, `part-${i}`);
    if (!fs.existsSync(part)) throw new Error(`Missing chunk ${i}.`);
    const data = fs.readFileSync(part);
    writeStream.write(data);
  }
  writeStream.end();
  return { file_name: finalName, relative_path: `/uploads/${finalName}`, meta };
}

module.exports = {
  createUploadSession,
  writeChunk,
  finalizeChunkUpload,
  chunkSessionDir
};
