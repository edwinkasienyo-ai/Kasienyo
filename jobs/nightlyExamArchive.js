#!/usr/bin/env node
"use strict";
/**
 * Nightly append-only export of active exam marks — excluded from disk cleanup.
 */
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const ARCHIVE_ROOT = process.env.IMIS_EXAM_ARCHIVE_DIR || "/var/backups/imis/exam-archive";

async function archiveExamDataNightly() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  const [rows] = await conn.query(
    `SELECT * FROM exam_marks_records WHERE COALESCE(is_archived,0)=0`
  );
  await conn.end();

  fs.mkdirSync(ARCHIVE_ROOT, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const archivePath = path.join(ARCHIVE_ROOT, `exam_marks_${date}.jsonl`);
  const stream = fs.createWriteStream(archivePath, { flags: "a" });
  for (const row of rows) {
    stream.write(`${JSON.stringify(row)}\n`);
  }
  await new Promise((resolve, reject) => {
    stream.end(resolve);
    stream.on("error", reject);
  });
  console.log(`[nightlyExamArchive] appended ${rows.length} rows to ${archivePath}`);
}

if (require.main === module) {
  archiveExamDataNightly().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { archiveExamDataNightly };
