/**
 * Fix Wanyama Comprehensive School metadata (level was showing as MB from code segment).
 * Usage: node scripts/fix-wanyama-institution-level.js
 */
require("dotenv").config();
const { query } = require("../src/config/db");

async function main() {
  const before = await query(
    `SELECT id, institution_name, category, institution_level, institution_code
     FROM institutions WHERE id = 4 OR institution_name LIKE '%WANYAMA%' LIMIT 5`
  );
  console.log("Before:", before);

  await query(
    `UPDATE institutions
     SET category = COALESCE(NULLIF(TRIM(category), ''), 'Comprehensive School'),
         institution_level = COALESCE(NULLIF(TRIM(institution_level), ''), 'CS')
     WHERE id = 4 OR institution_name LIKE '%WANYAMA COMPREHENSIVE%'`
  );

  const after = await query(
    `SELECT id, institution_name, category, institution_level, institution_code
     FROM institutions WHERE id = 4 LIMIT 1`
  );
  console.log("After:", after[0] || null);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
