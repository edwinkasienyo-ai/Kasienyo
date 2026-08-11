#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const r = await query(
    `SELECT session_id, batch_id, COUNT(*) c FROM exam_candidate_registrations
     WHERE institution_id=3 GROUP BY session_id, batch_id ORDER BY batch_id`
  );
  console.log("by session/batch:", JSON.stringify(r, null, 2));
  const l9529 = await query(
    `SELECT id, batch_id, session_id, learner_id, grade, stream FROM exam_candidate_registrations
     WHERE institution_id=3 AND learner_id=9529`
  );
  console.log("learner 9529:", JSON.stringify(l9529, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
