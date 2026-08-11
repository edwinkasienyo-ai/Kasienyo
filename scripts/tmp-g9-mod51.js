#!/usr/bin/env node
require("dotenv").config();
const { query } = require("../src/config/db");
(async () => {
  const b = await query(`SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=3 AND batch_number='26-27-02-ET-SEL-001'`);
  console.log("ET-SEL batch row:", b);
  const dates = await query(
    `SELECT DATE(m.updated_at) d, COUNT(*) c FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=3 AND m.batch_id=? AND l.grade='Grade 9'
     GROUP BY DATE(m.updated_at) ORDER BY d`,
    [b[0]?.id]
  );
  console.log("G9 marks on ET-SEL by date:", dates);

  // Moderation for batch 51 - G9 learner subject count
  const mod = await query(`SELECT marks_json FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=51 LIMIT 1`);
  if (mod[0]) {
    let j = mod[0].marks_json;
    if (typeof j === "string") j = JSON.parse(j);
    const g9 = (j.learners || []).filter((l) => /grade\s*9/i.test(l.grade || ""));
    const streams = {};
    g9.forEach((l) => {
      const s = l.stream || "?";
      if (!streams[s]) streams[s] = { n: 0, full: 0 };
      streams[s].n++;
      const subs = Object.keys(l.subjects || l.subject_scores || {}).length;
      if (subs >= 9) streams[s].full++;
    });
    console.log("\nMT batch 51 moderation G9 by stream (subjects count):");
    Object.entries(streams).forEach(([s, v]) => console.log(`  ${s}: ${v.n} learners, ${v.full} with 9+ subject keys`));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
