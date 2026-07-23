"use strict";

/**
 * One-time / maintenance: link users ↔ bio profiles and align names across the system.
 * Usage: node scripts/backfill-staff-identity-sync.js [--institution=3] [--dry-run]
 */

const { query, pool } = require("../src/config/db");
const {
  syncFromUserRegistry,
  findUserForProfile,
  findProfileForUser,
  linkProfileToUser,
  propagateDenormalizedStaffName
} = require("../src/services/institutionStaffIdentitySyncService");

function parseArgs() {
  const args = process.argv.slice(2);
  let institutionId = 0;
  let dryRun = false;
  for (const arg of args) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg.startsWith("--institution=")) institutionId = Number(arg.split("=")[1] || 0);
  }
  return { institutionId, dryRun };
}

async function backfillInstitution(institutionId, dryRun) {
  const users = await query(
    `SELECT id, full_name, email, phone, role
     FROM users
     WHERE institution_id = ? AND is_active = 1
     ORDER BY id ASC`,
    [institutionId]
  );
  let linked = 0;
  let synced = 0;

  for (const user of users) {
    const teacherProfile = await findProfileForUser(query, institutionId, user, "teacher_profiles");
    const supportProfile = await findProfileForUser(query, institutionId, user, "non_teaching_staff_profiles");
    if (teacherProfile?.id) {
      if (!dryRun) {
        await linkProfileToUser(query, institutionId, "teacher_profiles", teacherProfile.id, user.id);
      }
      linked += 1;
    }
    if (supportProfile?.id) {
      if (!dryRun) {
        await linkProfileToUser(query, institutionId, "non_teaching_staff_profiles", supportProfile.id, user.id);
      }
      linked += 1;
    }
    if (!dryRun) {
      const result = await syncFromUserRegistry(query, institutionId, {
        userId: user.id,
        previous: { full_name: user.full_name, email: user.email, phone: user.phone },
        updates: { full_name: user.full_name, email: user.email, phone: user.phone }
      });
      if (result?.synced) synced += 1;
    }
  }

  const teacherProfiles = await query(
    `SELECT * FROM teacher_profiles WHERE institution_id = ? ORDER BY id ASC`,
    [institutionId]
  );
  for (const profile of teacherProfiles) {
    const user = await findUserForProfile(query, institutionId, profile, "teacher_profiles");
    if (!user?.id) continue;
    if (!dryRun) {
      await linkProfileToUser(query, institutionId, "teacher_profiles", profile.id, user.id);
      if (profile.full_name && user.full_name && profile.full_name !== user.full_name) {
        await propagateDenormalizedStaffName(query, institutionId, {
          userId: user.id,
          profileId: profile.id,
          oldName: profile.full_name,
          newName: user.full_name
        });
      }
    }
    linked += 1;
  }

  return { users: users.length, linked, synced };
}

async function main() {
  const { institutionId, dryRun } = parseArgs();
  const institutions = institutionId
    ? [{ id: institutionId }]
    : await query(`SELECT id FROM institutions ORDER BY id ASC`);

  console.log(`Staff identity backfill — ${institutions.length} institution(s)${dryRun ? " [DRY RUN]" : ""}`);

  for (const inst of institutions) {
    const id = Number(inst.id || 0);
    if (!id) continue;
    const summary = await backfillInstitution(id, dryRun);
    console.log(`Institution ${id}: users=${summary.users}, links=${summary.linked}, synced=${summary.synced}`);
  }

  try {
    const activePool = pool;
    if (activePool && typeof activePool.end === "function") await activePool.end();
  } catch (_) { /* optional */ }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
