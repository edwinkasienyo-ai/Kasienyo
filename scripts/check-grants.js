"use strict";
const mysql = require("mysql2/promise");
(async () => {
  const c = await mysql.createConnection({
    host: "127.0.0.1",
    user: "root",
    database: "iims_school_system"
  });
  const [[g]] = await c.query("SELECT COUNT(*) AS n FROM module_access_grants");
  const [[a]] = await c.query("SELECT COUNT(*) AS n FROM module_access_grants WHERE approved = 1");
  const [roles] = await c.query(
    "SELECT role, COUNT(*) AS n FROM users GROUP BY role ORDER BY n DESC LIMIT 15"
  );
  const [hoi] = await c.query(
    "SELECT id, username, role, institution_id FROM users WHERE role IN ('HEAD_OF_INSTITUTION','ADMIN','ICT_MANAGER') LIMIT 5"
  );
  console.log(JSON.stringify({ grantsTotal: g.n, grantsApproved: a.n, roles, hoi }, null, 2));
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
