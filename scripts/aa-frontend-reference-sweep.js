#!/usr/bin/env node
"use strict";
/**
 * Sweep AA submodule files for IMIS_AA_SHARED method references vs aa-shared.js exports.
 */
const fs = require("fs");
const path = require("path");

const root = process.cwd();
const sharedPath = path.join(root, "public/js/modules/assessment-academic/aa-shared.js");
const aaDir = path.join(root, "public/js/modules/assessment-academic");

const sharedSrc = fs.readFileSync(sharedPath, "utf8");
const exportBlock = sharedSrc.match(/global\.IMIS_AA_SHARED\s*=\s*\{([\s\S]*?)\};/);
if (!exportBlock) {
  console.error("Could not parse IMIS_AA_SHARED exports");
  process.exit(1);
}
const exported = new Set(
  exportBlock[1]
    .split(",")
    .map((line) => line.trim().split(/[\s:/]/)[0])
    .filter(Boolean)
);
exported.add("DEFAULT_TIMEOUT_MS");

const files = fs.readdirSync(aaDir, { recursive: true }).filter((f) => String(f).endsWith(".js"));
const missing = new Map();
const patterns = [
  /AA\(\)\.(\w+)/g,
  /global\.IMIS_AA_SHARED\.(\w+)/g,
  /\bAA\.(\w+)/g
];

for (const rel of files) {
  const fp = path.join(aaDir, rel);
  const src = fs.readFileSync(fp, "utf8");
  for (const re of patterns) {
    let m;
    while ((m = re.exec(src))) {
      const name = m[1];
      if (["then", "catch", "call", "apply", "bind"].includes(name)) continue;
      if (!exported.has(name)) {
        if (!missing.has(name)) missing.set(name, []);
        missing.get(name).push(String(rel).replace(/\\/g, "/"));
      }
    }
  }
}

console.log("IMIS_AA_SHARED exports:", [...exported].sort().join(", "));
if (!missing.size) {
  console.log("OK — no missing AA shared references.");
  process.exit(0);
}
console.log("\nMISSING references:");
for (const [name, refs] of missing) {
  console.log(`  ${name}: ${[...new Set(refs)].join(", ")}`);
}
process.exit(1);
