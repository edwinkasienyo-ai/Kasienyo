#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const JOEL = 3; const BATCH = 56; const USER = 1;
(async () => {
  const l = await query(`SELECT id FROM learners WHERE institution_id=? AND full_name LIKE 'OB RALPH' AND grade='Grade 9' LIMIT 1`, [JOEL]);
  const id = l[0]?.id;
  if (!id) throw new Error("OB RALPH not found");
  const fixes = [
    ["English Grammar", 31],
    ["English Composition", 39],
    ["English Literature", 70]
  ];
  for (const [la, marks] of fixes) {
    await query(
      `UPDATE exam_marks_records SET marks=?, updated_at=NOW()
       WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
      [marks, JOEL, BATCH, id, la]
    );
  }
  await wf.processModeration(query, JOEL, BATCH, {}, USER);
  await wf.generateMeritList(query, JOEL, BATCH, USER);
  const over = await query(
    `SELECT COUNT(*) n FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND m.marks>100`, [JOEL, BATCH]);
  const merit = await query(`SELECT list_json FROM exam_merit_lists WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`, [JOEL, BATCH]);
  const raw = merit[0]?.list_json;
  const parsed = typeof raw === "string" ? JSON.parse(raw || "{}") : (raw || {});
  const entries = parsed.entries || [];
  const top10 = entries.filter(e => String(e.grade||"").includes("9")).sort((a,b)=>a.position-b.position).slice(0,10);
  console.log(JSON.stringify({ marks_over_100: Number(over[0].n), top10 }, null, 2));
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
