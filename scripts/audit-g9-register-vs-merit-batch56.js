#!/usr/bin/env node
"use strict";
/**
 * Compare G9 master register (267) vs batch #56 merit/marks coverage.
 * Usage: node scripts/audit-g9-register-vs-merit-batch56.js [--json]
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const asJson = process.argv.includes("--json");
const REG_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");

function norm(s) {
  return normalizeName(s);
}

(async () => {
  const reg = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
  const learners = await query(
    `SELECT id, full_name, stream, gender FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'`,
    [JOEL]
  );
  const marks = await query(
    `SELECT learner_id, learning_area, marks FROM exam_marks_records
     WHERE institution_id=? AND batch_id=?`,
    [JOEL, BATCH]
  );
  const byId = new Map(learners.map((l) => [l.id, l]));
  const marksByLearner = new Map();
  for (const m of marks) {
    if (!marksByLearner.has(m.learner_id)) marksByLearner.set(m.learner_id, {});
    marksByLearner.get(m.learner_id)[m.learning_area] = m.marks;
  }

  const dbByNormStream = new Map();
  const dbByNorm = new Map();
  for (const l of learners) {
    dbByNormStream.set(`${norm(l.full_name)}|${l.stream}`, l);
    if (!dbByNorm.has(norm(l.full_name))) dbByNorm.set(norm(l.full_name), l);
  }

  const missingMerit = [];
  const noMarks = [];
  const matched = [];

  for (const [stream, entries] of Object.entries(reg.streams || {})) {
    for (const entry of entries || []) {
      if (entry.status && String(entry.status).toLowerCase() !== "active") continue;
      const key = `${norm(entry.name)}|${stream}`;
      let db = dbByNormStream.get(key) || dbByNorm.get(norm(entry.name));
      if (!db) {
        missingMerit.push({ stream, name: entry.name, lin: entry.lin, bc: entry.bc, issue: "not_in_db" });
        continue;
      }
      const mm = marksByLearner.get(db.id) || {};
      const markCount = Object.keys(mm).length;
      if (markCount === 0) {
        noMarks.push({ stream, name: entry.name, learner_id: db.id, lin: entry.lin, issue: "no_batch_marks" });
      } else {
        matched.push({ stream, name: entry.name, learner_id: db.id, markCount });
      }
    }
  }

  const report = {
    batch_id: BATCH,
    register_total: reg.totals?.all || 0,
    db_active_g9: learners.length,
    matched_with_marks: matched.length,
    register_not_in_db: missingMerit.length,
    in_db_no_marks: noMarks.length,
    missingMerit,
    noMarks
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    process.exit(0);
  }

  console.log(`G9 Register vs Batch #${BATCH}`);
  console.log("=".repeat(72));
  console.log(`Register active: ${report.register_total}`);
  console.log(`DB active G9:    ${report.db_active_g9}`);
  console.log(`With marks:      ${report.matched_with_marks}`);
  console.log(`Not in DB:       ${report.register_not_in_db}`);
  console.log(`No marks:        ${report.in_db_no_marks}`);
  if (missingMerit.length) {
    console.log("\nRegister names not in DB:");
    missingMerit.forEach((m) => console.log(`  [${m.stream}] ${m.name} (${m.lin})`));
  }
  if (noMarks.length) {
    console.log("\nIn DB but no batch marks:");
    noMarks.forEach((m) => console.log(`  [${m.stream}] ${m.name} id=${m.learner_id}`));
  }
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
