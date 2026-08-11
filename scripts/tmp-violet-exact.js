#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const names = ["RIANA KAGEHA", "KOCH NYOK ABIEM", "IDAH WHITE", "BRIANNA KAGEHA", "VIDAH WHITE"];
  for (const n of names) {
    const rows = await query(
      `SELECT id, full_name, grade, stream FROM learners
       WHERE institution_id=3 AND grade='Grade 9' AND UPPER(full_name)=?`,
      [n]
    );
    console.log(n, rows);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
