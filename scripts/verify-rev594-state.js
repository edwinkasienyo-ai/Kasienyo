#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const vm = require("vm");
const { query } = require("../src/config/db");

async function main() {
  console.log("=== TEST 1: WORKING FOLDER ===");
  console.log("cwd:", process.cwd());
  console.log("IIMS_BUILD_STAMP:", process.env.IIMS_BUILD_STAMP);
  console.log("IMIS_LIVE_ONLY_INSTITUTIONS:", process.env.IMIS_LIVE_ONLY_INSTITUTIONS);

  console.log("\n=== TEST 2: DATABASE (local MySQL) ===");
  const inst = await query(
    "SELECT id, institution_name FROM institutions WHERE is_active = 1 ORDER BY id"
  );
  console.log("Active institutions:", inst.length);
  inst.forEach((i) => console.log(" -", i.id, i.institution_name));

  const batches = await query(
    "SELECT id, institution_id, batch_number FROM exam_batch_numbers ORDER BY id"
  );
  console.log("Batches in DB:", batches.length);
  batches.forEach((b) => console.log(" -", b.id, "inst", b.institution_id, b.batch_number));

  const marks = await query(
    "SELECT institution_id, COUNT(*) n FROM exam_marks_records GROUP BY institution_id"
  );
  console.log(
    "Marks preserved:",
    marks.map((m) => `inst${m.institution_id}:${m.n}`).join(", ") || "none"
  );

  console.log("\n=== TEST 3: EXAM SIDEBAR REGISTRY ===");
  const regCode = fs.readFileSync("public/js/imis-exam-engine-registry.js", "utf8");
  const ctx = {};
  vm.runInNewContext(
    regCode + "; this.IMIS_EXAM_ENGINE_REGISTRY = IMIS_EXAM_ENGINE_REGISTRY;",
    ctx
  );
  const groups = ctx.IMIS_EXAM_ENGINE_REGISTRY.getSidebarSubmodules()
    .filter((x) => x.groupLabel && !x.targetModule)
    .map((x) => x.groupLabel);
  console.log("Focus groups:", groups.join(" | "));
  const bad = groups.some((g) =>
    /Exam Entry|Results Processing|Assessment Intelligence/i.test(g)
  );
  console.log("Purged pillars visible?", bad ? "YES (BAD)" : "NO (OK)");

  console.log("\n=== TEST 4: AA TABS ===");
  const shell = fs.readFileSync("public/js/modules/assessment-academic/shell.js", "utf8");
  const tabBlock = shell.match(/ASSESSMENT_ACADEMIC_TABS = \[([\s\S]*?)\];/);
  console.log("Tab block includes Marks Entry?", shell.includes('"marks-entry"') ? "YES" : "NO");
  console.log("Tab block includes Result Processing?", shell.includes('"result-processing"') ? "YES" : "NO");

  console.log("\n=== TEST 5: module-loader cache bust ===");
  const ml = fs.readFileSync("public/js/module-loader.js", "utf8");
  const regV = ml.match(/imis-exam-engine-registry\.js\?v=([^"]+)/);
  const shellV = ml.match(/shell\.js\?v=([^"]+)/);
  console.log("registry:", regV ? regV[1] : "?");
  console.log("shell:", shellV ? shellV[1] : "?");

  console.log("\n=== TEST 6: NOT DOCKER/PM2 (local dev) ===");
  console.log(
    "This folder runs via: npm start -> node src/server.js on port 5080"
  );
  console.log(
    "Docker/PM2 on VPS uses separate image (public/ baked in) — local edits do NOT auto-deploy there."
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
