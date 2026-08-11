#!/usr/bin/env node
"use strict";
/**
 * Cross-reference bootstrap legacy route files: calls vs imports + local defs.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SHARED = path.join(ROOT, "src/bootstrap/shared.js");
const sharedSrc = fs.readFileSync(SHARED, "utf8");
const exported = new Set();
const exportMatch = sharedSrc.match(/module\.exports\s*=\s*\{([\s\S]*?)\n\};/);
if (exportMatch) {
  exportMatch[1].split(",").forEach((line) => {
    const m = line.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)/);
    if (m) exported.add(m[1]);
  });
}

const sharedImported = new Set();
const importBlocks = sharedSrc.matchAll(/const\s*\{([^}]+)\}\s*=\s*require\([^)]+\)/g);
for (const block of importBlocks) {
  block[1].split(",").forEach((part) => {
    const name = part.trim().split(":")[0].trim();
    if (name && /^[A-Za-z_]/.test(name)) sharedImported.add(name);
  });
}

function localDefs(src) {
  const defs = new Set();
  for (const m of src.matchAll(/(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) defs.add(m[1]);
  for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:async\s*)?\(/g)) defs.add(m[1]);
  for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:async\s+)?function/g)) defs.add(m[1]);
  return defs;
}

function parseSharedImport(src) {
  const names = new Set();
  const m = src.match(/require\(["']\.\.\/shared["']\)/);
  if (!m) return names;
  const block = src.match(/const\s*\{([\s\S]*?)\}\s*=\s*require\(["']\.\.\/shared["']\)/);
  if (!block) return names;
  block[1].split(",").forEach((part) => {
    const n = part.trim().split(":")[0].trim();
    if (n) names.add(n);
  });
  return names;
}

function calledIdentifiers(src) {
  const skip = new Set([
    "if", "for", "while", "switch", "catch", "return", "typeof", "instanceof", "new", "await",
    "async", "function", "const", "let", "var", "true", "false", "null", "undefined", "Number",
    "String", "Boolean", "Array", "Object", "Date", "Math", "JSON", "Promise", "Set", "Map",
    "Error", "parseInt", "parseFloat", "isNaN", "console", "require", "module", "exports", "process",
    "Buffer", "RegExp", "Intl", "BigInt", "Symbol", "Proxy", "Reflect", "setTimeout", "setInterval",
    "clearTimeout", "clearInterval", "fetch", "Response", "Request", "Headers", "URL", "URLSearchParams"
  ]);
  const calls = new Set();
  for (const m of src.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) {
    if (!skip.has(m[1])) calls.add(m[1]);
  }
  return calls;
}

const dirs = [
  path.join(ROOT, "src/bootstrap"),
  path.join(ROOT, "src/bootstrap/legacy")
];
const files = [];
for (const dir of dirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (f.endsWith(".js")) files.push(path.join(dir, f));
  }
}

const suspects = [];
for (const file of files.sort()) {
  const rel = path.relative(ROOT, file);
  const src = fs.readFileSync(file, "utf8");
  try {
    require("child_process").execSync(`node --check "${file}"`, { stdio: "pipe" });
  } catch (e) {
    suspects.push({ file: rel, issue: "syntax", detail: String(e.stderr || e.message).split("\n")[0] });
  }
  const imports = parseSharedImport(src);
  const locals = localDefs(src);
  const calls = calledIdentifiers(src);
  for (const id of calls) {
    if (imports.has(id) || locals.has(id)) continue;
    if (exported.has(id) && !imports.has(id)) {
      suspects.push({ file: rel, issue: "missing-import", id, exported: true });
    }
  }
}

const seen = new Set();
const unique = [];
for (const s of suspects) {
  const key = `${s.file}:${s.issue}:${s.id || s.detail}`;
  if (seen.has(key)) continue;
  seen.add(key);
  unique.push(s);
}

console.log(JSON.stringify({ exported_count: exported.size, suspects: unique }, null, 2));
process.exit(unique.filter((s) => s.issue === "missing-import" || s.issue === "syntax").length ? 1 : 0);
