#!/usr/bin/env node
"use strict";
require("dotenv").config();
const mysql = require("mysql2/promise");
const { hashPassword } = require("../src/utils/password");

const JOEL_CODE = "042/CS/001";
const USERNAME = "John2026";
const DEFAULT_PASSWORD = process.argv.find((a) => a.startsWith("--password="))?.split("=")[1] || "TempPass2026!";
const APPLY = process.argv.includes("--apply");

async function tableExists(conn, name) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1`,
    [name]
  );
  return rows.length > 0;
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });

  const [instRows] = await conn.query(
    `SELECT id, institution_name, institution_code FROM institutions WHERE UPPER(institution_code)=? LIMIT 1`,
    [JOEL_CODE.toUpperCase()]
  );
  if (!instRows.length) {
    console.error("Institution not found:", JOEL_CODE);
    process.exit(1);
  }
  const inst = instRows[0];
  console.log("Institution:", inst.institution_name, inst.id);

  const [users] = await conn.query(
    `SELECT id, username, role, is_active, COALESCE(is_deleted,0) AS is_deleted FROM users
     WHERE institution_id=? AND LOWER(username)=LOWER(?)`,
    [inst.id, USERNAME]
  );

  let recycled = null;
  if (await tableExists(conn, "system_recycle_bin")) {
    const [recycle] = await conn.query(
      `SELECT id, entity_id, archived_payload_json FROM system_recycle_bin
       WHERE institution_id=? AND entity_name='users'
       ORDER BY id DESC LIMIT 200`,
      [inst.id]
    );
    recycled = recycle.find((r) => {
      try {
        const p = typeof r.archived_payload_json === "string" ? JSON.parse(r.archived_payload_json) : r.archived_payload_json;
        return String(p?.username || "").toLowerCase() === USERNAME.toLowerCase();
      } catch (_) {
        return false;
      }
    }) || null;
  } else {
    console.warn("SKIP recycle bin lookup: system_recycle_bin table not present");
  }

  const [hoi2Rows] = await conn.query(
    `SELECT id, username, role, is_active FROM users
     WHERE institution_id=? AND role='HEAD_OF_INSTITUTION_2' ORDER BY id LIMIT 5`,
    [inst.id]
  );
  if (hoi2Rows.length) console.log("Existing HOI2 accounts:", hoi2Rows);

  if (users.length && Number(users[0].is_deleted) === 0 && Number(users[0].is_active) === 1) {
    console.log("OK: User already active:", users[0]);
    await conn.end();
    return;
  }

  if (!APPLY) {
    console.log("DRY RUN — existing:", users);
    console.log("DRY RUN — recycle match:", recycled ? recycled.entity_id : "none");
    console.log("Run with --apply to restore/create", USERNAME);
    await conn.end();
    return;
  }

  const hash = await hashPassword(DEFAULT_PASSWORD);

  if (users.length) {
    await conn.query(
      `UPDATE users SET username=?, role='HEAD_OF_INSTITUTION_2', is_active=1, is_deleted=0, is_suspended=0,
       password_hash=?, must_change_password=1, failed_login_attempts=0, locked_until=NULL, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [USERNAME, hash, users[0].id, inst.id]
    );
    console.log("RESTORED existing user id", users[0].id);
  } else if (recycled) {
    const uid = Number(recycled.entity_id);
    await conn.query(
      `UPDATE users SET username=?, role='HEAD_OF_INSTITUTION_2', is_active=1, is_deleted=0, is_suspended=0,
       password_hash=?, must_change_password=1, failed_login_attempts=0, locked_until=NULL, updated_at=NOW()
       WHERE id=? AND institution_id=?`,
      [USERNAME, hash, uid, inst.id]
    );
    console.log("RESTORED from recycle bin user id", uid);
  } else {
    const [ins] = await conn.query(
      `INSERT INTO users (institution_id, full_name, username, password_hash, role, is_active, must_change_password, email, phone)
       VALUES (?, ?, ?, ?, 'HEAD_OF_INSTITUTION_2', 1, 1, NULL, NULL)`,
      [inst.id, "John — Principal HOI 2", USERNAME, hash]
    );
    console.log("CREATED new user id", ins.insertId);
  }

  const [check] = await conn.query(
    `SELECT id, username, role, is_active FROM users WHERE institution_id=? AND LOWER(username)=LOWER(?) LIMIT 1`,
    [inst.id, USERNAME]
  );
  console.log("VERIFY:", check[0] || "MISSING");
  console.log("Temporary password:", DEFAULT_PASSWORD, "(must change on first login)");
  await conn.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
