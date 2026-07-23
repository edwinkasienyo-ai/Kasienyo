#!/usr/bin/env node
"use strict";

/**
 * Joel Omino Grade 1 Violet & Orange — fix English/Kiswahili composite marks.
 * When only TOT/Jumla was entered, split evenly (70 → GRM 35 + READ 35).
 * When GRM=READ=TOT or LUG=KUS=Jumla (phantom copies), re-split 50/50 exactly.
 *
 * Usage:
 *   node scripts/fix-grade1-violet-orange-composite-joel.js
 *   node scripts/fix-grade1-violet-orange-composite-joel.js --batch 26-27-02-MT-ALL-001
 *   node scripts/fix-grade1-violet-orange-composite-joel.js --dry-run
 *   node scripts/fix-grade1-violet-orange-composite-joel.js --streams Violet,Orange
 */

require("dotenv").config();
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const cacheService = require("../src/services/cacheService");
const {
  coalesceMarksMapAliases,
  reconcileJoelCompositeMarksInMap,
  getColumnGroups
} = require("../src/services/joelOminoLearningAreaGroups");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const GRADE = "Grade 1";
const DRY_RUN = process.argv.includes("--dry-run");

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

function normStream(s) {
  return String(s || "").trim().toLowerCase();
}

function dbMarkMap(rows) {
  const m = new Map();
  (rows || []).forEach((r) => {
    const code = String(r.special_code || "").trim().toUpperCase();
    if (code === "X" || code === "Y") m.set(r.learning_area, code);
    else if (r.marks != null && r.marks !== "") m.set(r.learning_area, Number(r.marks));
  });
  return m;
}

function marksEqual(a, b) {
  if (a === "X" || a === "Y" || b === "X" || b === "Y") return a === b;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.05;
  return a === b;
}

async function resolveBatchId(batchNo) {
  const rows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [JOEL_INST, batchNo]
  ).catch(() => []);
  return Number(rows[0]?.id || 0);
}

async function resolveSessionId(institutionId, batchId) {
  const regRows = await query(
    `SELECT session_id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND session_id IS NOT NULL
     ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  ).catch(() => []);
  const sid = Number(regRows[0]?.session_id || 0);
  return sid > 0 ? sid : 1;
}

async function ensureReg(institutionId, batchId, learner, sessionId) {
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.id]
  ).catch(() => []);
  if (existing.length) return Number(existing[0].id);

  const bySession = await query(
    `SELECT id, batch_id FROM exam_candidate_registrations
     WHERE institution_id=? AND session_id=? AND learner_id=? LIMIT 1`,
    [institutionId, sessionId, learner.id]
  ).catch(() => []);
  if (bySession.length) {
    const regId = Number(bySession[0].id);
    if (!Number(bySession[0].batch_id) || Number(bySession[0].batch_id) !== batchId) {
      await query(
        `UPDATE exam_candidate_registrations
         SET batch_id=?, learner_name=?, grade=?, stream=?, status='registered', updated_at=NOW()
         WHERE id=? AND institution_id=?`,
        [batchId, learner.full_name, learner.grade, learner.stream, regId, institutionId]
      );
    }
    return regId;
  }

  const ins = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, session_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,'registered', NOW(), NOW())`,
    [
      institutionId,
      sessionId,
      batchId,
      learner.id,
      learner.full_name,
      learner.admission_number || null,
      learner.grade,
      learner.stream
    ]
  );
  return Number(ins.insertId || 0);
}

async function upsertMark(institutionId, batchId, learnerId, regId, la, marks, specialCode) {
  if (DRY_RUN) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=VALUES(special_code),
       entered_by=VALUES(entered_by), status='entered', updated_at=NOW()`,
    [
      institutionId, batchId, learnerId, regId, la,
      marks, specialCode, USER_ID, "entered",
      JSON.stringify({ grade1_composite_fix: true })
    ]
  );
}

async function deleteMark(institutionId, batchId, learnerId, la) {
  if (DRY_RUN) return;
  await query(
    `DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
    [institutionId, batchId, learnerId, la]
  );
}

function compositeLearningAreas(grade) {
  const las = new Set();
  getColumnGroups(grade).forEach((group) => {
    if (group.single) return;
    (group.components || []).forEach((comp) => {
      if (comp.entryLa) las.add(comp.entryLa);
      (comp.subjects || []).forEach((s) => las.add(s));
    });
  });
  return [...las];
}

async function main() {
  const batchNo = arg("--batch", "26-27-02-MT-ALL-001");
  const streamFilter = (arg("--streams", "Violet,Orange") || "")
    .split(",")
    .map((s) => normStream(s))
    .filter(Boolean);

  const batchId = await resolveBatchId(batchNo);
  if (!batchId) {
    console.error("Batch not found:", batchNo);
    process.exit(1);
  }
  const sessionId = await resolveSessionId(JOEL_INST, batchId);

  const learners = await query(
    `SELECT id, full_name, grade, form_name, stream, admission_number
     FROM learners
     WHERE institution_id=?
       AND (grade LIKE '%1%' OR form_name LIKE '%Grade 1%' OR form_name LIKE '%1%')`,
    [JOEL_INST]
  ).catch(() => []);

  const targets = learners.filter((l) => {
    const g = String(l.grade || l.form_name || "");
    if (!/grade\s*1|^1$/i.test(g.trim())) return false;
    return streamFilter.includes(normStream(l.stream));
  });

  console.log(`\n=== Grade 1 composite fix — ${batchNo} (#${batchId}) ===`);
  console.log(`Streams: ${streamFilter.join(", ")} | Learners: ${targets.length} | Session: ${sessionId} | DRY_RUN: ${DRY_RUN}`);

  const compositeLas = compositeLearningAreas(GRADE);
  let learnersFixed = 0;
  let writes = 0;

  for (const learner of targets) {
    const lid = Number(learner.id);
    const rows = await query(
      `SELECT learning_area, marks, special_code FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL_INST, batchId, lid]
    ).catch(() => []);

    const before = dbMarkMap(rows);
    const marksObj = {};
    before.forEach((v, la) => { marksObj[la] = v; });

    const reconciled = reconcileJoelCompositeMarksInMap(
      coalesceMarksMapAliases(marksObj, GRADE),
      GRADE
    );

    const fixes = [];
    compositeLas.forEach((la) => {
      const cur = before.get(la);
      const next = reconciled[la];
      if (next == null && cur == null) return;
      if (marksEqual(cur, next)) return;
      if (next == null && cur != null) {
        fixes.push({ la, action: "delete", from: cur, to: null });
      } else {
        fixes.push({ la, action: "upsert", from: cur == null ? "—" : cur, to: next });
      }
    });

    if (!fixes.length) continue;

    const regId = DRY_RUN ? 0 : await ensureReg(JOEL_INST, batchId, {
      id: lid,
      full_name: learner.full_name,
      admission_number: learner.admission_number,
      grade: GRADE,
      stream: learner.stream
    }, sessionId);
    if (!DRY_RUN && !regId) {
      console.warn(`  Skip ${learner.full_name}: could not create nominal registration`);
      continue;
    }

    for (const fix of fixes) {
      if (fix.action === "delete") {
        await deleteMark(JOEL_INST, batchId, lid, fix.la);
      } else if (fix.to === "X" || fix.to === "Y") {
        await upsertMark(JOEL_INST, batchId, lid, regId, fix.la, null, fix.to);
      } else {
        await upsertMark(JOEL_INST, batchId, lid, regId, fix.la, Number(fix.to), null);
      }
      writes += 1;
    }

    learnersFixed += 1;
    console.log(`\n${learner.full_name} (${learner.stream})`);
    fixes.forEach((f) => {
      console.log(`  ${f.action} ${f.la}: ${f.from} → ${f.to}`);
    });
  }

  if (!DRY_RUN && learnersFixed) {
    console.log("\n[IMIS] Rebuilding moderation + merit…");
    await wf.processModeration(query, JOEL_INST, batchId, {}, USER_ID);
    await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID);
    if (cacheService?.invalidateInstitutionCache) {
      await cacheService.invalidateInstitutionCache(JOEL_INST).catch(() => null);
    }
  }

  console.log("\n=== SUMMARY ===");
  console.log(JSON.stringify({ learners_fixed: learnersFixed, mark_writes: writes, dry_run: DRY_RUN }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
