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
  const [batch] = await c.query(
    `SELECT id, batch_number, batch_json, institution_id FROM exam_batch_numbers WHERE id IN (83, 89)`
  );
  console.log("BATCHES", JSON.stringify(batch, null, 2));
  const [win] = await c.query(
    `SELECT * FROM exam_entry_window WHERE batch_id IN (83, 89) ORDER BY updated_at DESC`
  ).catch(() => [[]]);
  console.log("ENTRY_WINDOW", JSON.stringify(win, null, 2));
  const [auth83] = await c.query(
    `SELECT staff_name, user_id, learning_areas_json, grades_json, streams_json, entry_start, entry_end, role_type
     FROM exam_entry_authorizations WHERE batch_id=83 AND staff_name != 'Batch Window'`
  );
  console.log("AUTH_83_COUNT", auth83.length);
  console.log("AUTH_83_SAMPLE", JSON.stringify(auth83.slice(0, 5), null, 2));
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
