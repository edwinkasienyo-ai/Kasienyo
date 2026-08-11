#!/usr/bin/env node
"use strict";
/** Apply marks for remaining photo-unmatched learners via known DB ids/names. */
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const BATCH = 56;
const USER = 1;

const FIXES = [
  { stream: "Orange", dbName: "MARGARET JAEL", marks: { english: [30, 27], kiswahili: null, intsci: null } },
  { stream: "Orange", dbName: "POLICUP OCHIENG", altLike: "%POLIC%OCHIENG%", marks: { english: [29, 25], kiswahili: [27, 26], intsci: null } },
  { stream: "Orange", dbName: "FLORENCE ACHIENG", marks: { english: null, kiswahili: [17, 2], intsci: null } },
  { stream: "Violet", dbName: "BRIANNA KAGEHA", marks: { english: null, kiswahili: [27, 36], intsci: null } },
  { stream: "Yellow", dbName: "MITCHEL KHENDY", marks: { english: [32, 29], kiswahili: null, intsci: [54, 22] } },
  { stream: "Yellow", dbName: "ARTHUR ALLAN", marks: { english: null, kiswahili: null, intsci: [63, 18.5] } }
];

const SUBJECTS = {
  english: { pp1: "English Grammar", pp2: "English Composition", tot: "English Literature" },
  kiswahili: { pp1: "Kiswahili Lugha", pp2: "Kiswahili Insha", tot: "Kiswahili Jumla" },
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
  const applied = [];
  const missing = [];
  for (const fix of FIXES) {
    const rows = await query(
      `SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'
       AND UPPER(full_name)=? AND LOWER(stream)=LOWER(?) LIMIT 1`,
      [JOEL, fix.dbName, fix.stream]
    );
    if (!rows[0]) {
      const fuzzy = await query(
        `SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'
         AND UPPER(full_name) LIKE ? AND LOWER(stream)=LOWER(?) LIMIT 1`,
        [JOEL, fix.altLike || `%${fix.dbName.split(" ")[0]}%`, fix.stream]
      );
      if (!fuzzy[0]) {
        missing.push(fix);
        continue;
      }
      rows[0] = fuzzy[0];
    }
    const learner = rows[0];
    let reg = await query(
      `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`,
      [JOEL, learner.id]
    );
    if (!reg[0]) {
      await query(
        `INSERT INTO exam_candidate_registrations
         (institution_id,batch_id,learner_id,learner_name,admission_number,grade,stream,status,session_id)
         VALUES (?,?,?,?,?,?,?,'registered',1)`,
        [JOEL, BATCH, learner.id, learner.full_name, "", "Grade 9", fix.stream]
      );
      reg = await query(
        `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`,
        [JOEL, learner.id]
      );
    }
    const regId = reg[0].id;
    for (const [sub, cfg] of Object.entries(SUBJECTS)) {
      const m = fix.marks[sub];
      if (!m) continue;
      const [pp1, pp2] = m;
      const tot = Math.round((pp1 + pp2) * 100) / 100;
      await upsert(learner.id, regId, cfg.pp1, pp1);
      await upsert(learner.id, regId, cfg.pp2, pp2);
      await upsert(learner.id, regId, cfg.tot, tot);
      applied.push({ learner: learner.full_name, stream: fix.stream, subject: sub, pp1, pp2, total: tot });
    }
  }
  console.log(JSON.stringify({ applied, missing }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
