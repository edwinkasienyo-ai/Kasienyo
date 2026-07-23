#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

async function main() {
  const db = process.env.DB_NAME || "iims_school_system";
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: db,
    multipleStatements: true
  });
  const baseSql = fs.readFileSync(
    path.join(__dirname, "..", "sql", "migrations", "030_marks_entry_suspended.sql"),
    "utf8"
  );
  const statements = baseSql.split(";").map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    try {
      await conn.query(stmt);
      console.log("OK:", stmt.slice(0, 72).replace(/\s+/g, " "));
    } catch (err) {
      const msg = String(err.message || "");
      if (msg.includes("Duplicate column")) {
        console.warn("SKIP (exists):", msg);
        continue;
      }
      throw err;
    }
  }
  await conn.end();
  console.log("[030] marks_entry_suspended migration complete");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
