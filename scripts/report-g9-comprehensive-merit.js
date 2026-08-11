#!/usr/bin/env node
"use strict";
/**
 * Full Grade 9 merit table + top 10 from batch #56.
 * Usage: node scripts/report-g9-comprehensive-merit.js [--rebuild]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const REBUILD = process.argv.includes("--rebuild");

const LA_ORDER = [
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Mathematics", "Integrated Science",
  "Agriculture and Nutrition", "Agriculture",
  "Social Studies",
  "Christian Religious Education Activities", "Religious Education", "CRE",
  "Creative Arts and Sports", "Creative Arts",
  "Pre-Technical Studies"
];

function parseJson(v, fb) {
  if (v == null) return fb;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch (_) { return fb; }
}

function pickMark(byLa, canonical) {
  const aliases = {
    "English Grammar": ["English Grammar"],
    "English Composition": ["English Composition"],
    "English Literature": ["English Literature"],
    "Kiswahili Lugha": ["Kiswahili Lugha"],
    "Kiswahili Insha": ["Kiswahili Insha"],
    "Kiswahili Jumla": ["Kiswahili Jumla"],
    Mathematics: ["Mathematics"],
    "Integrated Science": ["Integrated Science", "Integrated Science Paper 1", "Integrated Science Paper 2"],
    Agriculture: ["Agriculture and Nutrition", "Agriculture"],
    "Social Studies": ["Social Studies"],
    CRE: ["Christian Religious Education Activities", "Religious Education", "CRE"],
    "Creative Arts": ["Creative Arts and Sports", "Creative Arts"],
    "Pre-Technical Studies": ["Pre-Technical Studies"]
  };
  for (const la of aliases[canonical] || [canonical]) {
    if (byLa[la] != null && Number.isFinite(Number(byLa[la]))) return Number(byLa[la]);
  }
  return null;
}

(async () => {
  if (REBUILD) {
    console.log("[merit] Rebuilding moderation + merit list...");
    await wf.processModeration(query, JOEL, BATCH, { incremental: false }, USER);
    await wf.generateMeritList(query, JOEL, BATCH, USER);
  }

  const meritRow = (await query(
    `SELECT list_json, generated_at FROM exam_merit_lists
     WHERE institution_id=? AND batch_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, BATCH]
  ))[0];

  const listJson = parseJson(meritRow?.list_json, {});
  let entries = (listJson.entries || []).filter((e) => String(e.grade || "").includes("9"));
  entries.sort((a, b) => {
    const pa = Number(a.position || 9999);
    const pb = Number(b.position || 9999);
    if (pa !== pb) return pa - pb;
    return Number(b.total || 0) - Number(a.total || 0);
  });

  const learners = await query(
    `SELECT l.id, l.full_name, l.stream FROM learners l
     WHERE l.institution_id=? AND l.grade='Grade 9' AND l.status='Active' ORDER BY l.stream, l.full_name`,
    [JOEL]
  );
  const marks = await query(
    `SELECT learner_id, learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL, BATCH]
  );
  const marksByLearner = {};
  for (const m of marks) {
    if (!marksByLearner[m.learner_id]) marksByLearner[m.learner_id] = {};
    marksByLearner[m.learner_id][m.learning_area] = Number(m.marks);
  }

  const subjects = [
    "English Grammar", "English Composition", "English Literature",
    "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
    "Mathematics", "Integrated Science", "Agriculture", "Social Studies", "CRE", "Creative Arts", "Pre-Technical Studies"
  ];

  const table = entries.map((e) => {
    const byLa = marksByLearner[e.learner_id] || {};
    const row = {
      position: e.position,
      name: e.learner_name,
      stream: e.stream,
      subjects: {},
      total: e.total,
      mean: e.mean ?? e.percentage,
      band: e.cbc_band || e.achievement
    };
    for (const s of subjects) row.subjects[s] = pickMark(byLa, s);
    return row;
  });

  const top10 = table.slice(0, 10);
  const inst = (await query(`SELECT institution_code, institution_name FROM institutions WHERE id=? LIMIT 1`, [JOEL]))[0];
  const batchRow = (await query(`SELECT batch_number FROM exam_batch_numbers WHERE id=? LIMIT 1`, [BATCH]))[0];
  const instCode = String(inst?.institution_code || "inst").replace(/[^\w/-]+/g, "-");
  const stamp = new Date().toISOString().slice(0, 10);
  const payload = {
    institution_id: JOEL,
    institution_code: inst?.institution_code,
    institution_name: inst?.institution_name,
    grade: "Grade 9",
    batch_id: BATCH,
    batch_number: batchRow?.batch_number,
    generated_at: meritRow?.generated_at,
    total_learners: table.length,
    top10,
    full_table: table
  };
  const outPath = path.join(__dirname, "data", "g9-comprehensive-merit-table.json");
  const backupDir = path.join(__dirname, "data", "merit-backups", instCode, "grade-9");
  fs.mkdirSync(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, `batch-${BATCH}-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2));
  fs.writeFileSync(backupPath, JSON.stringify(payload, null, 2));
  fs.writeFileSync(path.join(backupDir, "latest.json"), JSON.stringify(payload, null, 2));

  console.log(`\n=== GRADE 9 MERIT — ${table.length} learners (batch #${BATCH}) ===\n`);
  console.log("TOP 10:");
  top10.forEach((r) => {
    console.log(`  #${r.position} ${r.name} (${r.stream}) — Total ${r.total} Mean ${r.mean}% ${r.band || ""}`);
  });

  console.log("\nFULL TABLE (Pos | Name | Stream | Eng | Kis | Math | IntSci | Total | Mean):");
  for (const r of table) {
    const eng = [r.subjects["English Grammar"], r.subjects["English Composition"], r.subjects["English Literature"]].filter((x) => x != null);
    const kis = [r.subjects["Kiswahili Lugha"], r.subjects["Kiswahili Insha"]].filter((x) => x != null);
    const engTot = eng.length === 3 ? eng[0] + eng[1] : null;
    const kisTot = kis.length === 2 ? kis[0] + kis[1] : null;
    console.log(
      `${String(r.position).padStart(4)} | ${r.name.padEnd(28).slice(0, 28)} | ${(r.stream || "").padEnd(6)} | ` +
      `E:${engTot ?? "—"} K:${kisTot ?? "—"} M:${r.subjects.Mathematics ?? "—"} S:${r.subjects["Integrated Science"] ?? "—"} | ` +
      `T:${r.total ?? "—"} ${r.mean ?? "—"}%`
    );
  }
  console.log(`\nWritten: ${outPath}`);
  console.log(`Backup: ${backupPath}`);
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
