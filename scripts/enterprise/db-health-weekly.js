#!/usr/bin/env node
"use strict";

/**
 * Weekly DB health report — indexes, connection stats, large tables.
 * Cron: deploy/enterprise/phase10-db-health-cron.sh
 */

require("dotenv").config();
const { query } = require("../../src/config/db");

async function main() {
  const dbName = process.env.DB_NAME || "iims_school_system";
  console.log(`\n=== DB Health Report ${new Date().toISOString()} ===`);
  console.log(`Database: ${dbName}`);

  const threads = await query("SHOW STATUS LIKE 'Threads_connected'");
  const maxConn = await query("SHOW VARIABLES LIKE 'max_connections'");
  console.log("\nConnections:", {
    threads: threads?.[0]?.Value,
    max: maxConn?.[0]?.Value
  });

  const tables = await query(
    `SELECT table_name, ROUND((data_length+index_length)/1024/1024,2) AS size_mb, table_rows
     FROM information_schema.tables
     WHERE table_schema=?
     ORDER BY (data_length+index_length) DESC
     LIMIT 15`,
    [dbName]
  );
  console.log("\nLargest tables:");
  tables.forEach((t) => console.log(`  ${t.table_name}: ${t.size_mb}MB (~${t.table_rows} rows)`));

  const dupIndexes = await query(
    `SELECT table_name, GROUP_CONCAT(index_name) AS indexes, COUNT(*) AS cnt
     FROM information_schema.statistics
     WHERE table_schema=?
     GROUP BY table_name, column_name, seq_in_index
     HAVING cnt > 1
     LIMIT 20`,
    [dbName]
  ).catch(() => []);
  if (dupIndexes.length) {
    console.log("\nPossible duplicate index columns:");
    dupIndexes.forEach((r) => console.log(`  ${r.table_name}: ${r.indexes}`));
  } else {
    console.log("\nNo obvious duplicate index columns detected.");
  }

  console.log("\nRecommendation: review MySQL slow log for queries >500ms.");
}

main().catch((err) => {
  console.error("[db-health]", err.message);
  process.exit(1);
});
