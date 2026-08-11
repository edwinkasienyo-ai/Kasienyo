#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  for (const stream of ["Blue", "Violet"]) {
    const rows = await query(
      `SELECT id, full_name FROM learners
       WHERE institution_id=3 AND status='Active' AND grade='Grade 9' AND stream=?
       ORDER BY full_name`,
      [stream]
    );
    console.log(`\n=== ${stream} (${rows.length}) ===`);
    const needles = stream === "Blue"
      ? ["BRAN", "BRIGHT", "CLID", "AMON", "GRAN", "NYAMB", "FIDEL"]
      : ["BRIAN", "KAGE", "VID", "WHITE", "AZW", "AQU", "KOCH"];
    for (const n of needles) {
      const m = rows.filter((r) => r.full_name.toUpperCase().includes(n));
      if (m.length) console.log(` ${n}:`, m.map((r) => r.full_name).join("; "));
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
