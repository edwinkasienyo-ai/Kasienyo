#!/usr/bin/env node
"use strict";

require("dotenv").config();
const {
  seedJoelOminoStaff,
  loadStaffSpecFromFile
} = require("../src/services/joelOminoStaffSeed");

async function main() {
  const spec = loadStaffSpecFromFile();
  if (!Array.isArray(spec.staff) || !spec.staff.length) {
    console.error(
      "[IMIS] scripts/data/joel-omino-staff.json has no staff rows.\n" +
        'Add entries like: { "full_name": "JANE DOE", "portal_role": "Teacher" }'
    );
    process.exit(1);
  }
  console.log("[IMIS] Seeding Joel Omino staff (teachers + portal users)…");
  const result = await seedJoelOminoStaff(spec);
  console.log(JSON.stringify(result, null, 2));
  if (result.credentials?.length) {
    console.log("\n[IMIS] New portal credentials (share securely):");
    result.credentials.forEach((row) => {
      console.log(`- ${row.full_name} | ${row.role} | username: ${row.username} | password: ${row.password}`);
    });
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
