"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

async function main() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASS || "";
  const schemaPath = path.join(process.cwd(), "sql", "schema.sql");
  if (!fs.existsSync(schemaPath)) {
    console.error("Missing sql/schema.sql");
    process.exit(1);
  }
  const sql = fs.readFileSync(schemaPath, "utf8");
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true
  });
  console.log(`Importing schema to ${host}:${port} as ${user}...`);
  await conn.query(sql);
  await conn.end();
  console.log("Schema import complete.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
