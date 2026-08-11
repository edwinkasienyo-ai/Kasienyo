#!/usr/bin/env node
"use strict";
/**
 * Conclusive G9 duplicate cleanup for Joel Omino batch #56.
 * Merges duplicates per stream, transfers marks, then Inactivates dupes.
 * Usage: node scripts/dedupe-g9-batch56-complete.js [--dry-run]
 */
require("dotenv").config();
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const DRY = process.argv.includes("--dry-run");

function tokens(name) {
  return normalizeName(name).split(/\s+/).filter((t) => t.length > 1);
}

function nameScore(a, b) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.length || !tb.length) return 0;
  if (normalizeName(a) === normalizeName(b)) return 1;
  const set = new Set(ta);
  let shared = 0;
  tb.forEach((t) => { if (set.has(t)) shared += 1; });
  let s = shared / Math.max(ta.length, tb.length);
  if (ta[0] === tb[0]) s += 0.1;
  if (ta[ta.length - 1] === tb[tb.length - 1]) s += 0.15;
  return Math.min(1, s);
}

function pickCanonical(list) {
  return list.slice().sort((a, b) => {
    const aJoc = /JOC\/G9\//i.test(String(a.admission_number || "")) ? 1 : 0;
    const bJoc = /JOC\/G9\//i.test(String(b.admission_number || "")) ? 1 : 0;
    if (aJoc !== bJoc) return aJoc - bJoc;
    const aImp = /LIN-2188/i.test(String(a.admission_number || "")) ? 1 : 0;
    const bImp = /LIN-2188/i.test(String(b.admission_number || "")) ? 1 : 0;
    if (aImp !== bImp) return aImp - bImp;
    const aLin = /^LIN-\d/i.test(String(a.admission_number || "")) && !/2188/.test(String(a.admission_number || "")) ? 0 : 1;
    const bLin = /^LIN-\d/i.test(String(b.admission_number || "")) && !/2188/.test(String(b.admission_number || "")) ? 0 : 1;
    if (aLin !== bLin) return aLin - bLin;
    return Number(a.id) - Number(b.id);
  })[0];
}

async function markCount(learnerId) {
  const r = await query(
    `SELECT COUNT(*) n FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [JOEL, BATCH, learnerId]
  );
  return Number(r[0]?.n || 0);
}

async function ensureReg(target, stream) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [JOEL, BATCH, target.id]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  if (DRY) return 0;
  const ins = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [JOEL, BATCH, target.id, target.full_name, target.admission_number || "", "Grade 9", stream || target.stream, "registered"]
  );
  return Number(ins.insertId);
}

async function transferMarks(fromId, toId, regId) {
  const marks = await query(
    `SELECT learning_area, marks FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
    [JOEL, BATCH, fromId]
  );
  let n = 0;
  for (const m of marks) {
    if (DRY) { n += 1; continue; }
    const ex = await query(
      `SELECT marks FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
      [JOEL, BATCH, toId, m.learning_area]
    );
    if (ex[0]?.marks != null) continue;
    await query(
      `INSERT INTO exam_marks_records
       (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status)
       VALUES (?,?,?,?,?,?,1,'entered')
       ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW()`,
      [JOEL, BATCH, toId, regId, m.learning_area, m.marks]
    );
    n += 1;
  }
  if (!DRY && marks.length) {
    await query(`DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`, [JOEL, BATCH, fromId]);
  }
  return n;
}

async function inactivate(id) {
  if (DRY) return;
  await query(`UPDATE learners SET status='Inactive', updated_at=NOW() WHERE id=? AND institution_id=?`, [id, JOEL]);
}

(async () => {
  console.log(`[dedupe-g9] batch #${BATCH} ${DRY ? "DRY-RUN" : "APPLY"}`);
  const rows = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active' ORDER BY stream, full_name, id`,
    [JOEL]
  );
  console.log(`Active G9 before: ${rows.length}`);

  let removed = 0;
  let marksMoved = 0;

  // 1. Exact normalized name duplicates within stream
  const exactGroups = new Map();
  for (const r of rows) {
    const k = `${r.stream}|${normalizeName(r.full_name)}`;
    if (!exactGroups.has(k)) exactGroups.set(k, []);
    exactGroups.get(k).push(r);
  }
  for (const [, list] of exactGroups) {
    if (list.length < 2) continue;
    const canon = pickCanonical(list);
    for (const dupe of list) {
      if (dupe.id === canon.id) continue;
      console.log(`  EXACT ${dupe.full_name} (#${dupe.id}) → ${canon.full_name} (#${canon.id})`);
      const regId = await ensureReg(canon, dupe.stream);
      marksMoved += await transferMarks(dupe.id, canon.id, regId);
      await inactivate(dupe.id);
      removed += 1;
    }
  }

  // Refresh active list
  let active = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'`,
    [JOEL]
  );

  // 2. Spurious LIN-2188xx with zero marks (import ghosts)
  for (const r of active) {
    if (!/LIN-2188/i.test(String(r.admission_number || ""))) continue;
    const mc = await markCount(r.id);
    if (mc > 0) continue;
    console.log(`  GHOST (no marks) ${r.full_name} (#${r.id}) ${r.admission_number}`);
    await inactivate(r.id);
    removed += 1;
  }

  active = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND grade='Grade 9' AND status='Active'`,
    [JOEL]
  );

  // 3. Fuzzy duplicates: same stream, last name match, score >= 0.75
  const byStream = {};
  for (const r of active) {
    if (!byStream[r.stream]) byStream[r.stream] = [];
    byStream[r.stream].push(r);
  }
  const mergedIds = new Set();
  for (const stream of Object.keys(byStream)) {
    const pool = byStream[stream].filter((r) => !mergedIds.has(r.id));
    for (let i = 0; i < pool.length; i += 1) {
      if (mergedIds.has(pool[i].id)) continue;
      const group = [pool[i]];
      for (let j = i + 1; j < pool.length; j += 1) {
        if (mergedIds.has(pool[j].id)) continue;
        if (nameScore(pool[i].full_name, pool[j].full_name) >= 0.75) group.push(pool[j]);
      }
      if (group.length < 2) continue;
      const canon = pickCanonical(group);
      for (const dupe of group) {
        if (dupe.id === canon.id || mergedIds.has(dupe.id)) continue;
        console.log(`  FUZZY ${dupe.full_name} (#${dupe.id}) → ${canon.full_name} (#${canon.id})`);
        const regId = await ensureReg(canon, stream);
        marksMoved += await transferMarks(dupe.id, canon.id, regId);
        await inactivate(dupe.id);
        mergedIds.add(dupe.id);
        removed += 1;
      }
    }
  }

  const after = await query(
    `SELECT stream, COUNT(*) n FROM learners WHERE institution_id=? AND grade='Grade 9' AND status='Active' GROUP BY stream`,
    [JOEL]
  );
  const marksAfter = await query(
    `SELECT l.stream, COUNT(DISTINCT l.id) n FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND l.status='Active' GROUP BY l.stream`,
    [JOEL, BATCH]
  );
  console.log(`\n[dedupe-g9] Removed ${removed} duplicate(s), mark rows transferred: ${marksMoved}`);
  console.log("Active by stream:", after);
  console.log("With marks batch56:", marksAfter);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
