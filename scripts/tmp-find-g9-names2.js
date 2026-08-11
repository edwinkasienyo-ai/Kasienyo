#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const streams = { Orange: ["OTIENO", "OKOTH", "ALEX"], Blue: ["BRANAM", "CLIDE", "GRANNIS", "PALEK"], Violet: ["BRIAN", "KAGEHA", "VIDAH", "AZWINA", "AQUINA"] };
  for (const [stream, terms] of Object.entries(streams)) {
    console.log(`\n=== ${stream} ===`);
    for (const t of terms) {
      const rows = await query(
        `SELECT id, full_name FROM learners
         WHERE institution_id=3 AND status='Active' AND grade='Grade 9' AND stream=?
           AND UPPER(full_name) LIKE ?
         ORDER BY full_name LIMIT 15`,
        [stream, `%${t}%`]
      );
      console.log(` ${t}:`, rows.map((r) => `${r.full_name}(#${r.id})`).join("; ") || "—");
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
