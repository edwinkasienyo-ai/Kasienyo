require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const counts = await query(
    `SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=3 AND batch_id=56`
  );
  const mod = await query(
    `SELECT id, status, CHAR_LENGTH(marks_json) json_len
     FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56 LIMIT 1`
  );
  console.log({ marks: counts[0]?.c, mod: mod[0] });
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
