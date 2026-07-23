"use strict";
const { query } = require("../src/config/db");

(async () => {
  for (const tableName of ["teacher_profiles", "non_teaching_staff_profiles"]) {
    const cols = await query(
      `SELECT COUNT(*) total FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'user_id'`,
      [tableName]
    );
    if (!Number(cols[0]?.total || 0)) {
      await query(`ALTER TABLE ${tableName} ADD COLUMN user_id BIGINT NULL`);
      await query(`ALTER TABLE ${tableName} ADD INDEX idx_${tableName}_user (institution_id, user_id)`);
      console.log(`Added user_id to ${tableName}`);
    } else {
      console.log(`user_id already on ${tableName}`);
    }
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
