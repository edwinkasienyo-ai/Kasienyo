#!/usr/bin/env node
"use strict";
/**
 * Link Wanyama users to the canonical institution (043/CS/001) that holds seeded learners.
 * Fixes dashboard showing 1 learner when 127 exist on a duplicate institution row.
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const { query } = require("../src/config/db");
const { seedWanyamaProfileAndLearners } = require("../src/services/wanyamaLearnersSeed");
const { ensureInstitutionProfileModuleGrants } = require("../src/services/institutionProvisioningService");

(async () => {
  const canonicalRows = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE institution_code = '043/CS/001'
     ORDER BY id ASC LIMIT 1`
  );
  let canonical = canonicalRows[0];
  if (!canonical) {
    const byName = await query(
      `SELECT id, institution_name, institution_code FROM institutions
       WHERE LOWER(institution_name) LIKE '%wanyama%'
       ORDER BY id ASC`
    );
    if (!byName.length) throw new Error("No Wanyama institution found.");
    const counts = await Promise.all(
      byName.map(async (row) => {
        const c = await query(`SELECT COUNT(*) n FROM learners WHERE institution_id = ?`, [row.id]);
        return { ...row, learners: Number(c[0]?.n || 0) };
      })
    );
    counts.sort((a, b) => b.learners - a.learners);
    canonical = counts[0];
  }

  const canonicalId = Number(canonical.id);
  const dupes = await query(
    `SELECT id, institution_name, institution_code FROM institutions
     WHERE (LOWER(institution_name) LIKE '%wanyama%' OR institution_code = '043/CS/001')
       AND id <> ?`,
    [canonicalId]
  );

  const usersBefore = await query(
    `SELECT u.id, u.username, u.full_name, u.institution_id, i.institution_name, i.institution_code
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE LOWER(COALESCE(u.full_name,'')) LIKE '%wanyama%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%wanyama%'
        OR LOWER(COALESCE(u.full_name,'')) LIKE '%edwin%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%edwin%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%trial%'
        OR LOWER(COALESCE(i.institution_name,'')) LIKE '%wanyama%'
        OR i.institution_code = '043/CS/001'`
  );

  let usersRelinked = 0;
  for (const user of usersBefore) {
    if (Number(user.institution_id) === canonicalId) continue;
    await query(`UPDATE users SET institution_id = ? WHERE id = ?`, [canonicalId, user.id]);
    usersRelinked += 1;
  }

  let learnersMoved = 0;
  for (const dupe of dupes) {
    const dupeId = Number(dupe.id);
    const learners = await query(`SELECT * FROM learners WHERE institution_id = ?`, [dupeId]);
    for (const learner of learners) {
      const admission = String(learner.admission_number || "").trim();
      const exists = await query(
        `SELECT id FROM learners WHERE institution_id = ? AND admission_number = ? LIMIT 1`,
        [canonicalId, admission]
      );
      if (exists.length) continue;
      await query(`UPDATE learners SET institution_id = ? WHERE id = ?`, [canonicalId, learner.id]);
      learnersMoved += 1;
    }
  }

  const seedResult = await seedWanyamaProfileAndLearners({ institutionId: canonicalId });
  const grantResult = await ensureInstitutionProfileModuleGrants(query, { institutionId: canonicalId });

  const countRow = await query(
    `SELECT COUNT(*) n FROM learners WHERE institution_id = ?`,
    [canonicalId]
  );

  const usersAfter = await query(
    `SELECT u.id, u.username, u.full_name, u.institution_id, i.institution_name
     FROM users u
     LEFT JOIN institutions i ON i.id = u.institution_id
     WHERE LOWER(COALESCE(u.full_name,'')) LIKE '%wanyama%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%wanyama%'
        OR LOWER(COALESCE(u.full_name,'')) LIKE '%edwin%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%edwin%'
        OR LOWER(COALESCE(u.username,'')) LIKE '%trial%'
        OR LOWER(COALESCE(i.institution_name,'')) LIKE '%wanyama%'
        OR i.institution_code = '043/CS/001'`
  );

  const result = {
    canonical_institution_id: canonicalId,
    canonical_code: canonical.institution_code,
    canonical_name: canonical.institution_name,
    duplicate_institutions: dupes.map((d) => ({ id: d.id, code: d.institution_code, name: d.institution_name })),
    users_relinked: usersRelinked,
    learners_moved: learnersMoved,
    total_learners: Number(countRow[0]?.n || 0),
    seed: seedResult,
    module_grants: grantResult,
    users: usersAfter.map((u) => ({
      id: u.id,
      username: u.username,
      full_name: u.full_name,
      institution_id: u.institution_id,
      institution_name: u.institution_name
    }))
  };
  process.stdout.write(JSON.stringify(result, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
