"use strict";

/**
 * Applies sql/migrations/008_exam_academic_module_tables.sql (rev253).
 * Uses the same MySQL connection pattern as scripts/import-schema.js / preflight-mysql.js.
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const MIGRATION = path.join(__dirname, "..", "sql", "migrations", "008_exam_academic_module_tables.sql");
const MIGRATION_009 = path.join(__dirname, "..", "sql", "migrations", "009_exam_config_sessions_unique.sql");

async function connect() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASS || "";
  const database = process.env.DB_NAME || "iims_school_system";
  const ports = [...new Set([Number(process.env.DB_PORT || 3306), 3306, 3307])].filter((p) => p > 0);
  let lastErr;
  for (const port of ports) {
    try {
      const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database,
        multipleStatements: true,
        connectTimeout: 10000
      });
      return { conn, host, port, user, database };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("MySQL connection failed");
}

async function applySql(conn, filePath, label) {
  if (!fs.existsSync(filePath)) {
    console.log(`[skip] ${label} — file not found`);
    return;
  }
  const sql = fs.readFileSync(filePath, "utf8");
  console.log(`[migrate] Applying ${label}...`);
  await conn.query(sql);
  console.log(`[migrate] ${label} OK`);
}

async function main() {
  if (!fs.existsSync(MIGRATION)) {
    console.error("Missing sql/migrations/008_exam_academic_module_tables.sql");
    process.exit(1);
  }
  const { conn, host, port, user, database } = await connect();
  console.log(`[migrate] Connected ${host}:${port} user=${user} database=${database}`);
  try {
    await applySql(conn, MIGRATION, "008_exam_academic_module_tables.sql");
    await applySql(conn, MIGRATION_009, "009_exam_config_sessions_unique.sql (optional)");
  } finally {
    await conn.end();
  }
  console.log("[migrate] Exam/academic migration 008 complete.");
}

main().catch((err) => {
  console.error("[migrate] Failed:", err.message || err);
  process.exit(1);
});
