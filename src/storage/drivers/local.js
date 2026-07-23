"use strict";

const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");

const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));

function resolveSafe(relPath) {
  const target = path.resolve(UPLOAD_ROOT, String(relPath || "").replace(/^\/+/, ""));
  if (!target.startsWith(UPLOAD_ROOT)) {
    throw new Error("Invalid storage path");
  }
  return target;
}

async function put(relPath, data, _opts = {}) {
  const target = resolveSafe(relPath);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  if (Buffer.isBuffer(data)) {
    await fsp.writeFile(target, data);
  } else {
    await fsp.writeFile(target, data);
  }
  return { path: relPath, driver: "local" };
}

async function get(relPath) {
  const target = resolveSafe(relPath);
  return fsp.readFile(target);
}

async function exists(relPath) {
  try {
    await fsp.access(resolveSafe(relPath), fs.constants.F_OK);
    return true;
  } catch (_) {
    return false;
  }
}

async function remove(relPath) {
  await fsp.unlink(resolveSafe(relPath));
  return true;
}

async function getStream(relPath) {
  const target = resolveSafe(relPath);
  return fs.createReadStream(target);
}

module.exports = { put, get, exists, remove, getStream, UPLOAD_ROOT };
