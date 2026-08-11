#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

(async () => {
  const instId = Number(process.argv[2] || 3);
  const t0 = Date.now();
  const items = await wf.listBatches(query, instId, { include_inactive: "1", include_workflow: "0" });
  const ms = Date.now() - t0;
  console.log(`listBatches institution=${instId} rows=${items.length} ms=${ms}`);
  items.slice(0, 6).forEach((b) => console.log(`  ${b.id} ${b.batch_number}`));
  process.exit(items.length ? 0 : 1);
})().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
