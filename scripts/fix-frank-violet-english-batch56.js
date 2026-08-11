#!/usr/bin/env node
"use strict";
/** Apply Frank Odhiambo Violet English 43/37/80 — stream correction if registered Orange. */
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3; const BATCH = 56; const USER = 1;
(async () => {
  const rows = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'
     AND UPPER(full_name) LIKE '%FRANK%' AND UPPER(full_name) LIKE '%ODHIAMBO%'`,
    [JOEL]
  );
  let frank = rows[0];
  if (!frank) throw new Error('Frank Odhiambo not found');
  if (String(frank.stream).toLowerCase() !== 'violet') {
    await query(`UPDATE learners SET stream='Violet' WHERE id=?`, [frank.id]);
    await query(`UPDATE exam_candidate_registrations SET stream='Violet' WHERE learner_id=? AND institution_id=?`, [frank.id, JOEL]);
    console.log(`Stream corrected: ${frank.stream} -> Violet (id ${frank.id})`);
  }
  const reg = await query(`SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`, [JOEL, frank.id]);
  const regId = reg[0]?.id || 0;
  for (const [la, m] of [['English Grammar',43],['English Composition',37],['English Literature',80]]) {
    await query(
      `INSERT INTO exam_marks_records (institution_id,batch_id,learner_id,candidate_registration_id,learning_area,marks,entered_by,status)
       VALUES (?,?,?,?,?,?,?,'entered') ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
      [JOEL, BATCH, frank.id, regId, la, m, USER]
    );
  }
  console.log(JSON.stringify({ frank_id: frank.id, stream: 'Violet', pp1: 43, pp2: 37, total: 80 }, null, 2));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
