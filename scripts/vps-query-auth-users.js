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
  const [auth] = await c.query(
    `SELECT id, batch_id, staff_name, user_id, learning_areas_json, grades_json, streams_json
     FROM exam_entry_authorizations WHERE batch_id=83 AND staff_name != 'Batch Window'`
  );
  console.log("AUTH", JSON.stringify(auth, null, 2));
  const [users] = await c.query(
    `SELECT id, full_name, role, institution_id FROM users WHERE id IN (26,27,32,33,34,42,57) AND institution_id=3`
  );
  console.log("USERS", JSON.stringify(users, null, 2));
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
