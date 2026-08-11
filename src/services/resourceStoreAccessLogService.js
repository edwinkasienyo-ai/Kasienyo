"use strict";

const { query } = require("../config/db");

async function ensureAccessLogTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS resource_library_access_log (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_full_name VARCHAR(255),
      email VARCHAR(255),
      mobile_number VARCHAR(30),
      registered_at TIMESTAMP NULL,
      login_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      document_requested VARCHAR(255),
      resource_id INT NULL,
      KEY idx_rlal_email (email),
      KEY idx_rlal_login (login_at),
      KEY idx_rlal_resource (resource_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

function clean(v) {
  return String(v ?? "").trim();
}

async function logResourceLibraryAccess({ customerRow, customerPayload, documentTitle, resourceId }) {
  await ensureAccessLogTable();
  const cid = Number(customerRow?.id || customerPayload?.id || 0);
  if (!cid) return;
  let profile = customerRow;
  if (!profile?.email) {
    const rows = await query(
      `SELECT id, email, full_name, mobile_number, created_at FROM public_resource_customers WHERE id = ? LIMIT 1`,
      [cid]
    );
    profile = rows[0] || {};
  }
  await query(
    `INSERT INTO resource_library_access_log
      (user_full_name, email, mobile_number, registered_at, document_requested, resource_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      clean(profile.full_name) || null,
      clean(profile.email) || clean(customerPayload?.email) || null,
      clean(profile.mobile_number) || null,
      profile.created_at || null,
      documentTitle != null ? clean(documentTitle) : "(login)",
      resourceId ? Number(resourceId) : null
    ]
  );
}

module.exports = { ensureAccessLogTable, logResourceLibraryAccess };
