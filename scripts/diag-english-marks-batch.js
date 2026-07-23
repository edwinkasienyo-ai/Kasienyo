#!/usr/bin/env node
"use strict";
require("dotenv").config();
const { query } = require("../src/config/db");
const { partitionPhantomCompositePartMarks } = require("../src/services/joelOminoLearningAreaGroups");

const batchNumber = process.argv[2] || "26-27-02-ET-SEL-001";
const institutionId = Number(process.argv[3] || 3);

(async () => {
  const batches = await query(
    `SELECT id, batch_number FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, batchNumber]
  );
  const batch = batches[0];
  if (!batch) {
    console.log("Batch not found:", batchNumber);
    process.exit(1);
  }
  const rows = await query(
    `SELECT m.learner_id, l.full_name, m.learning_area, m.marks, m.updated_at
     FROM exam_marks_records m
     LEFT JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=?
       AND (m.learning_area LIKE '%English%' OR m.learning_area IN ('GRM','COMP','PP1','PP2'))
     ORDER BY l.full_name, m.learning_area`,
    [institutionId, batch.id]
  );
  console.log(`Batch ${batchNumber} (id=${batch.id}) — ${rows.length} English-related mark rows`);
  const byLearner = new Map();
  rows.forEach((r) => {
    const lid = r.learner_id;
    if (!byLearner.has(lid)) byLearner.set(lid, { name: r.full_name, rows: [] });
    byLearner.get(lid).rows.push(r);
  });
  let phantomCount = 0;
  byLearner.forEach((data, lid) => {
    const { purge } = partitionPhantomCompositePartMarks(
      data.rows.map((r) => ({ ...r, learner_id: lid })),
      "Grade 9",
      {}
    );
    if (purge.length) {
      phantomCount += purge.length;
      console.log("\n", data.name, `(learner ${lid})`);
      data.rows.forEach((r) => console.log("  ", r.learning_area, r.marks));
      console.log("  PHANTOM purge:", purge.map((p) => `${p.learning_area}=${p.marks}`).join(", "));
    }
  });
  console.log("\nTotal phantom rows detected:", phantomCount);
  console.log("Sample rows:", rows.slice(0, 15));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
