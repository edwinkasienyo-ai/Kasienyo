#!/usr/bin/env node
"use strict";
/**
 * TASK 1 Step 1c — Import production read-only dump into LOCAL MySQL (replaces local DB).
 * Usage: node scripts/task1-import-prod-dump-local.js backups/prod-full-readonly-YYYYMMDD-HHMMSS.sql.gz
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const mysql = require("mysql2/promise");

const dumpPath = process.argv[2];
if (!dumpPath || !fs.existsSync(dumpPath)) {
  console.error("Usage: node scripts/task1-import-prod-dump-local.js <path-to.sql.gz>");
  process.exit(1);
}

const DB = process.env.DB_NAME || "iims_school_system";
const host = process.env.DB_HOST || "127.0.0.1";
const port = Number(process.env.DB_PORT || 3306);
const user = process.env.DB_USER || "root";
const pass = process.env.DB_PASS || "";

const TABLES = ["users", "learners", "exam_marks_records", "institutions", "exam_batch_numbers"];

async function counts(conn) {
  const out = {};
  for (const t of TABLES) {
    const [rows] = await conn.query(`SELECT COUNT(*) AS c FROM \`${t}\``);
    out[t] = Number(rows[0]?.c || 0);
  }
  return out;
}

(async () => {
  const admin = await mysql.createConnection({ host, port, user, password: pass, multipleStatements: true });
  const before = await (async () => {
    try {
      const tmp = await mysql.createConnection({ host, port, user, password: pass, database: DB });
      const c = await counts(tmp);
      await tmp.end();
      return c;
    } catch {
      return null;
    }
  })();

  console.log("LOCAL before import:", before);
  console.log("Importing dump (LOCAL only):", dumpPath);

  await admin.query(`DROP DATABASE IF EXISTS \`${DB}\``);
  await admin.query(`CREATE DATABASE \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.end();

  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password: pass,
    database: DB,
    multipleStatements: true,
    maxAllowedPacket: 256 * 1024 * 1024,
  });

  const sql = zlib.gunzipSync(fs.readFileSync(dumpPath)).toString("utf8");
  await conn.query(sql);
  const after = await counts(conn);
  await conn.end();

  console.log(JSON.stringify({
    production_dump: path.basename(dumpPath),
    production_was_read_only: true,
    local_before: before,
    local_after: after,
    note: "Production database was not modified — only read via mysqldump",
  }, null, 2));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
