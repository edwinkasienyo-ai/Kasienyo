#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { purgeAllDemoData } = require("../src/services/purgeAllDemoDataService");

async function main() {
  console.log("[IMIS] Purging all demo data from database…");
  const summary = await purgeAllDemoData();
  console.log(JSON.stringify(summary, null, 2));
  console.log(`[IMIS] Done. Approximate rows affected: ${summary.total_deleted}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Purge failed:", err.message || err);
  process.exit(1);
});
