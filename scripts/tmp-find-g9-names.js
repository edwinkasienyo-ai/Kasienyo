#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
const names = [
  "Alex Otieno", "Kevin Okoth", "Branam Brightone", "Clide Amony",
  "Grannis Nyambeki", "Palek Mou Atem", "Briana Kagoha", "Koch Nyok", "Vidahwhite Azwina"
];
(async () => {
  for (const n of names) {
    const parts = n.split(/\s+/);
    const like = `%${parts[0]}%${parts[parts.length - 1]}%`;
    const rows = await query(
      `SELECT id, full_name, grade, stream FROM learners
       WHERE institution_id=3 AND status='Active' AND grade='Grade 9'
         AND (full_name LIKE ? OR full_name LIKE ?)
       ORDER BY stream, full_name LIMIT 8`,
      [like, `%${parts[0]}%`]
    );
    console.log(`\n${n}:`);
    rows.forEach((r) => console.log(`  [${r.stream}] ${r.full_name} (#${r.id})`));
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
