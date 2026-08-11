require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT id, full_name, stream, admission_number, birth_certificate_number
     FROM learners WHERE institution_id=3 AND grade='Grade 9' AND stream='Violet' ORDER BY admission_number LIMIT 15`
  );
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
