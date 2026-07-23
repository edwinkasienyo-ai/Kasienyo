#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

async function main() {
  const root = process.cwd();
  const envPath = path.join(root, ".env");
  const sqlPath = path.join(root, "sql/migrations/026_central_sms_gateway.sql");
  if (!fs.existsSync(sqlPath)) {
    console.log("migration_026_skip: sql file missing");
    return;
  }
  const env = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\n/)) {
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const i = line.indexOf("=");
    env[line.slice(0, i)] = line.slice(i + 1).replace(/\r$/, "");
  }
  const conn = await mysql.createConnection({
    host: env.DB_HOST || "127.0.0.1",
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASS,
    database: env.DB_NAME,
    multipleStatements: true
  });
  const sql = fs.readFileSync(sqlPath, "utf8");
  await conn.query(sql);
  await conn.end();
  console.log("migration_026_ok");
}

main().catch((e) => {
  console.warn("migration_026_warn:", e.message);
  process.exit(0);
});
