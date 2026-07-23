"use strict";

/**
 * Helpers for institution-scoped SQL (JWT-sourced institution_id only).
 */

function institutionIdFromActor(actor, overrideId) {
  const own = Number(actor?.institution_id || 0);
  const requested = Number(overrideId || 0);
  if (requested > 0) return requested;
  return own > 0 ? own : 0;
}

async function assertUserInInstitution(query, userId, institutionId) {
  const uid = Number(userId || 0);
  const iid = Number(institutionId || 0);
  if (!uid || !iid) return { ok: false, status: 400, error: "User and institution scope required." };
  const rows = await query(
    `SELECT id FROM users WHERE id = ? AND institution_id = ? LIMIT 1`,
    [uid, iid]
  );
  if (!rows.length) {
    return { ok: false, status: 404, error: "User not found in your institution scope." };
  }
  return { ok: true };
}

async function assertLearnerInInstitution(query, learnerId, institutionId) {
  const lid = Number(learnerId || 0);
  const iid = Number(institutionId || 0);
  if (!lid || !iid) return { ok: false, status: 400, error: "Learner and institution scope required." };
  const rows = await query(
    `SELECT id FROM learners WHERE id = ? AND institution_id = ? LIMIT 1`,
    [lid, iid]
  );
  if (!rows.length) {
    return { ok: false, status: 404, error: "Learner not found in your institution scope." };
  }
  return { ok: true };
}

module.exports = {
  institutionIdFromActor,
  assertUserInInstitution,
  assertLearnerInInstitution
};
