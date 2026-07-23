#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { buildJoelMeritRow } = require("../src/services/joelOminoLearningAreaGroups");

(async () => {
  const rows = await query(
    `SELECT am.subject, am.marks, am.percentage FROM academic_marks am
     JOIN learners l ON l.id = am.learner_id
     WHERE l.institution_id = 3 AND UPPER(l.full_name) LIKE '%DANIEL PHILIP%'
       AND am.exam_type = 'Head Start' AND am.term = 'Term 2'
     ORDER BY am.subject`
  );
  const map = {};
  rows.forEach((r) => { map[r.subject] = Number(r.marks); });
  console.log("DB subjects:", map);
  const joel = buildJoelMeritRow(map, "Grade 9");
  console.log("Joel cells:", joel.cells.map((c) => `${c.label}:${c.value}`).join(" | "));
  console.log("Total:", joel.grandTotal, "Mean:", joel.meanPct);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
