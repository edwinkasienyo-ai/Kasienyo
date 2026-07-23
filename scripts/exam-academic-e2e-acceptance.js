"use strict";

/**
 * Exam/Academic v2 acceptance checks (rev253) — no server required.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const { MANIFEST } = require("../config/exam-academic-module-manifest");
const { getWorkflowCatalog } = require("../config/exam-module-workflow-catalog");
const domainPrimary = require("../config/exam-domain-primary-modules");
const { createConfigStore, REV: CONFIG_REV } = require("../routes/exam-engine-config-store");

const EXPECTED = 150;
let pass = 0;
let fail = 0;

function ok(label) {
  pass++;
  console.log(`  OK  ${label}`);
}

function bad(label, detail) {
  fail++;
  console.error(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`);
}

function checkManifest() {
  const total = MANIFEST.modules?.length || 0;
  if (total === EXPECTED) ok(`manifest: ${total} modules`);
  else bad(`manifest module count`, `expected ${EXPECTED}, got ${total}`);
  const exam = MANIFEST.counts?.exam;
  const academic = MANIFEST.counts?.academic;
  if (exam === 111 && academic === 39) ok(`manifest split: exam=${exam}, academic=${academic}`);
  else bad("manifest split", `exam=${exam}, academic=${academic}`);
}

function checkWorkflowCatalog() {
  let verified = 0;
  MANIFEST.modules.forEach((m) => {
    const cat = getWorkflowCatalog(m.examTab, m.group);
    if (cat.verified) verified++;
  });
  if (verified === EXPECTED) ok(`workflow catalog: ${verified}/${EXPECTED} modules with 20+ flows`);
  else bad("workflow catalog", `${verified}/${EXPECTED} verified`);
}

function checkPillarManifest() {
  const file = path.join(ROOT, "public", "js", "workspaces", "pillar-manifest.json");
  if (!fs.existsSync(file)) {
    bad("pillar-manifest.json", "missing");
    return;
  }
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const count = data.modules?.length || 0;
  if (count === EXPECTED) ok(`pillar-manifest.json: ${count} entries (rev=${data.rev || "?"})`);
  else bad("pillar-manifest.json entries", `expected ${EXPECTED}, got ${count}`);
  const sample = MANIFEST.modules[0];
  const entry = (data.modules || []).find((m) => m.examTab === sample.examTab);
  const dir = path.join(ROOT, "public", "js", "workspaces", sample.engine, sample.examTab);
  if (entry && fs.existsSync(path.join(dir, "workspace.js"))) ok(`pillar files exist for sample ${sample.examTab}`);
  else bad("pillar workspace files", `missing for ${sample.examTab}`);
}

function checkConfigStore() {
  if (typeof createConfigStore === "function") ok(`config store module loaded (REV=${CONFIG_REV})`);
  else bad("config store module", "createConfigStore missing");
  const store = createConfigStore({ query: null }, {
    readFoundation: () => ({ policy: {}, workflow_state: "draft" }),
    writeFoundation: () => {},
    nowIso: () => new Date().toISOString()
  });
  if (store?.readConfiguration && store?.writeConfiguration) ok("config store API: read/write");
  else bad("config store API", "incomplete");
}

function checkDomainPrimaryConfig() {
  const tabs = domainPrimary.DOMAIN_PRIMARY_MODULES;
  if (tabs && tabs.size === EXPECTED) ok(`domain-primary config: ${tabs.size} modules`);
  else bad("domain-primary config", `size=${tabs?.size}`);
  const secondary = domainPrimary.LEGACY_SECONDARY_ONLY;
  if (secondary?.size >= 10) ok(`legacy-secondary tabs: ${secondary.size}`);
  else bad("legacy-secondary tabs", `size=${secondary?.size}`);
  if (typeof domainPrimary.isDomainPrimary === "function") ok("domain-primary isDomainPrimary()");
  else bad("domain-primary", "isDomainPrimary missing");
}

function checkClientDomainPrimary() {
  const file = path.join(ROOT, "public", "js", "imis-exam-domain-primary.js");
  if (!fs.existsSync(file)) {
    bad("imis-exam-domain-primary.js", "missing");
    return;
  }
  const src = fs.readFileSync(file, "utf8");
  if (src.includes("shouldBlockLegacyAutoOpen")) ok("client domain-primary exports shouldBlockLegacyAutoOpen");
  else bad("client domain-primary", "shouldBlockLegacyAutoOpen not found");
  if (src.includes("IMIS_EXAM_DOMAIN_PRIMARY")) ok("client IMIS_EXAM_DOMAIN_PRIMARY global");
  else bad("client domain-primary", "global not set");
}

function checkDashboardWiring() {
  const html = fs.readFileSync(path.join(ROOT, "public", "dashboard.html"), "utf8");
  if (html.includes("imis-exam-domain-primary.js?v=253")) ok("dashboard loads imis-exam-domain-primary.js?v=253");
  else bad("dashboard", "domain-primary script missing or wrong version");
  const specsIdx = html.indexOf("imis-exam-module-specs.js");
  const domainIdx = html.indexOf("imis-exam-domain-primary.js");
  const engineIdx = html.indexOf("imis-exam-engine.js");
  if (domainIdx > -1 && specsIdx > -1 && engineIdx > -1 && domainIdx < specsIdx && domainIdx < engineIdx) {
    ok("dashboard script order: domain-primary before specs/engine");
  } else bad("dashboard script order", "domain-primary must load before specs/engine");
}

function checkBuildStampAlignment() {
  const STAMP = "rev254-dashboard-advanced";
  const appJs = fs.readFileSync(path.join(ROOT, "src", "app.js"), "utf8");
  if (appJs.includes(`"${STAMP}"`)) ok(`app.js default IIMS_BUILD_STAMP=${STAMP}`);
  else bad("app.js build stamp", `expected default ${STAMP}`);
  const dashJs = fs.readFileSync(path.join(ROOT, "public", "dashboard.js"), "utf8");
  if (dashJs.includes(`CLIENT_UI_BUNDLE_ID = "${STAMP}"`)) ok(`dashboard.js CLIENT_UI_BUNDLE_ID=${STAMP}`);
  else bad("dashboard.js bundle id", `expected ${STAMP}`);
  const html = fs.readFileSync(path.join(ROOT, "public", "dashboard.html"), "utf8");
  if (html.includes(STAMP) && html.includes("dashboard.js?v=254")) ok("dashboard.html footer + dashboard.js?v=254");
  else bad("dashboard.html build stamp", `expected ${STAMP} and dashboard.js?v=254`);
}

function checkExamEngineRoute() {
  const file = path.join(ROOT, "routes", "exam-engine.js");
  const src = fs.readFileSync(file, "utf8");
  if (src.includes('REV = "rev253"')) ok("routes/exam-engine.js REV=rev253");
  else bad("routes/exam-engine.js", "REV not rev253");
  if (src.includes("createConfigStore") && src.includes("createMysqlStore")) ok("exam-engine routes: mysql + config store wired");
  else bad("exam-engine routes", "mysql/config store not wired");
}

console.log("Exam/Academic v2 acceptance (rev253)\n");
checkManifest();
checkWorkflowCatalog();
checkPillarManifest();
checkConfigStore();
checkDomainPrimaryConfig();
checkClientDomainPrimary();
checkDashboardWiring();
checkBuildStampAlignment();
checkExamEngineRoute();

console.log(`\nAcceptance: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
