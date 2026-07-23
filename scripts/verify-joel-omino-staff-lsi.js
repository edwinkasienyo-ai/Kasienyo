#!/usr/bin/env node
"use strict";

require("dotenv").config();
const { query } = require("../src/config/db");

async function main() {
  const institutionId = 3;
  const sample = await query(
    `SELECT id, full_name, grade, stream, learner_serial_number, learner_system_id
     FROM learners WHERE institution_id = ? ORDER BY id LIMIT 5`,
    [institutionId]
  );
  const [lsiStats] = await query(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN learner_system_id IS NULL OR learner_system_id = '' THEN 1 ELSE 0 END) AS empty_lsi
     FROM learners WHERE institution_id = ?`,
    [institutionId]
  );
  const [teacherCount] = await query(`SELECT COUNT(*) AS c FROM teacher_profiles WHERE institution_id = ?`, [institutionId]);
  const [userCount] = await query(`SELECT COUNT(*) AS c FROM users WHERE institution_id = ?`, [institutionId]);
  const hoi = await query(
    `SELECT id, full_name, username, role FROM users WHERE institution_id = ? AND LOWER(username) = 'demo001' LIMIT 1`,
    [institutionId]
  );
  console.log(JSON.stringify({ sample, lsiStats, teacherCount, userCount, hoi }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
