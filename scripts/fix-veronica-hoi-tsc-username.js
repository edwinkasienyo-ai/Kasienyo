/**
 * Joel Omino HOI (Veronica A. Otieno) — set login username to TSC number 338696
 * and ensure teacher_profiles.tsc_number matches for dashboard teacher select.
 *
 * Usage: node scripts/fix-veronica-hoi-tsc-username.js
 */
require("dotenv").config();
const { query } = require("../src/config/db");

const INSTITUTION_ID = 3;
const HOI_USER_ID = 6;
const TSC_NUMBER = "338696";
const TEACHER_PROFILE_ID = 1;

async function main() {
  const userBefore = await query(
    "SELECT id, username, full_name, role FROM users WHERE id = ? AND institution_id = ? LIMIT 1",
    [HOI_USER_ID, INSTITUTION_ID]
  );
  console.log("Before user:", userBefore[0] || null);

  await query(
    "UPDATE users SET username = ? WHERE id = ? AND institution_id = ?",
    [TSC_NUMBER, HOI_USER_ID, INSTITUTION_ID]
  );

  await query(
    `UPDATE teacher_profiles SET tsc_number = ?, full_name = COALESCE(NULLIF(TRIM(full_name), ''), 'VERONICA A. OTIENO'),
       user_id = COALESCE(user_id, ?)
     WHERE id = ? AND institution_id = ?`,
    [TSC_NUMBER, HOI_USER_ID, TEACHER_PROFILE_ID, INSTITUTION_ID]
  ).catch(async () => {
    await query(
      `UPDATE teacher_profiles SET tsc_number = ?, full_name = COALESCE(NULLIF(TRIM(full_name), ''), 'VERONICA A. OTIENO'),
         user_id = COALESCE(user_id, ?)
       WHERE id = ? AND institution_id = ?`,
      [TSC_NUMBER, HOI_USER_ID, TEACHER_PROFILE_ID, INSTITUTION_ID]
    );
  });

  const userAfter = await query(
    "SELECT id, username, full_name, role FROM users WHERE id = ? LIMIT 1",
    [HOI_USER_ID]
  );
  const tpAfter = await query(
    "SELECT id, full_name, tsc_number, user_id FROM teacher_profiles WHERE id = ? LIMIT 1",
    [TEACHER_PROFILE_ID]
  );
  console.log("After user:", userAfter[0] || null);
  console.log("After teacher_profile:", tpAfter[0] || null);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
