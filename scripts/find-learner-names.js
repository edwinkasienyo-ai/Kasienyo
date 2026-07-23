#!/usr/bin/env node
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id=3 AND status='Active'
     AND grade='Grade 9' AND stream='Blue'
     ORDER BY full_name`
  );
  const q = (process.argv[2] || "agulu").toLowerCase();
  r.filter((x) => x.full_name.toLowerCase().includes(q)).forEach((x) => console.log(`${x.id}|${x.full_name}`));
  process.exit(0);
})();
