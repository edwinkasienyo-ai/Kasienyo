require("dotenv").config();
const { query } = require("../src/config/db");

// Minimal copy of key functions - load dashboard-api would be heavy
// Just test merit list load for institution 3

(async () => {
  const meritCount = await query(
    `SELECT b.batch_number, b.id, COUNT(ml.id) lists,
            (SELECT COUNT(*) FROM exam_moderation_batches mb WHERE mb.batch_id=b.id) mod
     FROM exam_batch_numbers b
     LEFT JOIN exam_merit_lists ml ON ml.batch_id = b.id AND ml.institution_id = b.institution_id
     WHERE b.institution_id = 3
     GROUP BY b.id, b.batch_number
     HAVING lists > 0 OR mod > 0
     ORDER BY b.updated_at DESC`
  );
  console.log("Batches with merit or moderation:", meritCount);

  // Test API endpoint if server running
  try {
    const res = await fetch("http://localhost:5080/api/moe/dashboard/exam-performance?institution_id=3");
    const json = await res.json();
    console.log("API exam-performance:", {
      hasData: json.hasData,
      schoolMean: json.schoolMean,
      grades: json.byGrade?.length,
      pending: json.pendingMessage,
      source: json.source
    });
  } catch (e) {
    console.log("Server not running or API failed:", e.message);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
