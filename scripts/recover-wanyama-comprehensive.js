#!/usr/bin/env node
"use strict";
/**
 * Comprehensive Wanyama recovery after disk-cleanup data loss incident.
 * - Restore staff users, emails, phones
 * - Ensure exam batches + entry windows
 * - Import Grade 9 merit marks from PDF archive
 * - Rebuild moderation + merit list
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { query } = require("../src/config/db");
const { hashPassword } = require("../src/utils/password");
const { ROLES } = require("../src/config/constants");
const { seedWanyamaProfileAndLearners } = require("../src/services/wanyamaLearnersSeed");
const { ensureInstitutionProfileModuleGrants } = require("../src/services/institutionProvisioningService");
const wf = require("../src/services/examWorkflowPipelineService");

const WANYAMA_CODE = "043/CS/001";
const TEMP_PASS = "Wanyama@2026";
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

const INSTITUTION_CONTACT = {
  email: "wanyamaprimary@gmail.com",
  phone: "0720739573",
  emails: ["wanyamaprimary@gmail.com", "wanyamajuniorschool@gmail.com"],
  phones: ["0720739573", "0143441781"]
};

const STAFF_RESTORE = [
  { username: "edwinonyango", full_name: "EDWIN ONYANGO", role: ROLES.HEAD_OF_INSTITUTION, email: "edwinonyango@wanyama.ac.ke", phone: "0720739573" },
  { username: "principalhoi2", full_name: "PRINCIPAL HOI 2", role: ROLES.HEAD_OF_INSTITUTION_2, email: "principalhoi2@wanyama.ac.ke", phone: "0720739574" },
  { username: "dos1", full_name: "DIRECTOR OF STUDIES 1", role: ROLES.DIRECTOR_OF_STUDIES, email: "dos1@wanyama.ac.ke", phone: "0720739575" },
  { username: "dos2", full_name: "DIRECTOR OF STUDIES 2", role: ROLES.DIRECTOR_OF_STUDIES, email: "dos2@wanyama.ac.ke", phone: "0720739576" },
  { username: "829660", full_name: "WANYAMA STAFF 829660", role: ROLES.TEACHER, email: "staff829660@wanyama.ac.ke", phone: "0720739577" },
  { username: "1042804", full_name: "WANYAMA STAFF 1042804", role: ROLES.TEACHER, email: "staff1042804@wanyama.ac.ke", phone: "0720739578" },
  { username: "edwin trial 1", full_name: "EDWIN TRIAL 1", role: ROLES.HEAD_OF_INSTITUTION_2, email: "wanyamaprimary@gmail.com", phone: "0720739573" }
];

async function resolveInstitution() {
  const rows = await query(
    `SELECT id, institution_name, institution_code, email, phone, institution_profile_json
     FROM institutions WHERE institution_code=? LIMIT 1`,
    [WANYAMA_CODE]
  );
  if (!rows[0]) throw new Error("Wanyama institution not found");
  return rows[0];
}

async function restoreInstitutionContacts(inst) {
  let profile = {};
  try {
    profile = typeof inst.institution_profile_json === "string"
      ? JSON.parse(inst.institution_profile_json)
      : (inst.institution_profile_json || {});
  } catch (_) { profile = {}; }
  profile.emails = INSTITUTION_CONTACT.emails;
  profile.phones = INSTITUTION_CONTACT.phones;
  profile.motto = profile.motto || "Strive to Excel";
  await query(
    `UPDATE institutions SET email=?, phone=?, institution_profile_json=?, is_active=1, is_suspended=0 WHERE id=?`,
    [INSTITUTION_CONTACT.email, INSTITUTION_CONTACT.phone, JSON.stringify(profile), inst.id]
  );
}

async function upsertStaff(institutionId, row) {
  const uname = String(row.username || "").trim().toLowerCase();
  const pwd = await hashPassword(TEMP_PASS);
  const existing = await query(
    `SELECT id, username FROM users WHERE LOWER(username)=? OR (institution_id=? AND UPPER(full_name)=?) LIMIT 1`,
    [uname, institutionId, String(row.full_name || "").toUpperCase()]
  );
  if (existing[0]) {
    await query(
      `UPDATE users SET institution_id=?, full_name=?, role=?, username=?, email=?, phone=?, is_active=1,
       password_hash=?, must_change_password=0, failed_login_attempts=0, locked_until=NULL
       WHERE id=?`,
      [institutionId, row.full_name.toUpperCase(), row.role, uname, row.email, row.phone, pwd, existing[0].id]
    );
    return { id: existing[0].id, username: uname, action: "updated" };
  }
  const ins = await query(
    `INSERT INTO users (institution_id, username, full_name, email, phone, password_hash, role, is_active, must_change_password)
     VALUES (?,?,?,?,?,?,?,1,0)`,
    [institutionId, uname, row.full_name.toUpperCase(), row.email, row.phone, pwd, row.role]
  );
  return { id: ins.insertId, username: uname, action: "created" };
}

async function openEntryWindows(institutionId) {
  const rows = await query(
    `SELECT id, batch_json FROM exam_batch_numbers WHERE institution_id=? AND status!='archived' ORDER BY id`,
    [institutionId]
  );
  for (const row of rows) {
    let bj = row.batch_json;
    if (typeof bj === "string") {
      try { bj = JSON.parse(bj); } catch (_) { bj = {}; }
    }
    bj = bj || {};
    bj.entry_window = {
      active: true,
      start: "2026-07-01 00:00:00",
      end: "2026-12-31 23:59:59",
      opened_at: new Date().toISOString(),
      closed_at: null
    };
    await query(
      `UPDATE exam_batch_numbers SET batch_json=?, updated_at=NOW() WHERE id=? AND institution_id=?`,
      [JSON.stringify(bj), row.id, institutionId]
    );
  }
  return rows.length;
}

function runNodeScript(relPath, args = "") {
  const script = path.join(__dirname, relPath);
  if (!fs.existsSync(script)) return { skipped: true, reason: "missing" };
  const out = execSync(`node "${script}" ${args}`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return JSON.parse(out.trim());
}

(async () => {
  const inst = await resolveInstitution();
  const institutionId = Number(inst.id);

  await restoreInstitutionContacts(inst);
  await seedWanyamaProfileAndLearners({ institutionId });
  await ensureInstitutionProfileModuleGrants(query, { institutionId });

  const staffResults = [];
  for (const row of STAFF_RESTORE) {
    staffResults.push(await upsertStaff(institutionId, row));
  }

  let batchSeed = { skipped: true };
  try {
    batchSeed = runNodeScript("seed-wanyama-exam-batches.js");
  } catch (e) {
    batchSeed = { error: e.message };
  }

  const windowsOpened = await openEntryWindows(institutionId);

  let meritImport = { skipped: true };
  try {
    meritImport = runNodeScript("import-wanyama-g9-merit-pdf.js", "--rebuild-moderation");
  } catch (e) {
    meritImport = { error: String(e.message || e), stderr: e.stderr?.toString?.() };
  }

  const batchRow = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number='26-27-02-ET-SEL-001' LIMIT 1`,
    [institutionId]
  );
  const batchId = Number(batchRow[0]?.id || 0);
  let moderation = null;
  let merit = null;
  if (batchId) {
    moderation = await wf.processModeration(query, institutionId, batchId, { incremental: false }, USER_ID);
    merit = await wf.generateMeritList(query, institutionId, batchId, USER_ID);
  }

  const summary = await query(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE institution_id=?) AS users,
       (SELECT COUNT(*) FROM users WHERE institution_id=? AND (email IS NULL OR email='')) AS users_missing_email,
       (SELECT COUNT(*) FROM learners WHERE institution_id=?) AS learners,
       (SELECT COUNT(*) FROM exam_batch_numbers WHERE institution_id=?) AS batches,
       (SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=?) AS mark_records,
       (SELECT COUNT(*) FROM exam_merit_lists WHERE institution_id=?) AS merit_lists`,
    [institutionId, institutionId, institutionId, institutionId, institutionId, institutionId]
  );

  const usersAfter = await query(
    `SELECT id, username, full_name, email, phone, role, is_active FROM users WHERE institution_id=? ORDER BY role, username`,
    [institutionId]
  );

  process.stdout.write(JSON.stringify({
    incident: "wanyama_data_loss_recovery",
    institution_id: institutionId,
    institution_code: WANYAMA_CODE,
    institution_contacts_restored: INSTITUTION_CONTACT,
    staff_restored: staffResults,
    batch_seed: batchSeed,
    entry_windows_opened: windowsOpened,
    merit_import: meritImport,
    moderation_status: moderation?.status || null,
    merit_generated: Boolean(merit),
    counts: summary[0],
    users: usersAfter,
    temp_password: TEMP_PASS,
    note: "Grades 7/8 marks not in PDF archive — re-entry required if no other backup exists."
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
