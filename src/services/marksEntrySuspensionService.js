"use strict";

const MARKS_ENTRY_AUTO_SAVED_MESSAGE =
  "The marks you entered have been automatically saved for you by the system.";

const MARKS_ENTRY_SUSPENSION_USER_MESSAGE =
  "Your account has been automatically flagged by the system for using an unstable network, "
  + "which caused marks entry to fail and made the system temporarily unresponsive. "
  + "Please check your network or Wi‑Fi connection and try again after 30 minutes. "
  + "All marks you had already saved have been captured.";

async function userMarksEntrySuspensionColumns(query) {
  const rows = await query("SHOW COLUMNS FROM users LIKE 'marks_entry_suspended'").catch(() => []);
  return rows.length > 0;
}

async function isMarksEntrySuspended(query, userId, institutionId) {
  if (!userId || !institutionId) return false;
  const hasCol = await userMarksEntrySuspensionColumns(query);
  if (!hasCol) return false;
  const rows = await query(
    `SELECT marks_entry_suspended, role
     FROM users
     WHERE id = ? AND institution_id = ? AND is_active = 1
     LIMIT 1`,
    [userId, institutionId]
  ).catch(() => []);
  const row = rows[0];
  if (!row) return false;
  const role = String(row.role || "").toUpperCase();
  if (MARKS_ENTRY_PROTECTED_ROLES.has(role)) return false;
  return Number(row.marks_entry_suspended || 0) === 1;
}

const MARKS_ENTRY_PROTECTED_ROLES = new Set([
  "SUPER_SYSTEM_DEVELOPER",
  "SYSTEM_DEVELOPER",
  "SYSTEM_ADMINISTRATOR",
  "ADMIN",
  "HEAD_OF_INSTITUTION",
  "HEAD_OF_INSTITUTION_2",
  "DEPUTY_HEAD_OF_INSTITUTION",
  "ICT_MANAGER",
  "DIRECTOR_OF_STUDIES"
]);

async function setMarksEntrySuspended(query, userId, institutionId, suspended, actorUserId) {
  const hasCol = await userMarksEntrySuspensionColumns(query);
  if (!hasCol) {
    return { error: "Marks entry suspension is not available on this server yet. Run migration 030.", status: 503 };
  }
  if (Number(Boolean(suspended)) === 1) {
    const targetRows = await query(
      `SELECT id, role FROM users WHERE id = ? AND institution_id = ? LIMIT 1`,
      [userId, institutionId]
    ).catch(() => []);
    const targetRole = String(targetRows[0]?.role || "").toUpperCase();
    if (MARKS_ENTRY_PROTECTED_ROLES.has(targetRole)) {
      return { error: "Administrators and institution leaders cannot be suspended from marks entry.", status: 403 };
    }
  }
  const next = Number(Boolean(suspended)) === 1 ? 1 : 0;
  await query(
    `UPDATE users
     SET marks_entry_suspended = ?,
         marks_entry_suspended_at = ${next ? "NOW()" : "NULL"},
         marks_entry_suspended_by_user_id = ${next ? "?" : "NULL"}
     WHERE id = ? AND institution_id = ?`,
    next ? [next, actorUserId, userId, institutionId] : [next, userId, institutionId]
  );
  return {
    marks_entry_suspended: next,
    message: next
      ? "Marks entry access has been suspended for this user."
      : "Marks entry access has been restored for this user."
  };
}

function buildMarksEntrySuspensionPayload({ savedCount = 0 } = {}) {
  const payload = {
    marks_entry_suspended: true,
    marks_entry_suspension_message: MARKS_ENTRY_SUSPENSION_USER_MESSAGE
  };
  if (savedCount > 0) {
    payload.marks_entry_auto_saved = true;
    payload.marks_entry_auto_saved_message = MARKS_ENTRY_AUTO_SAVED_MESSAGE;
  }
  return payload;
}

module.exports = {
  MARKS_ENTRY_AUTO_SAVED_MESSAGE,
  MARKS_ENTRY_SUSPENSION_USER_MESSAGE,
  userMarksEntrySuspensionColumns,
  isMarksEntrySuspended,
  setMarksEntrySuspended,
  buildMarksEntrySuspensionPayload
};
