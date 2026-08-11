require("dotenv").config();
const mysql = require("mysql2/promise");

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });
  const [inst] = await c.query("SELECT id, institution_name, institution_code FROM institutions WHERE id IN (3, 4)");
  const [merit] = await c.query("SELECT COUNT(*) AS n FROM exam_merit_lists WHERE institution_id = 3");
  const [batches] = await c.query(
    `SELECT b.batch_number, b.exam_session, b.term
     FROM exam_batch_numbers b
     INNER JOIN exam_merit_lists m ON m.batch_id = b.id AND m.institution_id = b.institution_id
     WHERE b.institution_id = 3 LIMIT 8`
  );
  const [dis] = await c.query(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN LOWER(TRIM(COALESCE(learner_condition,''))) = 'yes' THEN 1 ELSE 0 END) AS yes_cnt,
            SUM(CASE WHEN TRIM(COALESCE(disability_type,'')) <> '' THEN 1 ELSE 0 END) AS typed
     FROM learners WHERE institution_id = 3`
  );
  const [teachers] = await c.query(
    `SELECT id, full_name, tsc_number, category FROM teacher_profiles
     WHERE institution_id = 3 AND tsc_number IS NOT NULL AND TRIM(tsc_number) <> '' LIMIT 8`
  );
  console.log(JSON.stringify({ inst, merit, batches, dis, teachers }, null, 2));
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
