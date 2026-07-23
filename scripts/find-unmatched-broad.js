#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

const PAIRS = [
  ["Grade 8", "Orange", "GIFT"],
  ["Grade 8", "Orange", "DERRICK"],
  ["Grade 8", "Orange", "NADRA"],
  ["Grade 8", "Orange", "HORT"],
  ["Grade 8", "Orange", "OLGA"],
  ["Grade 8", "Orange", "MELLAN"],
  ["Grade 8", "Orange", "TREVIS"],
  ["Grade 8", "Blue", "HOLY"],
  ["Grade 8", "Blue", "OPONDO"],
  ["Grade 8", "Blue", "ISAYA"],
  ["Grade 8", "Blue", "OGOLA"],
  ["Grade 8", "Blue", "LOREEN"],
  ["Grade 8", "Blue", "MYANG"],
  ["Grade 9", "Yellow", "AGAR"],
  ["Grade 9", "Yellow", "DOreen"],
  ["Grade 9", "Yellow", "OCHUOD"],
  ["Grade 9", "Yellow", "OKOTH"],
  ["Grade 9", "Yellow", "MITCHELL"],
  ["Grade 9", "Yellow", "KHAND"],
  ["Grade 9", "Orange", "BRAM"],
  ["Grade 9", "Orange", "WAREN"],
  ["Grade 9", "Orange", "FRANCE"],
  ["Grade 9", "Orange", "OSANA"],
  ["Grade 9", "Orange", "KEVIN"],
  ["Grade 9", "Orange", "OLOTH"]
];

(async () => {
  for (const [grade, stream, like] of PAIRS) {
    const rows = await query(
      `SELECT id, full_name FROM learners
       WHERE institution_id=3 AND grade=? AND stream=? AND full_name LIKE ? ORDER BY full_name`,
      [grade, stream, `%${like}%`]
    );
    console.log(`${grade} ${stream} %${like}%: ${rows.map((r) => r.full_name).join(" | ") || "(none)"}`);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
