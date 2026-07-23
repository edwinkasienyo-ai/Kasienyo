"use strict";
/**
 * Remove all module_access_grants and ACCESS overrides from HOI / DHOI users.
 * Run once before SSD re-grants modules explicitly: node scripts/revoke-hoi-module-grants.js
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");

const LEADERSHIP_ROLES = new Set([
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION"
]);

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  const [users] = await c.query(
    `SELECT id, institution_id, role, full_name, username
     FROM users
     WHERE institution_id IS NOT NULL`
  );

  let grantsDeleted = 0;
  let overridesDeleted = 0;
  let leadershipUsers = 0;

  for (const user of users) {
    const role = String(user.role || "").toUpperCase().replace(/[\s-]+/g, "_");
    if (!LEADERSHIP_ROLES.has(role)) continue;
    leadershipUsers += 1;
    const [grantResult] = await c.query(
      `DELETE FROM module_access_grants WHERE user_id = ? AND institution_id = ?`,
      [user.id, user.institution_id]
    );
    grantsDeleted += Number(grantResult.affectedRows || 0);
    try {
      const [overrideResult] = await c.query(
        `DELETE FROM user_module_access_overrides
         WHERE user_id = ?
           AND (permission_key = 'ACCESS' OR permission_key IS NULL OR permission_key = '')`,
        [user.id]
      );
      overridesDeleted += Number(overrideResult.affectedRows || 0);
    } catch (_) {
      /* overrides table may be absent on older schemas */
    }
  }

  console.log(
    JSON.stringify(
      {
        leadershipUsers,
        grantsDeleted,
        overridesDeleted,
        note: "HOI/DHOI now require explicit SSD grants (IIMS_APPROVAL_GATE)."
      },
      null,
      2
    )
  );
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
