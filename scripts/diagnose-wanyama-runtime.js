#!/usr/bin/env node
"use strict";
/** Compare learner counts: Docker DB vs host PM2 DB (if different). */
console.log = (...args) => console.error(...args);
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
const { query } = require("../src/config/db");

(async () => {
  const info = {
    db_host: process.env.DB_HOST || "127.0.0.1",
    db_port: process.env.DB_PORT || "3306",
    db_name: process.env.DB_NAME || "",
    node_env: process.env.NODE_ENV || ""
  };
  const institutions = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE institution_code = '043/CS/001' OR LOWER(institution_name) LIKE '%wanyama%'
     ORDER BY id`
  );
  const users = await query(
    `SELECT u.id, u.username, u.full_name, u.role, u.institution_id,
            i.institution_name, i.institution_code
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE LOWER(COALESCE(u.full_name,'')) LIKE '%edwin%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%edwin%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%trial%'
        OR LOWER(COALESCE(i.institution_name,'')) LIKE '%wanyama%'
     ORDER BY u.id`
  );
  const counts = [];
  for (const inst of institutions) {
    const total = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id = ?`, [inst.id]);
    const active = await query(
      `SELECT COUNT(*) n FROM learners WHERE institution_id = ?
       AND (status IS NULL OR TRIM(status) = '' OR LOWER(status) IN ('active','in session','continuing'))`,
      [inst.id]
    );
    counts.push({
      institution_id: inst.id,
      institution_name: inst.institution_name,
      institution_code: inst.institution_code,
      total_learners: Number(total[0]?.n || 0),
      active_learners: Number(active[0]?.n || 0)
    });
  }
  for (const user of users) {
    const c = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id = ?`, [user.institution_id]);
    user.learner_count = Number(c[0]?.n || 0);
  }
  process.stdout.write(JSON.stringify({ info, institutions: counts, users }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
