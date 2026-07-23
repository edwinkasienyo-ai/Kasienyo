#!/usr/bin/env node
"use strict";
/**
 * Phase 3 — Artillery pilot load test runner.
 * Requires: npm i -g artillery
 * Set IMIS_LOAD_TEST_TOKEN to a valid JWT for institution_id=3 before running.
 *
 * Run: node scripts/run-phase3-load-test.js
 */
const { spawnSync } = require("child_process");
const path = require("path");

const config = path.join(__dirname, "..", "deploy", "artillery-pilot.yml");
const token = process.env.IMIS_LOAD_TEST_TOKEN || "";

if (!token) {
  console.error("Set IMIS_LOAD_TEST_TOKEN to a valid API JWT (institution 3 pilot user).");
  console.error("Example: $env:IMIS_LOAD_TEST_TOKEN='eyJ...'; node scripts/run-phase3-load-test.js");
  process.exit(1);
}

const result = spawnSync(
  "artillery",
  ["run", "--output", path.join(__dirname, "reports", "artillery-pilot.json"), config],
  { stdio: "inherit", env: { ...process.env, IMIS_LOAD_TEST_TOKEN: token } }
);
process.exit(result.status ?? 1);
