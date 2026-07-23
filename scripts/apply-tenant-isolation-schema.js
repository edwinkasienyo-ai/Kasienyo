#!/usr/bin/env node
"use strict";
/**
 * Phase 1 — Add institution_id / provisioned_institution_id to tenant-gap tables.
 * Run on VPS: cd /var/www/imis && node scripts/apply-tenant-isolation-schema.js
 */
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const { query } = require("../src/config/db");

async function trySql(q, sql, label) {
  try {
    await q(sql);
    console.log(`[OK] ${label}`);
    return true;
  } catch (err) {
    const msg = String(err?.message || err);
    if (/Duplicate column|already exists|ER_DUP_FIELDNAME/i.test(msg)) {
      console.log(`[SKIP] ${label} — already exists`);
      return false;
    }
    if (/Duplicate key name|ER_DUP_KEYNAME/i.test(msg)) {
      console.log(`[SKIP] ${label} — index exists`);
      return false;
    }
    if (/Can't DROP|check that column|needed in a foreign key/i.test(msg)) {
      console.log(`[SKIP] ${label} — ${msg.slice(0, 100)}`);
      return false;
    }
    console.error(`[FAIL] ${label}: ${msg}`);
    return false;
  }
}

async function columnExists(q, table, column) {
  const rows = await q(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column]
  );
  return rows.length > 0;
}

async function applyTenantIsolationSchema(q = query) {
  if (!(await columnExists(q, "admission_applicants", "institution_id"))) {
    await trySql(q, "ALTER TABLE admission_applicants ADD COLUMN institution_id BIGINT NULL AFTER id", "admission_applicants.institution_id");
    await trySql(q, "ALTER TABLE admission_applicants ADD INDEX idx_admission_applicants_inst (institution_id)", "admission_applicants index");
    await trySql(q, "ALTER TABLE admission_applicants ADD UNIQUE KEY uq_admission_applicant_inst_email (institution_id, email)", "admission_applicants unique");
  }

  if (!(await columnExists(q, "template_audit_log", "institution_id"))) {
    await trySql(q, "ALTER TABLE template_audit_log ADD COLUMN institution_id BIGINT NULL AFTER template_id", "template_audit_log.institution_id");
    await trySql(q, "ALTER TABLE template_audit_log ADD INDEX idx_template_audit_inst (institution_id, created_at)", "template_audit_log index");
    await trySql(
      q,
      `UPDATE template_audit_log tal
       INNER JOIN users u ON u.id = tal.actor_user_id
       SET tal.institution_id = u.institution_id
       WHERE tal.institution_id IS NULL AND u.institution_id IS NOT NULL`,
      "template_audit_log backfill"
    );
  }

  if (!(await columnExists(q, "institution_applicants", "provisioned_institution_id"))) {
    await trySql(q, "ALTER TABLE institution_applicants ADD COLUMN provisioned_institution_id BIGINT NULL AFTER id", "institution_applicants.provisioned_institution_id");
    await trySql(q, "ALTER TABLE institution_applicants ADD INDEX idx_inst_applicants_prov (provisioned_institution_id)", "institution_applicants index");
  }

  if (!(await columnExists(q, "institution_applications", "provisioned_institution_id"))) {
    await trySql(q, "ALTER TABLE institution_applications ADD COLUMN provisioned_institution_id BIGINT NULL AFTER applicant_id", "institution_applications.provisioned_institution_id");
    await trySql(q, "ALTER TABLE institution_applications ADD INDEX idx_inst_apps_prov (provisioned_institution_id)", "institution_applications index");
  }
}

async function main() {
  console.log("=== Phase 1 tenant isolation schema ===");
  await applyTenantIsolationSchema(query);
  console.log("=== Schema migration complete ===");
  process.exit(0);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { applyTenantIsolationSchema };
