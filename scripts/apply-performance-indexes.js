#!/usr/bin/env node
"use strict";

/**
 * Apply performance indexes from database/migrations/add_performance_indexes.sql
 * Duplicate-index errors are ignored.
 */

require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");

async function main() {
  const sqlPath = path.join(__dirname, "..", "database", "migrations", "add_performance_indexes.sql");
  const raw = fs.readFileSync(sqlPath, "utf8");
  const statements = raw
    .split(";")
    .map((s) => s.replace(/--[^\n]*/g, "").trim())
    .filter((s) => s.length > 0);

  let applied = 0;
  let skipped = 0;
  for (const sql of statements) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await query(sql);
      applied += 1;
      console.log(`[OK] ${sql.slice(0, 80)}...`);
    } catch (error) {
      const msg = String(error?.message || error);
      if (/Duplicate key name|already exists|ER_DUP_KEYNAME/i.test(msg)) {
        skipped += 1;
        console.log(`[SKIP] ${msg.slice(0, 120)}`);
      } else if (/Unknown column|doesn't exist|ER_BAD_FIELD|1146|1054/i.test(msg)) {
        skipped += 1;
        console.log(`[SKIP table/column] ${msg.slice(0, 120)}`);
      } else {
        console.error(`[FAIL] ${sql.slice(0, 80)}...`);
        console.error(msg);
      }
    }
  }
  console.log(`Done. Applied=${applied}, skipped=${skipped}, total=${statements.length}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
