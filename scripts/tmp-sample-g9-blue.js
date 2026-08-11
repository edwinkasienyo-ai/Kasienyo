require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT id, full_name, stream, admission_number, assessment_number, birth_certificate_number
     FROM learners WHERE institution_id=3 AND grade='Grade 9' AND stream='Blue' LIMIT 10`
  );
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
