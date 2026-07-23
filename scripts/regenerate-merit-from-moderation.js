#!/usr/bin/env node
"use strict";

/**
 * Joel Omino — rebuild nominal roll from moderation marks_json and regenerate merit.
 * Use when moderation has learners but nominal roll / merit list / marks entry are empty.
 *
 * Usage:
 *   node scripts/regenerate-merit-from-moderation.js 23
 *   node scripts/regenerate-merit-from-moderation.js 23 --grade "Grade 1"
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

function parseArgs(argv) {
  const batchId = Number(argv[2] || 0);
  let grade = "Grade 1";
  for (let i = 3; i < argv.length; i += 1) {
    if (argv[i] === "--grade" && argv[i + 1]) {
      grade = String(argv[i + 1]);
      i += 1;
    }
  }
  return { batchId, grade };
}

async function main() {
  const { batchId, grade } = parseArgs(process.argv);
  if (!batchId) {
    console.error("Usage: node scripts/regenerate-merit-from-moderation.js BATCH_ID [--grade \"Grade 1\"]");
    process.exit(1);
  }

  const result = await wf.regenerateMeritFromModeration(query, JOEL_INST, batchId, USER_ID, { grade });
  if (result.error) {
    console.error("[IMIS] regenerate-merit-from-moderation failed:", result.error);
    process.exit(result.status || 1);
  }

  console.log("\n=== Regenerate Merit From Moderation ===");
  console.log(`Batch: ${result.batch_number} (#${result.batch_id})`);
  console.log(`Moderation learners (Grade 1 filter): ${result.moderation_learners}`);
  console.log(`Nominal roll added: ${result.nominal_roll_added}`);
  console.log(`Merit regenerated: ${result.merit_regenerated ? "yes" : "no"}`);
  if (result.counts) {
    console.log("Counts after fix:", JSON.stringify(result.counts, null, 2));
  }
  console.log("\n", result.message || "Done.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] regenerate-merit-from-moderation failed:", err.message || err);
  process.exit(1);
});
