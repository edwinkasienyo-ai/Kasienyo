#!/usr/bin/env node
"use strict";
/** Register missing photo learners + apply marks (Policap, Florance Orange, Athur Allan). */
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const BATCH = 56;
const USER = 1;

const NEW_LEARNERS = [
  { stream: "Orange", name: "POLICUP OCHIENG", gender: "M", marks: { english: [29, 25], kiswahili: [27, 26] } },
  { stream: "Orange", name: "FLORENCE ACHIENG", gender: "F", marks: { kiswahili: [17, 2] } }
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
  const results = [];
  for (const spec of NEW_LEARNERS) {
    let rows = await query(
      `SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'
       AND UPPER(full_name)=? LIMIT 1`,
      [JOEL, spec.name]
    );
    if (!rows[0]) {
      const parts = spec.name.split(/\s+/);
      const first = parts[0] || spec.name;
      const last = parts.slice(1).join(" ") || spec.name;
      const adm = `G9${spec.stream.slice(0, 1).toUpperCase()}${Date.now().toString().slice(-6)}`;
      const bc = `BC/042/JOC/G9/${adm}`;
      const res = await query(
        `INSERT INTO learners (institution_id, first_name, last_name, full_name, admission_number, grade, stream, gender, status, birth_certificate_number, date_of_admission, nationality, county, sub_county, location, year_joined, term_joined)
         VALUES (?,?,?,?,?,?,?,?, 'Active', ?, '2026-01-06', 'Kenyan', 'Kisumu', 'Kisumu Central', 'Nyalenda', 2026, 'Term 1')`,
        [JOEL, first, last, spec.name, adm, "Grade 9", spec.stream, spec.gender, bc]
      );
      rows = [{ id: res.insertId, full_name: spec.name, stream: spec.stream, created: true }];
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
        [JOEL, BATCH, learner.id, spec.name, "", "Grade 9", spec.stream]
      );
      reg = await query(
        `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`,
        [JOEL, learner.id]
      );
    }
    const regId = reg[0].id;
    for (const [sub, cfg] of Object.entries(SUBJECTS)) {
      const m = spec.marks[sub];
      if (!m) continue;
      const [pp1, pp2] = m;
      const tot = Math.round((pp1 + pp2) * 100) / 100;
      await upsert(learner.id, regId, cfg.pp1, pp1);
      await upsert(learner.id, regId, cfg.pp2, pp2);
      await upsert(learner.id, regId, cfg.tot, tot);
    }
    results.push({ learner_id: learner.id, name: spec.name, stream: spec.stream, created: !!learner.created });
  }
  console.log(JSON.stringify({ registered: results }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
