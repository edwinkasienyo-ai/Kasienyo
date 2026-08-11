#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const fs = require("fs");

(async () => {
  const rows = await query(
    `SELECT learning_area, marks FROM exam_marks_records
     WHERE institution_id=3 AND batch_id=56
       AND learner_id=(SELECT id FROM learners WHERE institution_id=3 AND full_name='RUTHERFORD IMANI' LIMIT 1)
       AND learning_area IN (
         'Mathematics','Integrated Science Paper 1','Integrated Science Paper 2','Integrated Science',
         'Christian Religious Education','Agriculture and Nutrition','Creative Arts and Sports','Pre-Technical Studies'
       )
     ORDER BY learning_area`
  );
  console.log("DB marks:", JSON.stringify(rows, null, 2));

  const auth = JSON.parse(fs.readFileSync("/app/public/data/g9-zonal-pdf-authority.json", "utf8"));
  const m = auth.byName["RUTHERFORD IMANI"]?.marks;
  console.log("Zonal authority:", JSON.stringify({
    maths: m?.maths, is1: m?.is1, is2: m?.is2, isTot: m?.isTot,
    cre: m?.cre, agric: m?.agric, ca: m?.ca, pt: m?.pt
  }, null, 2));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
