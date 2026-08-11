#!/usr/bin/env node
"use strict";
/** VPS exam module health audit — Joel Omino (inst 3). */
require("dotenv").config();
const { query } = require("../src/config/db");

const JOEL = 3;

(async () => {
  const mem = process.memoryUsage();
  console.log("=== SERVER MEMORY ===");
  console.log(JSON.stringify(mem, null, 2));

  const learners = (await query(`SELECT COUNT(*) c FROM learners WHERE institution_id=? AND status='Active'`, [JOEL]))[0].c;
  const marks = (await query(`SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=?`, [JOEL]))[0].c;
  const batches = await query(
    `SELECT id, batch_number, grade, exam_session, term, status, updated_at
     FROM exam_batch_numbers WHERE institution_id=? ORDER BY id DESC LIMIT 15`,
    [JOEL]
  );
  console.log(`\n=== JOEL OMINO (#${JOEL}) ===`);
  console.log(`Active learners: ${learners}`);
  console.log(`Total mark rows: ${marks}`);

  console.log("\n=== BATCHES (latest 15) ===");
  batches.forEach((b) => console.log(`  #${b.id} ${b.batch_number} ${b.grade || "ALL"} ${b.exam_session} ${b.term} [${b.status}]`));

  const dupMod = await query(
    `SELECT batch_id, COUNT(*) c, MIN(id) keep_id, GROUP_CONCAT(id ORDER BY id) ids
     FROM exam_moderation_batches WHERE institution_id=?
     GROUP BY batch_id HAVING c > 1 ORDER BY c DESC LIMIT 10`,
    [JOEL]
  );
  console.log(`\n=== DUPLICATE MODERATION ROWS (batch_id groups) ===`);
  dupMod.forEach((r) => console.log(`  batch_id=${r.batch_id} count=${r.c} ids=${r.ids}`));

  const staleDupes = await query(
    `SELECT COUNT(*) c FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active' AND admission_number LIKE 'JOC/G9/%'`,
    [JOEL]
  );
  console.log(`\nAuto-created duplicate G9 learners (JOC/G9/*): ${staleDupes[0].c}`);

  for (const bid of [56, 83]) {
    const t0 = Date.now();
    const rows = await query(
      `SELECT COUNT(*) c FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
      [JOEL, bid]
    );
    const mod = await query(
      `SELECT id, status, updated_at, LENGTH(marks_json) json_bytes
       FROM exam_moderation_batches WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 3`,
      [JOEL, bid]
    ).catch(() => []);
    console.log(`\nBatch #${bid}: ${rows[0].c} mark rows (${Date.now() - t0}ms count)`);
    mod.forEach((m) => console.log(`  mod #${m.id} status=${m.status} json=${Math.round((m.json_bytes || 0) / 1024)}KB updated=${m.updated_at}`));
  }

  const bigJson = await query(
    `SELECT id, batch_id, LENGTH(marks_json) json_bytes, updated_at
     FROM exam_moderation_batches WHERE institution_id=? AND marks_json IS NOT NULL
     ORDER BY id DESC LIMIT 30`,
    [JOEL]
  ).catch(() => []);
  const sorted = bigJson.sort((a, b) => (b.json_bytes || 0) - (a.json_bytes || 0)).slice(0, 5);
  console.log("\n=== LARGEST MODERATION JSON BLOBS (top 5 by size) ===");
  sorted.forEach((r) => console.log(`  mod #${r.id} batch=${r.batch_id} size=${Math.round(r.json_bytes / 1024)}KB updated=${r.updated_at}`));

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
