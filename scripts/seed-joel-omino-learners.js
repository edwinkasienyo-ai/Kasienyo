#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { seedJoelOminoLearners } = require("../src/services/joelOminoLearnersSeed");

async function main() {
  const force = process.argv.includes("--force");
  console.log("[IMIS] Seeding Joel Omino Comprehensive School learners…");
  const result = await seedJoelOminoLearners({ force });
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Seed failed:", err.message || err);
  process.exit(1);
});
