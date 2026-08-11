#!/usr/bin/env node
"use strict";
/**
 * Load every src/bootstrap/*.js module and report load-time failures.
 * Catches missing imports/exports from the app.js split before they surface at runtime.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const BOOTSTRAP = path.join(ROOT, "src", "bootstrap");

function listJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listJsFiles(full));
    else if (entry.name.endsWith(".js")) out.push(full);
  }
  return out.sort();
}

function tryRequire(file) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  try {
    delete require.cache[require.resolve(file)];
    require(file);
    return null;
  } catch (err) {
    return { file: rel, message: err.message, stack: err.stack };
  }
}

function scanFreeIdentifiers(file) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const src = fs.readFileSync(file, "utf8");
  const hits = [];
  const fnRe = /function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  const defined = new Set();
  let m;
  while ((m = fnRe.exec(src))) defined.add(m[1]);

  const callRe = /\b([A-Za-z_$][\w$]*)\s*\(/g;
  const builtins = new Set([
    "require", "module", "exports", "console", "process", "Buffer", "setTimeout",
    "setImmediate", "clearTimeout", "clearImmediate", "Promise", "JSON", "Object",
    "Array", "String", "Number", "Boolean", "Date", "Math", "Error", "Map", "Set",
    "RegExp", "parseInt", "parseFloat", "isNaN", "isFinite", "encodeURIComponent",
    "decodeURIComponent", "encodeURI", "decodeURI", "fetch", "Response", "Request"
  ]);

  const suspicious = new Set();
  while ((m = callRe.exec(src))) {
    const name = m[1];
    if (builtins.has(name)) continue;
    if (defined.has(name)) continue;
    if (/^[A-Z]/.test(name)) continue;
    if (src.includes(`function ${name}`) || src.includes(`${name} =`) || src.includes(`const ${name}`) || src.includes(`let ${name}`) || src.includes(`var ${name}`)) continue;
    if (src.includes(`{ ${name}`) || src.includes(`, ${name}`)) continue;
    suspicious.add(name);
  }
  if (suspicious.size) {
    hits.push({ file: rel, suspicious: [...suspicious].sort() });
  }
  return hits;
}

const files = listJsFiles(BOOTSTRAP);
const loadErrors = [];
const identifierWarnings = [];

for (const file of files) {
  const err = tryRequire(file);
  if (err) loadErrors.push(err);
  identifierWarnings.push(...scanFreeIdentifiers(file));
}

console.log(`Scanned ${files.length} bootstrap file(s)\n`);

if (loadErrors.length) {
  console.log("=== LOAD ERRORS ===");
  loadErrors.forEach((e) => {
    console.log(`\n${e.file}\n  ${e.message}`);
  });
} else {
  console.log("No load errors — all bootstrap modules required successfully.");
}

const noisy = identifierWarnings.filter((w) => w.suspicious.some((s) => !s.startsWith("req") && !s.startsWith("res")));
if (noisy.length) {
  console.log("\n=== POSSIBLE UNDEFINED IDENTIFIERS (heuristic) ===");
  noisy.forEach((w) => {
    console.log(`${w.file}: ${w.suspicious.join(", ")}`);
  });
}

process.exit(loadErrors.length ? 1 : 0);
