#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const batches = await query(
    `SELECT id, batch_number, status, term, exam_session,
            (SELECT COUNT(*) FROM exam_marks_records m WHERE m.batch_id=b.id AND m.institution_id=3) mark_rows
     FROM exam_batch_numbers b
     WHERE institution_id=3 AND status='active'
       AND (batch_number LIKE '%02-ET%' OR batch_number LIKE '%ET-ALL%' OR batch_number LIKE '%ET-SEL%')
     ORDER BY id DESC`
  );
  console.log(JSON.stringify(batches, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
