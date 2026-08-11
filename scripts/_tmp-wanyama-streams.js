require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    "SELECT DISTINCT stream FROM learners WHERE institution_id=4 AND grade IN ('Grade 7','Grade 8','Grade 9') ORDER BY stream"
  );
  console.log("learner streams", r);
  const a = await query(
    "SELECT DISTINCT stream FROM academic_marks WHERE institution_id=4 AND grade LIKE 'Grade %' LIMIT 20"
  );
  console.log("academic streams", a);
  process.exit(0);
})();
