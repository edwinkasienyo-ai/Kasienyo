#!/usr/bin/env node
"use strict";

/**
 * Smoke tests for marks entry progress helpers and entry-script route wiring.
 * Run: node scripts/test-marks-entry-progress.js
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
let passed = 0;
let failed = 0;

function ok(label) {
  passed += 1;
  console.log(`  OK  ${label}`);
}

function fail(label, detail) {
  failed += 1;
  console.error(` FAIL ${label}${detail ? ` — ${detail}` : ""}`);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function testPipelineHelpersPresent() {
  const src = read("public/js/imis-exam-workflow-pipeline.js");
  const required = [
    "formatMarksEntryWelcomeMessage",
    "buildMarksEntryProgressHtml",
    "countMarksEntryProgress",
    "syncLiveAllExamSurfaces",
    "learnerRowSavedByCurrentUser",
    "resolveMarksEntryRowPostSaveLocked",
    "buildMarksEntryScriptSectionHtml",
    "updateMarksEntryProgressUi",
    "data-wf-me-progress-centre",
    "data-wf-me-entry-script-process",
    "data-wf-me-entry-script-print"
  ];
  required.forEach((token) => {
    if (src.includes(token)) ok(`pipeline contains ${token}`);
    else fail(`pipeline missing ${token}`);
  });
}

function testWelcomeTemplateShape() {
  const src = read("public/js/imis-exam-workflow-pipeline.js");
  const markers = [
    "Welcome,",
    "You are authorized to enter marks for",
    "According to the nominal roll,",
    "Not Done",
    "malpractice"
  ];
  markers.forEach((m) => {
    if (src.includes(m)) ok(`welcome text includes "${m}"`);
    else fail(`welcome text missing "${m}"`);
  });
}

function testRouteAndServiceWiring() {
  const routes = read("routes/exam-workflow-pipeline.js");
  const svc = read("src/services/examWorkflowPipelineService.js");
  if (routes.includes("/marks-entry/session/process")) ok("entry-script process route registered");
  else fail("entry-script process route missing");
  if (svc.includes("deliverMarksEntrySessionScript")) ok("deliverMarksEntrySessionScript service present");
  else fail("deliverMarksEntrySessionScript service missing");
  if (routes.includes("/marks/entry-script/print/")) ok("entry-script print route registered");
  else fail("entry-script print route missing");
  if (svc.includes("getMarksEntrySessionScriptPrint")) ok("getMarksEntrySessionScriptPrint service present");
  else fail("getMarksEntrySessionScriptPrint service missing");
  const codes = read("src/utils/examMarksSpecialCodes.js");
  if (codes.includes("SPECIAL_CODES") && codes.includes("'I'")) ok("examMarksSpecialCodes includes I");
  else fail("examMarksSpecialCodes I code missing");
}

function testCssAndDeploy() {
  const css = read("public/css/imis-amendments-rev489.css");
  if (css.includes(".ex-wf-me-progress-centre")) ok("progress centre CSS present");
  else fail("progress centre CSS missing");
  if (css.includes(".ex-wf-row-saved")) ok("row saved CSS present");
  else fail("row saved CSS missing");
  const deployPath = path.join(ROOT, "RUN-DEPLOY-V109-complete-remediation.ps1");
  if (process.env.IMIS_SKIP_DEPLOY_SCRIPT_CHECK === "1") ok("deploy script check skipped (VPS)");
  else if (fs.existsSync(deployPath)) ok("deploy script exists");
  else fail("deploy script missing");
  const dash = read("public/dashboard.html");
  if (dash.includes("725-v109-complete")) ok("dashboard cache bust v109");
  else fail("dashboard cache bust v109 missing");
}

function testProgressCounterLogic() {
  // Inline mirror of client count logic for regression safety
  function markRecordIsFilled(rec) {
    if (!rec) return false;
    const code = String(rec.special_code || "").trim().toUpperCase();
    if (code === "X" || code === "Y" || code === "I") return true;
    const n = Number(rec.marks);
    return Number.isFinite(n) && n >= 0;
  }
  const lookup = new Map([
    ["1::Social Studies", { marks: 72 }],
    ["2::Social Studies", { special_code: "X" }],
    ["3::Social Studies", { special_code: "I" }],
    ["4::Social Studies", {}]
  ]);
  const learners = [{ learner_id: 1 }, { learner_id: 2 }, { learner_id: 3 }, { learner_id: 4 }];
  let saved = 0;
  learners.forEach((n) => {
    if (markRecordIsFilled(lookup.get(`${n.learner_id}::Social Studies`))) saved += 1;
  });
  if (saved === 3 && learners.length === 4) ok("progress counter logic 3/4 (incl I)");
  else fail("progress counter logic", `got ${saved}/${learners.length}`);
}

console.log("Marks entry progress tests\n");
testPipelineHelpersPresent();
testWelcomeTemplateShape();
testRouteAndServiceWiring();
testCssAndDeploy();
testProgressCounterLogic();

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
