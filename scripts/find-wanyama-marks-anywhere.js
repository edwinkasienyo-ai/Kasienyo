#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

(async () => {
  const marksAny = await query(
    `SELECT m.institution_id, i.institution_name, i.institution_code, m.batch_id, b.batch_number, COUNT(*) n
     FROM exam_marks_records m
     JOIN institutions i ON i.id = m.institution_id
     LEFT JOIN exam_batch_numbers b ON b.id = m.batch_id
     WHERE LOWER(i.institution_name) LIKE '%wanyama%' OR i.institution_code = '043/CS/001'
     GROUP BY m.institution_id, i.institution_name, i.institution_code, m.batch_id, b.batch_number`
  );
  const batchesAny = await query(
    `SELECT b.id, b.institution_id, i.institution_name, b.batch_number, b.status, b.grade, b.term
     FROM exam_batch_numbers b
     JOIN institutions i ON i.id = b.institution_id
     WHERE LOWER(i.institution_name) LIKE '%wanyama%' OR i.institution_code = '043/CS/001'
     ORDER BY b.id`
  );
  const joelBatches = await query(
    `SELECT id, batch_number, grade, term, exam_session, status FROM exam_batch_numbers
     WHERE institution_id = 3 ORDER BY id DESC LIMIT 10`
  );
  const academic = await query(
    `SELECT institution_id, COUNT(*) n FROM academic_marks WHERE institution_id IN (3,4) GROUP BY institution_id`
  ).catch(() => []);
  process.stdout.write(JSON.stringify({ marksAny, batchesAny, joelBatches, academic }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
