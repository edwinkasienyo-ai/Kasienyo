#!/usr/bin/env node
"use strict";
/**
 * Restore Wanyama users (829660, 1042804, EDWIN TRIAL 1) + relink all Wanyama staff to canonical inst.
 * Ensures End Term batch exists and entry window open. Does NOT touch Joel Omino data.
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");
const { ROLES } = require("../src/config/constants");
const { hashPassword } = require("../src/utils/password");
const { seedWanyamaProfileAndLearners } = require("../src/services/wanyamaLearnersSeed");
const { ensureInstitutionProfileModuleGrants } = require("../src/services/institutionProvisioningService");

const WANYAMA_CODE = "043/CS/001";
const TEMP_PASS = "Wanyama@2026";
const TARGET_USERNAMES = ["829660", "1042804", "edwin trial 1", "edwin trial1", "edwin trial"];

async function resolveCanonical() {
  const rows = await query(
    `SELECT id, institution_name, institution_code FROM institutions WHERE institution_code=? ORDER BY id LIMIT 1`,
    [WANYAMA_CODE]
  );
  if (rows[0]) return rows[0];
  const byName = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE LOWER(institution_name) LIKE '%wanyama%' ORDER BY id`
  );
  const counts = await Promise.all(
    byName.map(async (r) => {
      const c = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id=?`, [r.id]);
      return { ...r, learners: Number(c[0]?.n || 0) };
    })
  );
  counts.sort((a, b) => b.learners - a.learners);
  return counts[0];
}

async function findUserByUsernameFragment(fragment) {
  const f = String(fragment).trim().toLowerCase();
  const rows = await query(
    `SELECT id, username, full_name, institution_id, is_active, role FROM users
     WHERE LOWER(username)=? OR LOWER(username) LIKE ? OR LOWER(full_name) LIKE ?
     ORDER BY id`,
    [f, `%${f}%`, `%${f}%`]
  );
  return rows;
}

async function ensureUserLinked(instId, { username, fullName, role }) {
  const uname = String(username).trim().toLowerCase();
  let rows = await query(`SELECT id, username, institution_id, is_active FROM users WHERE LOWER(username)=? LIMIT 1`, [uname]);
  if (!rows[0]) {
    rows = await query(
      `SELECT id, username, institution_id, is_active FROM users
       WHERE LOWER(full_name)=? OR LOWER(username) LIKE ? LIMIT 1`,
      [String(fullName).toUpperCase(), `%${uname}%`]
    );
  }
  if (rows[0]) {
    await query(`UPDATE users SET institution_id=?, is_active=1, role=COALESCE(NULLIF(role,''),?) WHERE id=?`, [
      instId,
      role,
      rows[0].id
    ]);
    return { id: rows[0].id, username: rows[0].username, action: "linked" };
  }
  const hash = await hashPassword(TEMP_PASS);
  const res = await query(
    `INSERT INTO users (username, password_hash, full_name, role, institution_id, is_active)
     VALUES (?,?,?,?,?,1)`,
    [uname, hash, String(fullName).toUpperCase(), role, instId]
  );
  return { id: res.insertId, username: uname, action: "created", temp_password: TEMP_PASS };
}

async function ensureEndTermBatch(instId) {
  const existing = await query(
    `SELECT id, batch_number, status FROM exam_batch_numbers
     WHERE institution_id=? AND (batch_number LIKE '%ET%' OR term LIKE '%2%' OR LOWER(term) LIKE '%end%')
     ORDER BY id DESC LIMIT 5`,
    [instId]
  );
  if (existing[0]) {
    await query(
      `UPDATE exam_batch_numbers SET status='active', entry_window_open=1 WHERE id=?`,
      [existing[0].id]
    );
    return existing[0];
  }
  const batchNumber = `${WANYAMA_CODE}/26-27-02-ET-001`;
  const res = await query(
    `INSERT INTO exam_batch_numbers
     (institution_id, batch_number, grade, term, academic_year, status, entry_window_open, created_by)
     VALUES (?,?,?,?,?,'active',1,1)`,
    [instId, batchNumber, "Grade 9", "Term 2", "2026"]
  );
  return { id: res.insertId, batch_number: batchNumber, status: "active", created: true };
}

(async () => {
  const canonical = await resolveCanonical();
  if (!canonical) throw new Error("Wanyama institution not found");
  const instId = Number(canonical.id);

  const dupes = await query(
    `SELECT id FROM institutions WHERE (LOWER(institution_name) LIKE '%wanyama%' OR institution_code=?)
     AND id<>?`,
    [WANYAMA_CODE, instId]
  );
  for (const d of dupes) {
    await query(`UPDATE users SET institution_id=? WHERE institution_id=?`, [instId, d.id]);
    await query(`UPDATE learners SET institution_id=? WHERE institution_id=?`, [instId, d.id]);
  }

  const wanyamaUsers = await query(
    `SELECT u.id, u.username, u.full_name, u.institution_id, u.is_active, u.role
     FROM users u
     LEFT JOIN institutions i ON i.id=u.institution_id
     WHERE LOWER(COALESCE(i.institution_name,'')) LIKE '%wanyama%'
        OR i.institution_code=?
        OR LOWER(u.username) LIKE '%wanyama%'
        OR LOWER(u.full_name) LIKE '%wanyama%'
        OR LOWER(u.username) LIKE '%trial%'
        OR u.username IN ('829660','1042804')
        OR LOWER(u.full_name) LIKE '%edwin%'`,
    [WANYAMA_CODE]
  );
  let relinked = 0;
  for (const u of wanyamaUsers) {
    if (Number(u.institution_id) !== instId || !u.is_active) {
      await query(`UPDATE users SET institution_id=?, is_active=1 WHERE id=?`, [instId, u.id]);
      relinked++;
    }
  }

  const restored = {};
  for (const un of ["829660", "1042804"]) {
    const found = await findUserByUsernameFragment(un);
    if (found[0]) {
      await query(`UPDATE users SET institution_id=?, is_active=1 WHERE id=?`, [instId, found[0].id]);
      restored[un] = { id: found[0].id, username: found[0].username, full_name: found[0].full_name, action: "found_linked" };
    } else {
      restored[un] = await ensureUserLinked(instId, {
        username: un,
        fullName: `WANYAMA STAFF ${un}`,
        role: ROLES.TEACHER
      });
    }
  }

  const trialFound = await findUserByUsernameFragment("edwin trial");
  if (trialFound[0]) {
    await query(`UPDATE users SET institution_id=?, is_active=1 WHERE id=?`, [instId, trialFound[0].id]);
    restored.edwin_trial = { id: trialFound[0].id, username: trialFound[0].username, action: "found_linked" };
  } else {
    restored.edwin_trial = await ensureUserLinked(instId, {
      username: "edwin trial 1",
      fullName: "EDWIN TRIAL 1",
      role: ROLES.TEACHER
    });
  }

  await ensureUserLinked(instId, { username: "principalhoi", fullName: "PRINCIPAL HOI WANYAMA", role: ROLES.HEAD_OF_INSTITUTION });
  await ensureUserLinked(instId, { username: "dos1", fullName: "DIRECTOR OF STUDIES 1", role: ROLES.DIRECTOR_OF_STUDIES });

  const batch = await ensureEndTermBatch(instId);
  const markCount = await query(
    `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [instId, batch.id]
  );
  const learnerCount = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id=?`, [instId]);

  await seedWanyamaProfileAndLearners({ institutionId: instId });
  await ensureInstitutionProfileModuleGrants(query, { institutionId: instId });

  const usersAfter = await query(
    `SELECT id, username, full_name, role, is_active FROM users WHERE institution_id=? ORDER BY id`,
    [instId]
  );

  const result = {
    institution_id: instId,
    institution_code: canonical.institution_code,
    users_relinked: relinked,
    restored_users: restored,
    batch: { id: batch.id, batch_number: batch.batch_number },
    marks_in_batch: Number(markCount[0]?.n || 0),
    total_learners: Number(learnerCount[0]?.n || 0),
    staff_count: usersAfter.length,
    users: usersAfter.map((u) => ({ id: u.id, username: u.username, full_name: u.full_name, role: u.role, active: u.is_active }))
  };
  process.stdout.write(JSON.stringify(result, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
