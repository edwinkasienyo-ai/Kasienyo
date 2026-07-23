#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { seedWanyamaProfileAndLearners } = require("../src/services/wanyamaLearnersSeed");

async function main() {
  const force = process.argv.includes("--force");
  const idArg = process.argv.find((a) => a.startsWith("--institution-id="));
  const institutionId = idArg ? Number(idArg.split("=")[1]) : 0;
  console.log("[IMIS] Seeding Wanyama institution profile and learners…");
  const result = await seedWanyamaProfileAndLearners({ force, institutionId: institutionId || undefined });
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Seed failed:", err.message || err);
  process.exit(1);
});
