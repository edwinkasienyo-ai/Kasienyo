"use strict";

const fs = require("fs");
const path = require("path");

const root = process.cwd();
const dashPath = path.join(root, "public", "dashboard.js");
const examRegPath = path.join(root, "public", "js", "imis-exam-engine-registry.js");
const restorePath = path.join(root, "public", "js", "imis-enterprise-modules-restore.js");

function extractVisibleExamTabs(src) {
  const block = src.match(/const VISIBLE_SIDEBAR_TABS = new Set\(\[([\s\S]*?)\]\)/);
  if (!block) return [];
  return [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

function extractExamModules(src) {
  const out = [];
  const re = /mod\(\{\s*id:\s*"([^"]+)"[\s\S]*?label:\s*"([^"]+)"[\s\S]*?examTab:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(src))) {
    out.push({ id: m[1], label: m[2], examTab: m[3] });
  }
  return out;
}

function extractParentModules(src) {
  const out = [];
  const re = /\{\s*id:\s*"([^"]+)"[\s\S]*?label:\s*"([^"]+)"[\s\S]*?group:\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(src))) {
    if (m.index < src.indexOf("const ENTERPRISE_PARENT_MODULES")) continue;
    if (m.index > src.indexOf("const SIDEBAR_SUBMODULES")) break;
    out.push({ id: m[1], label: m[2], group: m[3] });
  }
  return out;
}

function extractSidebarKeys(src) {
  const keys = [];
  const re = /^\s*"([a-z0-9-]+)":\s*\[/gm;
  let m;
  while ((m = re.exec(src))) keys.push(m[1]);
  return keys;
}

function extractExtraSubs(restoreSrc) {
  const block = restoreSrc.match(/const EXTRA_SUBS = \{([\s\S]*?)\n  \};/);
  if (!block) return {};
  const out = {};
  const parentRe = /"([a-z0-9-]+)":\s*(?:sub\(|\[)/g;
  let m;
  while ((m = parentRe.exec(block[1]))) {
    const parent = m[1];
    const start = m.index;
    const next = parentRe.exec(block[1]);
    parentRe.lastIndex = next ? next.index : block[1].length;
    const chunk = block[1].slice(start, next ? next.index : block[1].length);
    const subs = [...chunk.matchAll(/\["([^"]+)","([^"]+)"/g)].map((x) => ({ id: x[1], label: x[2] }));
    out[parent] = subs;
  }
  return out;
}

const dash = fs.readFileSync(dashPath, "utf8");
const examReg = fs.readFileSync(examRegPath, "utf8");
const restore = fs.readFileSync(restorePath, "utf8");

const visibleTabs = extractVisibleExamTabs(examReg);
const examModules = extractExamModules(examReg);
const grantableExam = examModules.filter((m) => visibleTabs.includes(m.examTab));
const parents = extractParentModules(dash);
const sidebarKeys = extractSidebarKeys(dash);
const extraSubs = extractExtraSubs(restore);

const parentsWithSubs = new Set([...sidebarKeys, ...Object.keys(extraSubs)]);
const parentsMissingSubs = parents.filter((p) => !parentsWithSubs.has(p.id));

console.log("=== IMIS Module Rights Matrix Audit ===\n");
console.log(`Parent modules in matrix: ${parents.length}`);
console.log(`SIDEBAR_SUBMODULES keys: ${sidebarKeys.length}`);
console.log(`Enterprise restore EXTRA_SUBS parents: ${Object.keys(extraSubs).length}`);
console.log(`Grantable exam submodules (VISIBLE_SIDEBAR_TABS): ${grantableExam.length}\n`);

console.log("--- Examination & Assessment (grantable) ---");
const focusOrder = [
  "Examination Planning",
  "In-session Management",
  "Exam Generation",
  "Marking & Entry",
  "Results Processing"
];
focusOrder.forEach((groupName) => {
  const items = grantableExam.filter((m) => {
    const chunk = examReg.slice(examReg.indexOf(`group: "${groupName.split(" ")[0]}`));
    return chunk.includes(`id: "${m.id}"`);
  });
  const byGroup = grantableExam.filter((m) => {
    const modChunk = examReg.match(new RegExp(`id:\\s*"${m.id}"[\\s\\S]*?group:\\s*"([^"]+)"`));
    return modChunk && modChunk[1] === groupName;
  });
  if (!byGroup.length) return;
  console.log(`\n[${groupName}] (${byGroup.length})`);
  byGroup.forEach((m) => console.log(`  - ${m.label} (${m.id} / ${m.examTab})`));
});

console.log("\n--- Parents without explicit submodules ---");
if (!parentsMissingSubs.length) {
  console.log("  None — all parent modules have submodule definitions.");
} else {
  parentsMissingSubs.forEach((p) => console.log(`  - ${p.label} (${p.id})`));
}

console.log("\n--- Enterprise hub submodule counts ---");
Object.entries(extraSubs)
  .sort(([a], [b]) => a.localeCompare(b))
  .forEach(([parent, subs]) => {
    console.log(`  ${parent}: ${subs.length} submodules`);
  });

const marksEntry = grantableExam.find((m) => m.id === "exam-entry");
console.log("\n--- Marks Entry only grant check ---");
console.log(marksEntry
  ? `  OK — grant key "exam-entry" (${marksEntry.label}) is listed as its own submodule.`
  : "  MISSING — exam-entry not found in grantable exam modules.");
