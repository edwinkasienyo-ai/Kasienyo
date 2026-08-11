#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const BATCH = 56;
const USER = 1;

const DIRECT = [
  { stream: "Yellow", dbName: "ALLAN AURTHER", intsci: [63, 18.5] }
];

const SUBJECTS = {
  intsci: { pp1: "Integrated Science Paper 1", pp2: "Integrated Science Paper 2", tot: "Integrated Science" }
};

async function upsert(learnerId, regId, la, marks) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id,batch_id,learner_id,candidate_registration_id,learning_area,marks,entered_by,status)
     VALUES (?,?,?,?,?,?,?,'entered')
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
    [JOEL, BATCH, learnerId, regId, la, marks, USER]
  );
}

(async () => {
  for (const spec of DIRECT) {
    const rows = await query(
      `SELECT id, full_name FROM learners WHERE institution_id=? AND grade='Grade 9'
       AND UPPER(full_name)=? AND LOWER(stream)=LOWER(?) LIMIT 1`,
      [JOEL, spec.dbName, spec.stream]
    );
    if (!rows[0]) throw new Error(`Not found: ${spec.dbName}`);
    const reg = await query(`SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`, [JOEL, rows[0].id]);
    const regId = reg[0]?.id || 0;
    const [pp1, pp2] = spec.intsci;
    const tot = pp1 + pp2;
    const cfg = SUBJECTS.intsci;
    await upsert(rows[0].id, regId, cfg.pp1, pp1);
    await upsert(rows[0].id, regId, cfg.pp2, pp2);
    await upsert(rows[0].id, regId, cfg.tot, tot);
    console.log(`Applied ${spec.dbName} INT SCI ${pp1}/${pp2}/${tot}`);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
