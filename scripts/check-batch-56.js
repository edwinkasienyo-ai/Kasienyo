"use strict";
const path = require("path");
const { query } = require(path.join(__dirname, "..", "src", "config", "db"));
(async () => {
  const batches = await query(
    "SELECT id, batch_number, status FROM exam_batches WHERE id = 56 OR batch_number LIKE ? LIMIT 5",
    ["%ET-SEL-001%"]
  );
  console.log("batches", batches);
  const reg = await query(
    "SELECT COUNT(*) AS c FROM exam_candidate_registrations WHERE institution_id = 3 AND batch_id = 56"
  );
  console.log("registrations", reg[0]?.c);
  const marks = await query(
    "SELECT COUNT(*) AS c FROM exam_marks_records WHERE institution_id = 3 AND batch_id = 56"
  );
  console.log("marks", marks[0]?.c);
  const mod = await query(
    "SELECT id, status FROM exam_moderation_batches WHERE institution_id = 3 AND batch_id = 56 LIMIT 1"
  );
  console.log("moderation", mod[0] || null);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
