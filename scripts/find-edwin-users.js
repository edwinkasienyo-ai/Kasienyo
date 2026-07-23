#!/usr/bin/env node
"use strict";
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const users = await query(
    `SELECT u.id, u.username, u.full_name, u.role, u.institution_id,
            i.institution_name, i.institution_code,
            (SELECT COUNT(*) FROM learners l WHERE l.institution_id = u.institution_id) AS learner_count
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE LOWER(u.username) LIKE '%edwin%'
        OR LOWER(u.full_name) LIKE '%edwin%'
        OR LOWER(u.username) LIKE '%trial%'
        OR u.institution_id IN (SELECT id FROM institutions WHERE LOWER(institution_name) LIKE '%wanyama%')
     ORDER BY u.id DESC
     LIMIT 50`
  );
  users.forEach((u) => {
    console.error(
      `user=${u.id} inst=${u.institution_id} learners=${u.learner_count} | ${u.username} | ${u.full_name} | ${u.institution_name}`
    );
  });
  process.stdout.write(JSON.stringify(users, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
