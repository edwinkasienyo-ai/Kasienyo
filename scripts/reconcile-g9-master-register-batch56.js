#!/usr/bin/env node
"use strict";
/**
 * Reconcile G9 learners to master register — LIN/BC authority only (no fuzzy cascade).
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const DRY = !process.argv.includes("--apply");
const REBUILD = process.argv.includes("--rebuild-moderation");
const REG_PATH = path.join(__dirname, "data", "g9-master-register-authority.json");

function norm(s) {
  return normalizeName(String(s || ""));
}

(async () => {
  const reg = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
  const learners = await query(
    `SELECT id, full_name, grade, stream, admission_number, assessment_number, birth_certificate_number, status
     FROM learners WHERE institution_id = ? AND grade = 'Grade 9' ORDER BY stream, admission_number`,
    [JOEL]
  );

  const report = { streams: {}, renamed: [], deactivated: [], merged: [], missing: [] };
  const claimedIds = new Set();

  for (const stream of ["Blue", "Orange", "Violet", "Yellow"]) {
    const register = reg.streams[stream] || [];
    const regByLin = Object.fromEntries(register.filter((e) => e.lin).map((e) => [e.lin, e]));
    const regByBc = Object.fromEntries(register.filter((e) => e.bc).map((e) => [e.bc, e]));
    const regLinSet = new Set(register.map((e) => e.lin).filter(Boolean));

    const dbActive = learners.filter((l) => String(l.stream).toLowerCase() === stream.toLowerCase() && l.status === "Active");
    const streamReport = { register: register.length, matched: 0, renamed: [], extras: [], missing: [] };

    for (const entry of register) {
      let match = null;
      if (entry.bc) {
        match = dbActive.find((l) => !claimedIds.has(l.id) && l.birth_certificate_number === entry.bc);
      }
      if (!match && entry.lin) {
        match = dbActive.find((l) => !claimedIds.has(l.id) && l.admission_number === entry.lin);
      }
      if (!match) {
        match = dbActive.find((l) => !claimedIds.has(l.id) && norm(l.full_name) === norm(entry.name));
      }
      if (!match) {
        streamReport.missing.push({ name: entry.name, lin: entry.lin, bc: entry.bc });
        report.missing.push({ stream, ...entry });
        continue;
      }
      claimedIds.add(match.id);
      streamReport.matched += 1;
      if (norm(match.full_name) !== norm(entry.name)) {
        streamReport.renamed.push({ id: match.id, lin: entry.lin, from: match.full_name, to: entry.name });
        report.renamed.push({ stream, id: match.id, from: match.full_name, to: entry.name });
        if (!DRY) await query(`UPDATE learners SET full_name = ?, updated_at = NOW() WHERE id = ?`, [entry.name, match.id]);
      }
    }

    for (const l of dbActive) {
      if (claimedIds.has(l.id)) continue;
      const onRegister = regLinSet.has(l.admission_number);
      streamReport.extras.push({ id: l.id, name: l.full_name, lin: l.admission_number, onRegister });
      if (!DRY) {
        await query(`UPDATE learners SET status = 'Inactive', updated_at = NOW() WHERE id = ?`, [l.id]);
        report.deactivated.push({ stream, id: l.id, name: l.full_name, lin: l.admission_number });
      }
    }

    report.streams[stream] = streamReport;
    console.log(`\n=== ${stream.toUpperCase()} ===`);
    console.log(`Register: ${streamReport.register} | Matched: ${streamReport.matched} | Renamed: ${streamReport.renamed.length} | Extras: ${streamReport.extras.length} | Missing: ${streamReport.missing.length}`);
    streamReport.renamed.forEach((r) => console.log(`  RENAME [${r.lin}]: "${r.from}" → "${r.to}"`));
    streamReport.extras.forEach((e) => console.log(`  EXTRA: ${e.name} (${e.lin})`));
    streamReport.missing.forEach((m) => console.log(`  MISSING: ${m.name} (${m.lin})`));
  }

  const dupes = learners.filter((l) => l.status === "Active" && /JOC\/G9\//i.test(String(l.admission_number || l.birth_certificate_number || "")));
  for (const dupe of dupes) {
    const pool = learners.filter((l) => l.status === "Active" && l.id !== dupe.id && l.stream === dupe.stream && !/JOC\/G9\//i.test(String(l.admission_number || "")));
    const target = matchParsedLearnerToDb({ full_name: dupe.full_name, grade: dupe.grade, stream: dupe.stream }, pool);
    if (!target) continue;
    const marks = await query(`SELECT learning_area, marks FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`, [JOEL, BATCH, dupe.id]);
    for (const m of marks) {
      if (!DRY) {
        await query(
          `INSERT INTO exam_marks_records (institution_id, batch_id, learner_id, learning_area, marks, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, NOW(), NOW())
           ON DUPLICATE KEY UPDATE marks = IF(marks IS NULL OR marks = 0, VALUES(marks), marks), updated_at = NOW()`,
          [JOEL, BATCH, target.id, m.learning_area, m.marks]
        );
      }
    }
    if (!DRY) await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=?`, [dupe.id]);
    report.merged.push({ from: dupe.full_name, to: target.full_name, marks: marks.length });
    console.log(`MERGE: ${dupe.full_name} → ${target.full_name}`);
  }

  const outPath = path.join(__dirname, "data", `g9-register-reconcile-${new Date().toISOString().slice(0, 10)}.json`);
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`\n${DRY ? "DRY-RUN" : "APPLIED"} — Renamed: ${report.renamed.length} | Deactivated: ${report.deactivated.length} | Merged: ${report.merged.length}`);

  if (REBUILD && !DRY) {
    require("child_process").execSync("node scripts/vps-g9-process-moderation-batch56.js", { stdio: "inherit" });
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
