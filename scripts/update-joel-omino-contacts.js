#!/usr/bin/env node
"use strict";
/**
 * Update Joel Omino institution phone/emails in DB profile.
 * Usage: node scripts/update-joel-omino-contacts.js
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL_CODE = "042/CS/001";
const NEW_PHONE = "0748-747-167";
const NEW_EMAILS = ["joelominojuniorschool@gmail.com", "joelominopri06@yahoo.com"];

function parseJson(v, fb = {}) {
  if (v == null || v === "") return fb;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch (_) { return fb; }
}

async function main() {
  const rows = await query(
    `SELECT id, institution_name, phone, email FROM institutions WHERE institution_code = ? LIMIT 1`,
    [JOEL_CODE]
  );
  if (!rows.length) throw new Error(`Institution not found: ${JOEL_CODE}`);
  const row = rows[0];

  await query(
    `UPDATE institutions SET phone = ?, email = ? WHERE id = ?`,
    [NEW_PHONE, NEW_EMAILS[0], row.id]
  );

  console.log(`[IMIS] Updated ${row.institution_name} contacts:`);
  console.log(`  Phone: ${NEW_PHONE}`);
  console.log(`  Emails: ${NEW_EMAILS.join(" / ")}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Contact update failed:", err.message || err);
  process.exit(1);
});
