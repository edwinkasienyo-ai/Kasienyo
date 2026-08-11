require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const rows = await query(
    `SELECT id FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56 LIMIT 1`
  );
  if (!rows[0]) { console.log("no mod"); process.exit(0); }
  const full = await query(`SELECT marks_json FROM exam_moderation_batches WHERE id=?`, [rows[0].id]);
  const raw = full[0].marks_json;
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  const learners = parsed?.learners || [];
  console.log("learner count:", learners.length);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
