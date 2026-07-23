"use strict";

function cleanValue(v) {
  return v == null ? "" : String(v).trim();
}

/**
 * Resolve teacher_profiles row for a logged-in user (user_id, email, then full name).
 */
async function lookupTeacherProfile(query, { institutionId, userId, fullName, email, username } = {}) {
  const instId = Number(institutionId || 0);
  if (!instId || !query) return null;

  const uid = Number(userId || 0);
  const name = cleanValue(fullName);
  const mail = cleanValue(email).toLowerCase();
  const userMail = cleanValue(username).toLowerCase();

  const selectCols = "id, tsc_number, full_name, user_id, email_address";

  if (uid > 0) {
    const byUser = await query(
      `SELECT ${selectCols} FROM teacher_profiles
       WHERE institution_id = ? AND user_id = ?
       ORDER BY id DESC LIMIT 1`,
      [instId, uid]
    ).catch(() => []);
    if (byUser[0]) return byUser[0];
  }

  for (const candidate of [mail, userMail].filter(Boolean)) {
    const byEmail = await query(
      `SELECT ${selectCols} FROM teacher_profiles
       WHERE institution_id = ? AND LOWER(TRIM(COALESCE(email_address, ''))) = ?
       ORDER BY id DESC LIMIT 1`,
      [instId, candidate]
    ).catch(() => []);
    if (byEmail[0]) return byEmail[0];
  }

  if (name) {
    const byName = await query(
      `SELECT ${selectCols} FROM teacher_profiles
       WHERE institution_id = ? AND LOWER(TRIM(full_name)) = LOWER(TRIM(?))
       ORDER BY id DESC LIMIT 1`,
      [instId, name]
    ).catch(() => []);
    if (byName[0]) return byName[0];
  }

  return null;
}

module.exports = { lookupTeacherProfile, cleanValue };
