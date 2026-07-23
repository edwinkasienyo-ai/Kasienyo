"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const dashPath = path.join(root, "public", "dashboard.js");
const dashSrc = fs.readFileSync(dashPath, "utf8");

function extractBlock(name) {
  const re = new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`);
  const m = dashSrc.match(re);
  if (!m) return null;
  return m[1];
}

const sandbox = {
  global: {},
  window: {},
  console,
  Array,
  Object,
  Set,
  Map,
  String,
  Number,
  Boolean,
  Date,
  Math,
  JSON,
  RegExp
};
vm.createContext(sandbox);

const parentsRe = /const ENTERPRISE_PARENT_MODULES = (\[[\s\S]*?\n\]);/;
const parentsMatch = dashSrc.match(parentsRe);
if (!parentsMatch) {
  console.error("ENTERPRISE_PARENT_MODULES not found");
  process.exit(1);
}
vm.runInContext(`ENTERPRISE_PARENT_MODULES = ${parentsMatch[1]}`, sandbox);

const subsMatch = dashSrc.match(/const SIDEBAR_SUBMODULES = (\{[\s\S]*?\n\});/);
if (!subsMatch) {
  console.error("SIDEBAR_SUBMODULES not found");
  process.exit(1);
}
vm.runInContext(`SIDEBAR_SUBMODULES = ${subsMatch[1]}`, sandbox);

const restorePath = path.join(root, "public", "js", "imis-enterprise-modules-restore.js");
const restoreSrc = fs.readFileSync(restorePath, "utf8");
const extraSubsMatch = restoreSrc.match(/const EXTRA_SUBS = (\{[\s\S]*?\n  \};)/);
if (extraSubsMatch) {
  const helper = `
    function sub(parentId, focusKey, rows) {
      return rows.map(([id, label, focus, extra = {}]) => ({
        id, label, targetModule: parentId,
        options: { [focusKey]: focus, ...extra }
      }));
    }
    EXTRA_SUBS = ${extraSubsMatch[1]};
  `;
  vm.runInContext(helper, sandbox);
  vm.runInContext(
    `Object.entries(EXTRA_SUBS).forEach(([parentId, rows]) => {
      SIDEBAR_SUBMODULES[parentId] = rows.slice();
    });`,
    sandbox
  );
}

const parents = sandbox.ENTERPRISE_PARENT_MODULES;
const subs = sandbox.SIDEBAR_SUBMODULES;

const catalog = parents.map((p, index) => {
  const rows = Array.isArray(subs[p.id]) ? subs[p.id] : [];
  return {
    index: index + 1,
    id: p.id,
    label: p.label,
    group: p.group || "Modules",
    roles: p.roles || [],
    submoduleCount: rows.filter((r) => !r.groupLabel).length,
    submodules: rows
      .filter((r) => !r.groupLabel)
      .map((r) => ({ id: r.id, label: r.label, targetModule: r.targetModule }))
  };
});

const out = {
  generated: new Date().toISOString(),
  bundle: (dashSrc.match(/CLIENT_UI_BUNDLE_ID = "([^"]+)"/) || [])[1],
  parentModuleCount: catalog.length,
  totalSubmoduleCount: catalog.reduce((n, m) => n + m.submoduleCount, 0),
  modules: catalog
};

const outPath = path.join(root, "docs", "IMIS-MODULE-CATALOG-rev411.json");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), "utf8");
console.log(JSON.stringify({ outPath, parentModuleCount: out.parentModuleCount, totalSubmoduleCount: out.totalSubmoduleCount }, null, 2));
