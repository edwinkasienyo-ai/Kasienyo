"use strict";
require("dotenv").config({ path: require("path").join(process.cwd(), ".env") });
const mysql = require("mysql2/promise");
const wfSvc = require("../src/services/examWorkflowPipelineService");

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || process.env.DB_PASS || "",
    database: process.env.DB_NAME || "iims_school_system"
  });
  const query = (...args) => c.query(...args).then(([rows]) => rows);
  const institutionId = 3;
  const batchId = 79;
  const nominal = await wfSvc.listNominalRoll(query, institutionId, batchId, {});
  const entry = await wfSvc.listMarksForEntry(query, institutionId, batchId, {});
  const [[batch]] = await c.query(
    `SELECT id, batch_number, grade FROM exam_batch_numbers WHERE id = ? AND institution_id = ? LIMIT 1`,
    [batchId, institutionId]
  );
  console.log(
    JSON.stringify(
      {
        batch: batch || null,
        nominal_count: nominal.length,
        marks_entry_count: entry.length,
        sample: entry.slice(0, 3).map((r) => ({
          learner_id: r.learner_id,
          learner_name: r.learner_name,
          grade: r.grade,
          stream: r.stream
        }))
      },
      null,
      2
    )
  );
  await c.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
