#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const JOEL = 3;
const ET_IDS = [55, 56];

(async () => {
  // All distinct learning areas G9 on ET batches
  for (const bid of ET_IDS) {
    const bn = (await query(`SELECT batch_number FROM exam_batch_numbers WHERE id=?`, [bid]))[0]?.batch_number;
    const las = await query(
      `SELECT m.learning_area, COUNT(DISTINCT m.learner_id) c
       FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
       WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9'
       GROUP BY m.learning_area ORDER BY m.learning_area`,
      [JOEL, bid]
    );
    console.log(`\nBatch #${bid} ${bn} — ${las.length} distinct LAs, ${las.reduce((n,r)=>n+Number(r.c),0)} learner-LA pairs`);
    las.forEach((r) => console.log(`  ${r.learning_area}: ${r.c}`));
  }

  // Recent marks since Monday (July 20 2026?)
  const recent = await query(
    `SELECT b.batch_number, COUNT(*) c, MIN(m.created_at) first_at, MAX(m.updated_at) last_at
     FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     JOIN exam_batch_numbers b ON b.id=m.batch_id
     WHERE m.institution_id=? AND l.grade='Grade 9' AND m.batch_id IN (55,56)
       AND m.updated_at >= '2026-07-20'
     GROUP BY b.batch_number`,
    [JOEL]
  );
  console.log("\n=== G9 marks updated since 2026-07-20 on ET batches ===");
  console.log(recent);

  // Moderation: count G9 learners with subjects in mod JSON for batch 56
  const mod56 = await query(
    `SELECT id, batch_id, status, updated_at,
            JSON_LENGTH(JSON_EXTRACT(marks_json, '$.learners')) total_learners
     FROM exam_moderation_batches WHERE institution_id=? AND batch_id=56 ORDER BY id DESC LIMIT 3`,
    [JOEL]
  );
  console.log("\n=== Moderation batch 56 ===");
  console.log(mod56);

  if (mod56[0]) {
    const mj = await query(`SELECT marks_json FROM exam_moderation_batches WHERE id=?`, [mod56[0].id]);
    let json = mj[0]?.marks_json;
    if (typeof json === "string") json = JSON.parse(json);
    const g9 = (json?.learners || []).filter((l) => String(l.grade || "").includes("9"));
    const sample = g9[0];
    if (sample) {
      const subjKeys = Object.keys(sample.subjects || sample.subject_scores || {});
      console.log(`G9 learners in mod JSON: ${g9.length}, sample subjects (${subjKeys.length}):`, subjKeys.slice(0, 20));
    }
    // Count G9 orange learner with most subjects
    let best = { name: "", n: 0 };
    g9.forEach((l) => {
      const subs = l.subjects || l.subject_scores || {};
      const n = Object.keys(subs).filter((k) => {
        const v = subs[k];
        return v != null && v !== "" && (typeof v === "object" ? v.marks != null || v.special_code : true);
      }).length;
      if (n > best.n) best = { name: l.learner_name || l.full_name, n, stream: l.stream };
    });
    console.log("Best covered G9 learner in moderation:", best);
  }

  // batch_id=0 orphaned marks for G9?
  const orphan = await query(
    `SELECT COUNT(*) c FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=0 AND l.grade='Grade 9'`,
    [JOEL]
  );
  console.log("\nG9 marks with batch_id=0:", orphan[0].c);

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
