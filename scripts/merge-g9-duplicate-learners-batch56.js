#!/usr/bin/env node
"use strict";
/** Merge marks from auto-created JOC/G9/* duplicate learners onto canonical register names. */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const DRY = process.argv.includes("--dry-run");

function loadSheetAliases() {
  const src = fs.readFileSync(path.join(__dirname, "import-joel-handwritten-marks-batch83.js"), "utf8");
  const m = src.match(/const SHEET_DB_ALIASES = (\{[\s\S]*?\n\});/);
  if (!m) throw new Error("SHEET_DB_ALIASES not found in import script");
  return Function(`"use strict"; return (${m[1]});`)();
}

const SHEET_DB_ALIASES = loadSheetAliases();

function aliasKey(grade, stream, name) {
  return `${grade}|${stream}|${normalizeName(name)}`;
}

function resolveSheetName(name, grade, stream) {
  return SHEET_DB_ALIASES[aliasKey(grade, stream, name)] || name;
}

function tokens(name) {
  return normalizeName(name).split(/\s+/).filter((t) => t.length > 1);
}

function scoreNameMatch(want, cand) {
  const a = tokens(want);
  const b = tokens(cand);
  if (!a.length || !b.length) return 0;
  if (normalizeName(want) === normalizeName(cand)) return 1;
  const set = new Set(a);
  let shared = 0;
  b.forEach((t) => { if (set.has(t)) shared += 1; });
  let score = shared / Math.max(a.length, b.length);
  if (a[a.length - 1] === b[b.length - 1]) score += 0.15;
  if (a[0] === b[0]) score += 0.1;
  return Math.min(1, score);
}

(async () => {
  const dupes = await query(
    `SELECT id, full_name, grade, stream, admission_number
     FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'
       AND admission_number LIKE 'JOC/G9/%'
     ORDER BY stream, full_name`,
    [JOEL]
  );
  console.log(`[merge-dupes] Found ${dupes.length} auto-created G9 learners (${DRY ? "DRY-RUN" : "APPLY"})`);

  const canonical = await query(
    `SELECT id, full_name, grade, stream, admission_number
     FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'
       AND admission_number NOT LIKE 'JOC/G9/%'`,
    [JOEL]
  );

  let merged = 0;
  let deactivated = 0;
  let skipped = 0;

  for (const dupe of dupes) {
    const resolved = resolveSheetName(dupe.full_name, dupe.grade, dupe.stream);
    const pool = canonical.filter((c) => String(c.stream).toLowerCase() === String(dupe.stream).toLowerCase());
    let target = matchParsedLearnerToDb(
      { full_name: resolved, grade: dupe.grade, stream: dupe.stream },
      pool
    );
    if (!target && resolved !== dupe.full_name) {
      target = matchParsedLearnerToDb(
        { full_name: dupe.full_name, grade: dupe.grade, stream: dupe.stream },
        pool
      );
    }
    if (!target) {
      let best = null;
      let bestScore = 0;
      const wantLast = tokens(resolved).slice(-1)[0] || tokens(dupe.full_name).slice(-1)[0];
      for (const c of pool) {
        const candLast = tokens(c.full_name).slice(-1)[0];
        if (wantLast && candLast && wantLast !== candLast) continue;
        let s = Math.max(
          scoreNameMatch(resolved, c.full_name),
          scoreNameMatch(dupe.full_name, c.full_name)
        );
        if (normalizeName(resolved) === normalizeName(c.full_name)) s = 1;
        if (s > bestScore) { bestScore = s; best = c; }
      }
      if (best && bestScore >= 0.65) target = best;
    }
    if (!target || target.id === dupe.id) {
      skipped += 1;
      console.log(`  SKIP no target: ${dupe.stream} ${dupe.full_name} (${dupe.admission_number})`);
      continue;
    }

    const marks = await query(
      `SELECT id, learning_area, marks FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL, BATCH, dupe.id]
    );
    if (!marks.length) {
      if (!DRY) {
        await query(`UPDATE learners SET status='Inactive' WHERE id=? AND institution_id=?`, [dupe.id, JOEL]);
      }
      deactivated += 1;
      continue;
    }

    console.log(`  ${dupe.full_name} (#${dupe.id}) -> ${target.full_name} (#${target.id}) [${marks.length} marks]`);
    if (!DRY) {
      const regRows = await query(
        `SELECT id FROM exam_candidate_registrations
         WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
        [JOEL, BATCH, target.id]
      );
      let regId = regRows[0]?.id;
      if (!regId) {
        const ins = await query(
          `INSERT INTO exam_candidate_registrations
           (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
           VALUES (?,?,?,?,?,?,?,?,1)`,
          [JOEL, BATCH, target.id, target.full_name, target.admission_number || "", dupe.grade, dupe.stream, "registered"]
        );
        regId = ins.insertId;
      }
      for (const m of marks) {
        await query(
          `INSERT INTO exam_marks_records
           (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status)
           VALUES (?,?,?,?,?,?,NULL,1,'entered')
           ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
          [JOEL, BATCH, target.id, regId, m.learning_area, m.marks]
        );
      }
      await query(`DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`, [JOEL, BATCH, dupe.id]);
      await query(`UPDATE learners SET status='Inactive' WHERE id=? AND institution_id=?`, [dupe.id, JOEL]);
    }
    merged += marks.length;
    deactivated += 1;
  }

  console.log(`\n[merge-dupes] Marks merged: ${merged}, dupes deactivated: ${deactivated}, skipped: ${skipped}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
