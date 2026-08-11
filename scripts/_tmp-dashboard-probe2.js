require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const inst = await query("SELECT id, institution_name, institution_type, institution_level FROM institutions WHERE id IN (3,4)");
  const teachers = await query(
    `SELECT id, full_name, tsc_number, category FROM teacher_profiles
     WHERE institution_id = 3 AND TRIM(COALESCE(tsc_number,'')) <> '' LIMIT 15`
  );
  const dis = await query(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN LOWER(TRIM(COALESCE(learner_condition,''))) = 'yes' THEN 1 ELSE 0 END) AS with_disability,
            SUM(CASE WHEN TRIM(COALESCE(disability_type,'')) <> '' THEN 1 ELSE 0 END) AS typed
     FROM learners WHERE institution_id = 3`
  );
  const meritCount = await query(
    `SELECT b.batch_number, COUNT(ml.id) lists
     FROM exam_merit_lists ml
     INNER JOIN exam_batch_numbers b ON b.id = ml.batch_id
     WHERE ml.institution_id = 3 GROUP BY b.batch_number`
  );
  console.log(JSON.stringify({ inst, teachers, dis: dis[0], meritCount }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
