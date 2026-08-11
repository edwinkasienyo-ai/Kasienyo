#!/usr/bin/env node
"use strict";
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

(async () => {
  const instId = 3;
  const batchId = 56;
  const t0 = Date.now();
  const items = await wf.listNominalRoll(query, instId, batchId, { fresh: 1 });
  console.log(JSON.stringify({ nominal_roll_count: items.length, elapsed_ms: Date.now() - t0 }));
  const t1 = Date.now();
  const batches = await wf.listBatches(query, instId, { include_inactive: 1, include_workflow: 0 });
  console.log(JSON.stringify({ batches_count: (batches.items || batches).length, elapsed_ms: Date.now() - t1 }));
  process.exit(0);
})().catch((e) => {
  console.error("FAIL", e.message || e);
  process.exit(1);
});
