#!/usr/bin/env node
"use strict";
/** Mint a dashboard JWT for local Phase 1 browser verification (dev only). */
require("dotenv").config();
const jwt = require("jsonwebtoken");
const { query } = require("../src/config/db");

function resolveJwtSecret() {
  const explicit = String(process.env.JWT_SECRET || "").trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV !== "production") return "iims-dev-insecure-secret-change-in-production";
  return "";
}

async function main() {
  const institutionId = Number(process.argv[2] || process.env.JOEL_OMINO_INSTITUTION_ID || 3);
  const rows = await query(
    `SELECT id, username, role, institution_id, full_name
     FROM users
     WHERE institution_id = ? AND is_active = 1 AND is_suspended = 0 AND must_change_password = 0
     ORDER BY CASE WHEN role IN ('HEAD_OF_INSTITUTION','SUPER_SYSTEM_DEVELOPER','ADMIN') THEN 0 ELSE 1 END, id ASC
     LIMIT 1`,
    [institutionId]
  );
  if (!rows.length) {
    console.error(`No active user for institution ${institutionId}`);
    process.exit(1);
  }
  const user = rows[0];
  const token = jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
      institution_id: user.institution_id,
      full_name: user.full_name || user.username,
      login_session_started_at: new Date().toISOString().slice(0, 19).replace("T", " ")
    },
    resolveJwtSecret(),
    { expiresIn: "4h" }
  );
  console.log(JSON.stringify({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      institution_id: user.institution_id
    }
  }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
