#!/usr/bin/env node
"use strict";
/**
 * Fix Wanyama leadership login + staff visibility on institution dashboard.
 * Links users to canonical institution, ensures DOS/Principal/HOI2 accounts exist and are active.
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { ROLES } = require("../src/config/constants");
const { hashPassword } = require("../src/utils/password");
const { seedWanyamaProfileAndLearners } = require("../src/services/wanyamaLearnersSeed");
const { ensureInstitutionProfileModuleGrants } = require("../src/services/institutionProvisioningService");

const DATA_PATH = path.join(__dirname, "data", "wanyama-staff.json");
const WANYAMA_CODE = "043/CS/001";

function normalizePortalRole(raw = "") {
  const token = String(raw || "").trim().toUpperCase().replace(/\s+/g, " ");
  const map = {
    "PRINCIPAL/HOI": ROLES.HEAD_OF_INSTITUTION,
    "PRINCIPAL / HOI": ROLES.HEAD_OF_INSTITUTION,
    HOI: ROLES.HEAD_OF_INSTITUTION,
    PRINCIPAL: ROLES.HEAD_OF_INSTITUTION,
    "PRINCIPAL/HOI2": ROLES.HEAD_OF_INSTITUTION_2,
    "PRINCIPAL / HOI 2": ROLES.HEAD_OF_INSTITUTION_2,
    "PRINCIPAL/HOI 2": ROLES.HEAD_OF_INSTITUTION_2,
    HOI2: ROLES.HEAD_OF_INSTITUTION_2,
    "D/PRINCIPAL/HOI": ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    "DEPUTY PRINCIPAL": ROLES.DEPUTY_HEAD_OF_INSTITUTION,
    "DIRECTOR OF STUDIES": ROLES.DIRECTOR_OF_STUDIES,
    DOS: ROLES.DIRECTOR_OF_STUDIES,
    TEACHER: ROLES.TEACHER
  };
  return map[token] || ROLES.TEACHER;
}

async function resolveCanonicalInstitution() {
  const rows = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE institution_code = ? ORDER BY id ASC LIMIT 1`,
    [WANYAMA_CODE]
  );
  if (rows[0]) return rows[0];
  const byName = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE LOWER(institution_name) LIKE '%wanyama%' ORDER BY id ASC`
  );
  if (!byName.length) throw new Error("Wanyama institution not found");
  const counts = await Promise.all(
    byName.map(async (row) => {
      const c = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id = ?`, [row.id]);
      return { ...row, learners: Number(c[0]?.n || 0) };
    })
  );
  counts.sort((a, b) => b.learners - a.learners);
  return counts[0];
}

async function upsertTeacherProfile(institutionId, fullName) {
  const existing = await query(
    `SELECT id FROM teacher_profiles WHERE institution_id = ? AND UPPER(full_name) = ? LIMIT 1`,
    [institutionId, fullName.toUpperCase()]
  );
  if (existing.length) return { id: existing[0].id, created: false };
  const res = await query(
    `INSERT INTO teacher_profiles (institution_id, full_name, tsc_number, id_number, employment_status)
     VALUES (?, ?, '', '', 'Active')`,
    [institutionId, fullName.toUpperCase()]
  );
  return { id: res.insertId, created: true };
}

async function upsertUser(institutionId, fullName, role, username, contact = {}) {
  const uname = String(username || "").trim().toLowerCase();
  const email = String(contact.email || "").trim().toLowerCase() || null;
  const phone = String(contact.phone || "").trim() || null;
  const existing = await query(
    `SELECT id, username, institution_id, is_active, role FROM users
     WHERE LOWER(username) = ? OR (institution_id = ? AND UPPER(full_name) = ?)
     LIMIT 1`,
    [uname, institutionId, fullName.toUpperCase()]
  );
  if (existing.length) {
    const u = existing[0];
    const passwordHash = await hashPassword("Wanyama@2026");
    const nextUsername = uname || String(u.username || "").trim().toLowerCase();
    await query(
      `UPDATE users SET institution_id=?, full_name=?, role=?, username=?, is_active=1,
       email=COALESCE(?, email), phone=COALESCE(?, phone),
       password_hash=?, password_last_changed_at=NOW(), must_change_password=0,
       failed_login_attempts=0, locked_until=NULL, last_failed_login_at=NULL
       WHERE id=?`,
      [institutionId, fullName.toUpperCase(), role, nextUsername, email, phone, passwordHash, u.id]
    );
    return { id: u.id, username: nextUsername, created: false, updated: true, password: "Wanyama@2026" };
  }
  const password = "Wanyama@2026";
  const passwordHash = await hashPassword(password);
  const ins = await query(
    `INSERT INTO users (institution_id, full_name, username, email, phone, password_hash, password_last_changed_at, must_change_password, role, is_active)
     VALUES (?, ?, ?, ?, ?, ?, NOW(), 0, ?, 1)`,
    [institutionId, fullName.toUpperCase(), uname, email, phone, passwordHash, role]
  );
  return { id: ins.insertId, username: uname, created: true, password };
}

(async () => {
  const canonical = await resolveCanonicalInstitution();
  const institutionId = Number(canonical.id);

  const relinked = await query(
    `UPDATE users u
     JOIN institutions i ON i.id = u.institution_id
     SET u.institution_id = ?
     WHERE (LOWER(COALESCE(u.full_name,'')) LIKE '%wanyama%'
         OR LOWER(COALESCE(u.username,'')) LIKE '%wanyama%'
         OR LOWER(COALESCE(u.full_name,'')) LIKE '%edwin%'
         OR LOWER(COALESCE(i.institution_name,'')) LIKE '%wanyama%'
         OR i.institution_code = ?)
       AND u.institution_id <> ?`,
    [institutionId, WANYAMA_CODE, institutionId]
  );

  const spec = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const staffResults = [];
  for (const row of spec.staff || []) {
    const fullName = String(row.full_name || "").trim().toUpperCase();
    const role = normalizePortalRole(row.portal_role || row.role);
    const username = String(row.username || "").trim().toLowerCase();
    if (!fullName || !username) continue;
    const teacher = await upsertTeacherProfile(institutionId, fullName);
    const user = await upsertUser(institutionId, fullName, role, username, {
      email: row.email,
      phone: row.phone
    });
    staffResults.push({ full_name: fullName, role, username: user.username, teacher, user });
  }

  const leadershipPatterns = ["%dos%", "%principal%", "%hoi%", "%edwin%"];
  for (const pat of leadershipPatterns) {
    await query(
      `UPDATE users SET institution_id=?, is_active=1
       WHERE (LOWER(username) LIKE ? OR LOWER(full_name) LIKE ?)
         AND institution_id <> ?`,
      [institutionId, pat, pat, institutionId]
    );
  }

  await query(`UPDATE users SET is_active=1 WHERE institution_id=? AND is_active=0`, [institutionId]);

  await seedWanyamaProfileAndLearners({ institutionId });
  await ensureInstitutionProfileModuleGrants(query, { institutionId });

  const usersAfter = await query(
    `SELECT u.id, u.username, u.full_name, u.role, u.is_active,
            (SELECT COUNT(*) FROM teacher_profiles t WHERE t.institution_id=u.institution_id AND UPPER(t.full_name)=UPPER(u.full_name)) AS has_teacher_profile
     FROM users u
     WHERE u.institution_id = ?
       AND (u.role IN ('HEAD_OF_INSTITUTION','HEAD_OF_INSTITUTION_2','DEPUTY_HEAD_OF_INSTITUTION','DIRECTOR_OF_STUDIES')
            OR LOWER(u.username) LIKE '%dos%'
            OR LOWER(u.username) LIKE '%hoi%'
            OR LOWER(u.username) LIKE '%principal%'
            OR LOWER(u.full_name) LIKE '%edwin%')
     ORDER BY u.role, u.username`,
    [institutionId]
  );

  const learnerCount = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id=?`, [institutionId]);

  process.stdout.write(JSON.stringify({
    canonical_institution_id: institutionId,
    canonical_name: canonical.institution_name,
    users_relinked: relinked.affectedRows || 0,
    staff_provisioned: staffResults,
    leadership_users: usersAfter,
    total_learners: Number(learnerCount[0]?.n || 0)
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
