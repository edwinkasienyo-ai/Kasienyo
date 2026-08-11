#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const { ensureEnterpriseLayout, resolvePublicRoot } = require("../config/paths");

ensureEnterpriseLayout();

const gitkeepDirs = [
  "storage/uploads",
  "storage/cache",
  "storage/logs",
  "storage/backups",
  "storage/temp",
  "storage/archives",
  "logs/system",
  "logs/errors",
  "logs/security",
  "logs/uploads",
  "logs/audit",
  "logs/queues",
  "logs/api"
];

gitkeepDirs.forEach((rel) => {
  const dir = path.join(ROOT, rel);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const keep = path.join(dir, ".gitkeep");
  if (!fs.existsSync(keep)) fs.writeFileSync(keep, "", "utf8");
});

const schemaSrc = path.join(ROOT, "sql", "schema.sql");
const schemaDst = path.join(ROOT, "database", "schema.sql");
if (fs.existsSync(schemaSrc) && !fs.existsSync(schemaDst)) {
  fs.copyFileSync(schemaSrc, schemaDst);
}

try {
  require("./enterprise-scaffold-modules.js");
} catch (err) {
  console.warn("[enterprise-init] module scaffold:", err.message);
}

const fePublic = path.join(ROOT, "frontend", "public");
const realIndex = path.join(ROOT, "public", "index.html");
if (fs.existsSync(fePublic) && !fs.existsSync(path.join(fePublic, "index.html")) && fs.existsSync(realIndex)) {
  try {
    const entries = fs.readdirSync(fePublic);
    if (!entries.length) {
      fs.rmdirSync(fePublic);
      console.log("[enterprise-init] Removed empty frontend/public (using /public for UI).");
    }
  } catch (_) {
    /* non-fatal */
  }
}

console.log("[enterprise-init] Layout ready.");
console.log("[enterprise-init] Public root:", resolvePublicRoot());
try { require("dotenv").config({ path: path.join(ROOT, ".env") }); } catch (_) { /* optional */ }
const initPort = Number(process.env.PORT || 8080);
console.log(`[enterprise-init] Next: npm start → http://localhost:${initPort}/`);
