#!/usr/bin/env node
/**
 * Node-native MySQL dump when mysqldump CLI is unavailable (Windows local dev).
 * Usage: node scripts/node-mysql-dump.js [output.sql]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const DB = process.env.DB_NAME || "iims_school_system";
const OUT =
  process.argv[2] ||
  path.join(__dirname, "..", "backups", `local-export-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}.sql`);

function esc(val) {
  if (val === null || val === undefined) return "NULL";
  if (Buffer.isBuffer(val)) return `X'${val.toString("hex")}'`;
  if (val instanceof Date) return `'${val.toISOString().slice(0, 19).replace("T", " ")}'`;
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "boolean") return val ? "1" : "0";
  if (typeof val === "object") return `'${JSON.stringify(val).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
  return `'${String(val).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
}

async function main() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    multipleStatements: true
  });
  const ws = fs.createWriteStream(OUT, { encoding: "utf8" });
  const write = (s) =>
    new Promise((resolve, reject) => {
      ws.write(s, (err) => (err ? reject(err) : resolve()));
    });

  await write(`-- Node dump ${new Date().toISOString()}\n`);
  await write(`SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nSET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\n`);
  await write(`CREATE DATABASE IF NOT EXISTS \`${DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n`);
  await write(`USE \`${DB}\`;\n`);

  const [tables] = await conn.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name`,
    [DB]
  );

  let totalRows = 0;
  for (const { TABLE_NAME, table_name } of tables) {
    const table = TABLE_NAME || table_name;
    const [createRows] = await conn.query(`SHOW CREATE TABLE \`${DB}\`.\`${table}\``);
    const createRow = createRows[0] || {};
    const createSql = createRow["Create Table"] || createRow["Create View"] || Object.values(createRow).find((v) => typeof v === "string" && /CREATE TABLE/i.test(v));
    if (!createSql) throw new Error(`No CREATE statement for ${table}`);
    await write(`\nDROP TABLE IF EXISTS \`${table}\`;\n${createSql};\n`);
    const [rows] = await conn.query(`SELECT * FROM \`${DB}\`.\`${table}\``);
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]).map((c) => `\`${c}\``).join(", ");
    const batchSize = 100;
    for (let i = 0; i < rows.length; i += batchSize) {
      const chunk = rows.slice(i, i + batchSize);
      const values = chunk.map((row) => `(${Object.values(row).map(esc).join(", ")})`).join(",\n");
      await write(`INSERT INTO \`${table}\` (${cols}) VALUES\n${values};\n`);
    }
    totalRows += rows.length;
    process.stderr.write(`dumped ${table}: ${rows.length} rows\n`);
  }

  await write(`SET FOREIGN_KEY_CHECKS=1;\n`);
  ws.end();
  await new Promise((r) => ws.on("finish", r));
  await conn.end();
  const stat = fs.statSync(OUT);
  console.log(JSON.stringify({ out: OUT, bytes: stat.size, mb: (stat.size / 1048576).toFixed(2), tables: tables.length, totalRows }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
