"use strict";
/**
 * Remove over-broad module_access_grants from non-leadership institution users.
 * Only Principal/HOI, HOI 2, and Deputy Principal retain implicit full access via role.
 * Teachers and other staff keep dashboard only until HOI grants modules explicitly.
 */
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
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  const [users] = await c.query(
    `SELECT id, institution_id, role, full_name, username
     FROM users
     WHERE institution_id IS NOT NULL
       AND role NOT IN ('SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER')`
  );

  let deleted = 0;
  let keptLeadership = 0;
  for (const user of users) {
    const role = String(user.role || "").toUpperCase().replace(/[\s-]+/g, "_");
    if (LEADERSHIP_ROLES.has(role)) {
      keptLeadership += 1;
      continue;
    }
    const [result] = await c.query(
      `DELETE FROM module_access_grants
       WHERE user_id = ? AND institution_id = ?`,
      [user.id, user.institution_id]
    );
    deleted += Number(result.affectedRows || 0);
  }

  const [[count]] = await c.query("SELECT COUNT(*) AS n FROM module_access_grants WHERE approved = 1");
  console.log(JSON.stringify({
    usersScanned: users.length,
    leadershipSkipped: keptLeadership,
    grantsDeleted: deleted,
    approvedRemaining: count.n
  }, null, 2));
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
