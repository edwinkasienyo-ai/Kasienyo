#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { issueToken } = require("../src/bootstrap/shared");

(async () => {
  const u = await query(
    `SELECT id, username, role, institution_id, full_name FROM users
     WHERE role = 'DEPUTY_HEAD_OF_INSTITUTION' AND is_active = 1 LIMIT 1`
  );
  console.log("user", u[0]);
  const token = issueToken({
    id: u[0].id,
    role: u[0].role,
    institution_id: u[0].institution_id,
    username: u[0].username,
    login_session_started_at: "2026-08-12 12:00:00"
  });
  const base = "http://127.0.0.1:5080";
  for (const p of ["/api/portal/current", "/api/portal-access/grantable-modules"]) {
    const r = await fetch(base + p, { headers: { Authorization: "Bearer " + token } });
    console.log(p, r.status, (await r.text()).slice(0, 300));
  }
  process.exit(0);
})();
