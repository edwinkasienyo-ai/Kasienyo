#!/usr/bin/env node
"use strict";
require("dotenv").config();
const mysql = require("mysql2/promise");

async function tableExists(conn, name) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1`,
    [name]
  );
  return rows.length > 0;
}

async function run(conn, sql) {
  try {
    await conn.query(sql);
    console.log("OK:", sql.slice(0, 72).replace(/\s+/g, " "));
  } catch (err) {
    const msg = String(err.message || "");
    if (/Duplicate column|already exists/i.test(msg)) {
      console.warn("SKIP:", msg.slice(0, 140));
      return;
    }
    if (/doesn't exist/i.test(msg) && /^ALTER TABLE/i.test(sql.trim())) {
      console.warn("SKIP (no table):", sql.slice(0, 80));
      return;
    }
    throw err;
  }
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system",
    multipleStatements: true
  });

  const archiveCols = [
    ["exam_marks_records", [
      "ALTER TABLE exam_marks_records ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE exam_marks_records ADD COLUMN archived_reason TEXT NULL",
      "ALTER TABLE exam_marks_records ADD COLUMN archived_by BIGINT NULL",
      "ALTER TABLE exam_marks_records ADD COLUMN archived_at DATETIME NULL"
    ]],
    ["exam_marks_drafts", [
      "ALTER TABLE exam_marks_drafts ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE exam_marks_drafts ADD COLUMN archived_reason TEXT NULL",
      "ALTER TABLE exam_marks_drafts ADD COLUMN archived_by BIGINT NULL",
      "ALTER TABLE exam_marks_drafts ADD COLUMN archived_at DATETIME NULL"
    ]],
    ["formative_assessments", [
      "ALTER TABLE formative_assessments ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE formative_assessments ADD COLUMN archived_reason TEXT NULL",
      "ALTER TABLE formative_assessments ADD COLUMN archived_by BIGINT NULL",
      "ALTER TABLE formative_assessments ADD COLUMN archived_at DATETIME NULL"
    ]]
  ];

  for (const [table, statements] of archiveCols) {
    if (!(await tableExists(conn, table))) {
      console.warn("SKIP table missing:", table);
      continue;
    }
    for (const sql of statements) await run(conn, sql);
  }

  await conn.end();
  console.log("[033] column migration complete (triggers applied separately as MySQL root)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
