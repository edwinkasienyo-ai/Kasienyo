"use strict";

require("dotenv").config();
const mysql = require("mysql2/promise");

async function main() {
  const host = process.env.DB_HOST || "127.0.0.1";
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASS || "";
  const database = process.env.DB_NAME || "iims_school_system";
  const ports = [...new Set([Number(process.env.DB_PORT || 3306), 3306, 3307])].filter((p) => p > 0);
  const errors = [];

  for (const port of ports) {
    try {
      const conn = await mysql.createConnection({ host, user, password, database, port, connectTimeout: 5000 });
      await conn.query("SELECT 1 AS ok");
      await conn.end();
      console.log(`[preflight] MySQL OK ${host}:${port} user=${user} database=${database}`);
      process.exit(0);
    } catch (err) {
      errors.push(`${host}:${port} — ${err.message}`);
    }
  }

  console.error("\n[preflight] MySQL is not reachable. Login will show 'Authentication policy check failed'.\n");
  errors.forEach((line) => console.error(`  - ${line}`));
  console.error(`
Fix (Laragon — recommended):
  1. Open Laragon → click Start All (MySQL must show port 3306).
  2. In .env set: DB_PORT=3306  DB_USER=root  DB_PASS=  (empty unless you set a Laragon password)
  3. Run: npm run db:import
  4. Run: npm start

If you use Docker MySQL instead:
  1. Stop Laragon MySQL (Laragon → Stop) OR stop Docker mysql — use only ONE.
  2. docker compose up -d mysql  (must show port 3307:3306 in Docker Desktop)
  3. In .env set: DB_PORT=3307  DB_PASS=change-me
`);
  process.exit(1);
}

main();
