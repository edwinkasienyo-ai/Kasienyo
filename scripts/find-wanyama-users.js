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
     WHERE LOWER(u.full_name) LIKE '%edwin%'
        OR LOWER(u.username) LIKE '%wanyama%'
        OR LOWER(u.full_name) LIKE '%wanyama%'
        OR LOWER(i.institution_name) LIKE '%wanyama%'
     ORDER BY u.id`
  );
  console.error("Users matching Wanyama/Edwin:");
  users.forEach((u) => {
    console.error(
      `user=${u.id} inst=${u.institution_id} learners=${u.learner_count} | ${u.username} | ${u.full_name} | ${u.institution_name} (${u.institution_code})`
    );
  });
  const allWanyama = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE LOWER(institution_name) LIKE '%wanyama%' OR institution_code = '043/CS/001'`
  );
  console.error("All Wanyama institutions:");
  for (const row of allWanyama) {
    const c = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id=?`, [row.id]);
    console.error(`  id=${row.id} code=${row.institution_code} name=${row.institution_name} learners=${c[0].n}`);
  }
  process.stdout.write(JSON.stringify({ users, institutions: allWanyama }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
