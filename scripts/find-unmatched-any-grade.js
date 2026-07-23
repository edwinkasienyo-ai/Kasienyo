#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const NAMES = [
  "Nadra Hortalia", "Olgah Mellany", "Derrick Gift", "Holyfild Opondo", "Isaya Ogola",
  "Loreen Myangasi", "Agarot Mou", "Doreen Ochuodho", "Doreen Okoth", "Mitchelle Khandy",
  "France Osana", "Kevin Oloth", "Trevis Omondi"
];

(async () => {
  for (const name of NAMES) {
    const parts = name.split(" ");
    const last = parts[parts.length - 1];
    const first = parts[0];
    const rows = await query(
      `SELECT full_name, grade, stream FROM learners
       WHERE institution_id=3 AND (full_name LIKE ? OR full_name LIKE ? OR full_name LIKE ?)
       ORDER BY grade, stream LIMIT 10`,
      [`%${last}%`, `%${first}%`, `%${first.split("").reverse().join("")}%`]
    );
    const hits = rows.filter((r) => {
      const u = r.full_name.toUpperCase();
      return u.includes(last.toUpperCase()) || u.includes(first.toUpperCase().slice(0, 4));
    });
    console.log(`\n${name}:`);
    hits.forEach((h) => console.log(`  ${h.full_name} | ${h.grade} ${h.stream}`));
    if (!hits.length) console.log("  (none)");
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
