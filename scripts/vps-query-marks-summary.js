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
  const [batches] = await c.query(
    `SELECT b.batch_number, m.batch_id, COUNT(*) AS c,
            GROUP_CONCAT(DISTINCT COALESCE(u.full_name, u.username) SEPARATOR ', ') AS enterers
     FROM exam_marks_records m
     JOIN exam_batch_numbers b ON b.id = m.batch_id
     LEFT JOIN users u ON u.id = m.entered_by
     WHERE m.institution_id IN (3, 4)
     GROUP BY m.batch_id
     ORDER BY m.batch_id DESC LIMIT 15`
  );
  console.log("MARKS_BY_BATCH", JSON.stringify(batches, null, 2));
  const [auth] = await c.query(
    `SELECT staff_name, learning_areas_json, grades_json, streams_json, user_id
     FROM exam_entry_authorizations WHERE batch_id IN (83, 89) LIMIT 50`
  ).catch(() => [[]]);
  console.log("ENTRY_AUTH", JSON.stringify(auth, null, 2));
  const [trail] = await c.query(
    `SELECT entered_by_name, learning_area, COUNT(*) c FROM exam_marks_entry_trail
     WHERE batch_id = 83 GROUP BY entered_by_name, learning_area ORDER BY c DESC LIMIT 30`
  ).catch(() => [[]]);
  console.log("TRAIL", JSON.stringify(trail, null, 2));
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
