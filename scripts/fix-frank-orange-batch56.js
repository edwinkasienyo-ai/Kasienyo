#!/usr/bin/env node
"use strict";
/** Keep Frank Odhiambo on Orange — apply photo marks ENG 43/37/80, KIS 36/46/82. */
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = Number(process.env.JOEL_G9_BATCH_ID || 56);
const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);

(async () => {
  const rows = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'
     AND UPPER(full_name) LIKE '%FRANK%' AND UPPER(full_name) LIKE '%ODHIAMBO%'`,
    [JOEL]
  );
  const frank = rows[0];
  if (!frank) throw new Error("Frank Odhiambo not found");
  if (String(frank.stream).toLowerCase() !== "orange") {
    await query(`UPDATE learners SET stream='Orange' WHERE id=?`, [frank.id]);
    await query(
      `UPDATE exam_candidate_registrations SET stream='Orange' WHERE learner_id=? AND institution_id=?`,
      [frank.id, JOEL]
    );
    console.log(`Stream corrected: ${frank.stream} -> Orange (id ${frank.id})`);
  }
  const reg = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`,
    [JOEL, frank.id]
  );
  const regId = reg[0]?.id || 0;
  const marks = [
    ["English Grammar", 43],
    ["English Composition", 37],
    ["English Literature", 80],
    ["Kiswahili Lugha", 36],
    ["Kiswahili Insha", 46],
    ["Kiswahili Jumla", 82]
  ];
  for (const [la, m] of marks) {
    await query(
      `INSERT INTO exam_marks_records
       (institution_id,batch_id,learner_id,candidate_registration_id,learning_area,marks,entered_by,status)
       VALUES (?,?,?,?,?,?,?,'entered')
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
      [JOEL, BATCH, frank.id, regId, la, m, USER]
    );
  }
  console.log(JSON.stringify({ frank_id: frank.id, stream: "Orange", english: "43/37/80", kiswahili: "36/46/82" }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
