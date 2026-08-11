#!/usr/bin/env node
"use strict";
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const JOEL = 3;
const BATCH = 56;
const TWELVE = [
  "Lenox Bildad Okoth", "Magaret Joel Arwa", "Policap Ochieng", "Priness Acheing",
  "Fabricius Omondi", "Koch Nyok", "Maximillium Atieno", "Trixer Achieng", "Vidawhite Azvina",
  "Miguel Beth Otieno", "Mitchelle Khondy", "Vete Vidney Smith"
];

(async () => {
  const frank = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id=? AND grade='Grade 9'
     AND UPPER(full_name) LIKE '%FRANK%' AND UPPER(full_name) LIKE '%ODHIAMBO%'`,
    [JOEL]
  );
  const frankMarks = frank[0]
    ? await query(
        `SELECT learning_area, marks FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [JOEL, BATCH, frank[0].id]
      )
    : [];
  const reports = {};
  for (const sub of ["english", "kiswahili", "integrated_science"]) {
    const p = path.join(__dirname, "data", `g9-${sub}-session-import-report.json`);
    if (fs.existsSync(p)) reports[sub] = JSON.parse(fs.readFileSync(p, "utf8"));
  }
  const twelveStatus = [];
  for (const name of TWELVE) {
    const eng = reports.english?.by_stream
      ? Object.values(reports.english.by_stream).flatMap((b) => b.learners || []).find((l) => l.name && l.name.toUpperCase().includes(name.split(" ")[0]))
      : null;
    const unmatched = [
      ...(reports.english?.unmatched_in_db || []),
      ...(reports.kiswahili?.unmatched_in_db || []),
      ...(reports.integrated_science?.unmatched_in_db || [])
    ].filter((u) => u.name && u.name.toLowerCase().includes(name.split(" ")[0].toLowerCase()));
    twelveStatus.push({ photo_name: name, matched: !unmatched.length, unmatched });
  }
  const wUsers = await query(
    `SELECT id, username, full_name, is_active FROM users WHERE institution_id=4
     AND (username IN ('829660','1042804') OR LOWER(username) LIKE '%edwin trial%')`
  );
  const wMarks = await query(
    `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=4`
  );
  console.log(JSON.stringify({ frank: { learner: frank[0], marks: frankMarks }, reports_summary: Object.fromEntries(Object.entries(reports).map(([k,v])=>[k,{applied:v.applied_count,unmatched:v.unmatched_in_db?.length||0}])), twelveStatus, wanyama_users: wUsers, wanyama_mark_records: wMarks[0]?.n }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
