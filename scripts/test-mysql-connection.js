"use strict";

require("dotenv").config();
const mysql = require("mysql2/promise");

async function main() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASS || "";
  const database = process.env.DB_NAME || "iims_school_system";
  const ports = [...new Set([Number(process.env.DB_PORT || 3307), 3307, 3306])].filter((p) => p > 0);

  for (const port of ports) {
    try {
      const conn = await mysql.createConnection({ host, user, password, database, port });
      await conn.query("SELECT 1 AS ok");
      await conn.end();
      console.log(`OK MySQL ${host}:${port} user=${user} database=${database}`);
      process.exit(0);
    } catch (err) {
      console.log(`FAIL ${host}:${port} — ${err.message}`);
    }
  }
  process.exit(1);
}

main();
