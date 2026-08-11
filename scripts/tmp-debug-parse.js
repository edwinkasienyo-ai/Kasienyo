#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");

function expandMarkToken(token) {
  const digits = String(token || "").replace(/[^\d]/g, "");
  if (!digits) return [];
  if (digits.length === 4) {
    const a = Number(digits.slice(0, 2));
    const b = Number(digits.slice(2));
    if (a >= 0 && a <= 100 && b >= 0 && b <= 100) return [a, b];
  }
  const n = Number(digits);
  if (Number.isFinite(n) && n >= 0 && n <= 100) return [n];
  return [];
}
function parseMarksTail(tail) {
  const clean = String(tail || "").replace(/\s+/g, "");
  if (!clean) return [];
  return clean.split(".00").map((p) => p.replace(/[^\d]/g, "")).filter(Boolean).flatMap(expandMarkToken);
}
function parseMarksUsingAdmission(admissionNumber, marksPart) {
  const clean = String(marksPart || "").replace(/\s+/g, "").toUpperCase();
  const adm = String(admissionNumber || "").trim().toUpperCase();
  if (adm && clean.includes(adm)) return parseMarksTail(clean.slice(clean.indexOf(adm) + adm.length));
  return [];
}

(async () => {
  const arnold = (await query(`SELECT id, full_name, admission_number FROM learners WHERE institution_id=3 AND full_name='ARNOLD ODHIAMBO' LIMIT 1`))[0];
  const mp = "LIN-00333.0027.006038.0036.007433.0077.0098.0084.0081.0073.00";
  console.log("arnold adm", arnold.admission_number);
  console.log("marks", parseMarksUsingAdmission(arnold.admission_number, mp));
  const cnt = await query(`SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=3 AND batch_id=56 AND learner_id=?`, [arnold.id]);
  console.log("arnold rows in batch56", cnt[0].c);
  const total = await query(`SELECT COUNT(*) c FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9'`);
  console.log("total G9 rows", total[0].c);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
