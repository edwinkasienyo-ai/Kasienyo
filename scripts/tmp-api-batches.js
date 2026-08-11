#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { listBatches } = require("../src/services/examWorkflowPipelineService");
const { query } = require("../src/config/db");
(async () => {
  const rows = await listBatches(query, 3, { include_inactive: "1", include_workflow: "0" });
  console.log("total", rows.length);
  console.log(JSON.stringify(rows.slice(0, 10).map((b) => ({ id: b.id, batch_number: b.batch_number, status: b.status })), null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
