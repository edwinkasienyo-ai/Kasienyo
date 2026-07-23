#!/usr/bin/env node
"use strict";
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const rows = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE institution_code = '043/CS/001' OR LOWER(institution_name) LIKE '%wanyama%'
     ORDER BY id`
  );
  for (const row of rows) {
    const total = await query(
      `SELECT COUNT(*) AS n FROM learners WHERE institution_id = ?`,
      [row.id]
    );
    const byGrade = await query(
      `SELECT grade, COUNT(*) AS n FROM learners WHERE institution_id = ? GROUP BY grade ORDER BY grade`,
      [row.id]
    );
    console.error(`${row.id} | ${row.institution_code} | ${row.institution_name} | total=${total[0].n}`);
    byGrade.forEach((g) => console.error(`  ${g.grade}: ${g.n}`));
  }
  process.stdout.write(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
