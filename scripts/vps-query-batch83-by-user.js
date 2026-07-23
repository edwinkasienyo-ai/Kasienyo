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
  const [byUser] = await c.query(
    `SELECT COALESCE(u.full_name, u.username, 'unknown') AS who,
            m.learning_area, COUNT(*) AS c
     FROM exam_marks_records m
     LEFT JOIN users u ON u.id = m.entered_by
     WHERE m.batch_id = 83
     GROUP BY m.entered_by, m.learning_area
     ORDER BY who, m.learning_area`
  );
  console.log("BY_USER_LA", JSON.stringify(byUser, null, 2));
  const [totals] = await c.query(
    `SELECT COALESCE(u.full_name, u.username) AS who, COUNT(*) AS total
     FROM exam_marks_records m
     LEFT JOIN users u ON u.id = m.entered_by
     WHERE m.batch_id = 83
     GROUP BY m.entered_by ORDER BY total DESC`
  );
  console.log("BY_USER_TOTAL", JSON.stringify(totals, null, 2));
  const [auth] = await c.query(
    `SELECT staff_name, learning_areas_json, grades_json, streams_json
     FROM exam_entry_authorizations
     WHERE batch_id = 83 AND staff_name != 'Batch Window'
     ORDER BY staff_name`
  );
  console.log("AUTH_COUNT", auth.length);
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
