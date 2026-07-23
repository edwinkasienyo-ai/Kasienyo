"use strict";

/**
 * Deactivate all Super System Developer accounts except username 952252.
 * Safe: sets is_active=0 — does not delete rows or touch user id 952252.
 */
const { query, pool } = require("../src/config/db");

const KEEP_USERNAME = "952252";

async function shutdown() {
  try {
    if (pool && typeof pool.end === "function") await pool.end();
  } catch (_) { /* optional */ }
}

(async () => {
  const keepRows = await query(
    `SELECT id, username, full_name, role, is_active
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [KEEP_USERNAME]
  );
  if (!keepRows.length) {
    console.error(`ABORT: username ${KEEP_USERNAME} not found — no changes made.`);
    process.exit(1);
  }
  const keep = keepRows[0];
  console.log("Keeping:", keep);

  const targets = await query(
    `SELECT id, username, full_name, role, is_active
     FROM users
     WHERE role IN ('SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER')
       AND username <> ?
     ORDER BY id`,
    [KEEP_USERNAME]
  );

  if (!targets.length) {
    console.log("No duplicate SSD accounts to deactivate.");
    await shutdown();
    return;
  }

  console.log(`Deactivating ${targets.length} SSD account(s):`);
  for (const row of targets) {
    if (String(row.username) === KEEP_USERNAME || Number(row.id) === Number(keep.id)) {
      console.log(`  SKIP protected account id=${row.id} username=${row.username}`);
      continue;
    }
    await query(
      `UPDATE users
       SET is_active = 0,
           status_reason = ?,
           updated_at = NOW()
       WHERE id = ? AND username <> ?`,
      [`Deactivated — only ${KEEP_USERNAME} retains Super System Developer access`, row.id, KEEP_USERNAME]
    );
    console.log(`  deactivated id=${row.id} username=${row.username} (${row.full_name})`);
  }

  const verify = await query(
    `SELECT id, username, full_name, role, is_active
     FROM users
     WHERE role IN ('SUPER_SYSTEM_DEVELOPER', 'SYSTEM_DEVELOPER')
     ORDER BY id`
  );
  console.log("\nRemaining SSD-role accounts:");
  console.log(JSON.stringify(verify, null, 2));

  await shutdown();
})().catch(async (err) => {
  console.error(err);
  await shutdown();
  process.exit(1);
});
