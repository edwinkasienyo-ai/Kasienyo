"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  const [rows] = await c.query(
    `SELECT id, institution_id, batch_number, status,
            JSON_EXTRACT(batch_json, '$.entry_window') AS entry_window
     FROM exam_batch_numbers
     WHERE institution_id IN (3, 4) AND status = 'active'
     ORDER BY institution_id, id DESC LIMIT 12`
  );
  console.log(JSON.stringify(rows, null, 2));
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
