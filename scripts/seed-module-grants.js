"use strict";
/**
 * Seed approved module_access_grants for institution LEADERSHIP only.
 * Teachers and other staff are deny-by-default until HOI grants access.
 */
const mysql = require("mysql2/promise");
const { portalModulesForRole } = require("../src/services/institutionProvisioningService");

const LEADERSHIP_ROLES = new Set([
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ADMIN",
  "SYSTEM_ADMINISTRATOR",
  "ICT_MANAGER"
]);

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  const query = (...args) => c.query(...args).then(([rows]) => rows);

  const [users] = await c.query(
    `SELECT id, institution_id, role FROM users
     WHERE role NOT IN ('SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER')
       AND institution_id IS NOT NULL`
  );

  let inserted = 0;
  for (const user of users) {
    const role = String(user.role || "").toUpperCase().replace(/[\s-]+/g, "_");
    if (!LEADERSHIP_ROLES.has(role)) continue;
    const moduleKeys = portalModulesForRole(role);
    for (const moduleKey of moduleKeys) {
      await c.query(
        `INSERT INTO module_access_grants
          (institution_id, user_id, module_key, permission_key, approved, approved_at, approval_note)
         VALUES (?, ?, ?, 'ACCESS', 1, NOW(), 'Leadership portal defaults')
         ON DUPLICATE KEY UPDATE approved = 1, approved_at = NOW()`,
        [user.institution_id, user.id, moduleKey]
      );
      inserted += 1;
    }
  }

  const [[count]] = await c.query("SELECT COUNT(*) AS n FROM module_access_grants WHERE approved = 1");
  console.log(JSON.stringify({
    users: users.length,
    leadershipRoles: [...LEADERSHIP_ROLES],
    grantOps: inserted,
    approvedTotal: count.n
  }, null, 2));
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
