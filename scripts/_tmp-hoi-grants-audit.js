#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const summary = await query(`
    SELECT u.role,
           COUNT(*) AS users,
           SUM(CASE WHEN o.user_id IS NOT NULL THEN 1 ELSE 0 END) AS with_any_override,
           SUM(CASE WHEN g.user_id IS NOT NULL THEN 1 ELSE 0 END) AS with_any_grant
    FROM users u
    LEFT JOIN (SELECT DISTINCT user_id FROM user_module_access_overrides) o ON o.user_id = u.id
    LEFT JOIN (SELECT DISTINCT user_id FROM module_access_grants WHERE approved = 1) g ON g.user_id = u.id
    WHERE u.is_active = 1
      AND u.role IN ('HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','DEPUTY_HEAD_OF_INSTITUTION','ADMIN','ICT_MANAGER')
    GROUP BY u.role
  `);
  console.log("=== HOI GRANT SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));

  const inst3 = await query(`
    SELECT u.id, u.username, u.role,
           (SELECT COUNT(*) FROM user_module_access_overrides o WHERE o.user_id = u.id) AS overrides,
           (SELECT COUNT(*) FROM module_access_grants g WHERE g.user_id = u.id AND g.approved = 1) AS grants
    FROM users u
    WHERE u.institution_id = 3 AND u.is_active = 1
      AND u.role IN ('HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','DEPUTY_HEAD_OF_INSTITUTION','ADMIN','ICT_MANAGER')
  `);
  console.log("\n=== INSTITUTION 3 LEADERS ===");
  console.log(JSON.stringify(inst3, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
