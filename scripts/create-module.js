#!/usr/bin/env node
"use strict";
/**
 * Scaffold a new IMIS frontend module (lazy-load by default).
 * Usage: node scripts/create-module.js --name=<kebab-name> --domain=<domain> [--core]
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const MODULE_LOADER = path.join(ROOT, "public/js/module-loader.js");

function parseArgs(argv) {
  const out = { name: "", domain: "", core: false };
  for (const arg of argv.slice(2)) {
    if (arg === "--core") out.core = true;
    else if (arg.startsWith("--name=")) out.name = arg.slice(7).trim();
    else if (arg.startsWith("--domain=")) out.domain = arg.slice(9).trim();
  }
  return out;
}

function toPascal(kebab) {
  return kebab
    .split("-")
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
}

function toGlobalName(kebab) {
  return `IMIS_${kebab.replace(/-/g, "_").toUpperCase()}`;
}

function validateKebab(s) {
  return /^[a-z][a-z0-9-]*$/.test(s);
}

function main() {
  const { name, domain, core } = parseArgs(process.argv);
  if (!name || !domain) {
    console.error("Usage: node scripts/create-module.js --name=<module-name> --domain=<domain> [--core]");
    process.exit(1);
  }
  if (!validateKebab(name) || !validateKebab(domain)) {
    console.error("Name and domain must be lowercase kebab-case (a-z, 0-9, hyphen).");
    process.exit(1);
  }

  const relDir = path.join("public", "js", "modules", domain);
  const absDir = path.join(ROOT, relDir);
  const fileName = `${name}.js`;
  const absFile = path.join(absDir, fileName);
  const srcPath = `/js/modules/${domain}/${fileName}`;
  const globalName = toGlobalName(name);
  const pascal = toPascal(name);

  if (fs.existsSync(absFile)) {
    console.error(`Already exists: ${path.relative(ROOT, absFile)}`);
    process.exit(1);
  }

  if (core) {
    console.warn("\n*** WARNING: --core requested ***");
    console.warn("Core/eager modules are how dashboard.js and the exam pipeline grew to 33k lines.");
    console.warn("Only auth, nav, and session wiring belong in the eager path.");
    console.warn("Re-run without --core unless you have explicit architecture approval.\n");
  } else {
    console.log("Lazy-load module (default). Register in module-loader.js — NOT dashboard.html eager list.");
  }

  fs.mkdirSync(absDir, { recursive: true });

  const starter = `/**
 * IMIS module: ${domain}/${name}
 * HARD CAP: 800 lines — run npm run check:module-size before commit.
 * Created via: node scripts/create-module.js --name=${name} --domain=${domain}${core ? " --core" : ""}
 */
(function (global) {
  "use strict";

  /**
   * @param {HTMLElement} container
   * @param {object} [options]
   */
  function mount(container, options = {}) {
    if (!container) return;
    container.innerHTML = \`
      <div class="module-header-card">
        <h3>${pascal}</h3>
        <p class="small-note">Replace this scaffold with real UI.</p>
      </div>\`;
  }

  global.${globalName} = {
    mount,
    moduleId: "${name}",
    domain: "${domain}"
  };
})(typeof window !== "undefined" ? window : globalThis);
`;

  fs.writeFileSync(absFile, starter, "utf8");
  console.log(`Created ${path.relative(ROOT, absFile)}`);

  const registrySnippet = core
    ? `<!-- EAGER (discouraged): add ONLY after architecture review -->
<script src="${srcPath}?v=NEW"></script>`
    : `// Add to an appropriate lazy array in public/js/module-loader.js (EXAM_SCRIPTS or a new domain array):
// "${srcPath}?v=NEW",
//
// Wire openModule() trigger in dashboard.js when this module has a targetModule id.`;

  console.log("\n--- Registration snippet ---\n");
  console.log(registrySnippet);
  console.log("\n--- Pre-commit checks ---\n");
  console.log("npm run check:module-size && npm run check:eager-payload");
  console.log("\nSee docs/MODULE-DEVELOPMENT-STANDARD.md\n");
}

main();
