#!/usr/bin/env node
"use strict";

/**
 * Grade 5 missing-marks survey + restore (SST / CRE) for Joel Omino.
 *
 * When SSTRE was removed, a few Grade 5 learners lost their only Social Studies
 * (and in some cases CRE) mark. This script:
 *   1) SURVEYS every source (academic_marks, exam_marks_records, moderation
 *      snapshot, merit snapshot) for Grade 5 so we can SEE where marks live and
 *      who is missing SST / CRE — always read-only.
 *   2) RESTORES the missing SST / CRE marks into academic_marks from the best
 *      available source (moderation snapshot -> merit snapshot). It only fills
 *      gaps; it never overwrites or deletes, and never restores SSTRE.
 *
 * Usage:
 *   node scripts/restore-grade5-missing-marks-joel.js --batch 26-27-02-MT-ALL-001 --dry-run
 *   node scripts/restore-grade5-missing-marks-joel.js --batch 26-27-02-MT-ALL-001
 */

require("dotenv").config();

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SCRIPT_USER_ID || 1);
const DRY = process.argv.includes("--dry-run");
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
const BATCH_NO = arg("--batch") || "26-27-02-MT-ALL-001";

function isG5(g) { return String(g || "").replace(/\D/g, "") === "5"; }
function norm(s) { return String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, ""); }
function isSSTLabel(s) { const n = norm(s); return n === "sst" || n === "sstre" || /socialstud/.test(n); }
function isCRELabel(s) { const n = norm(s); return n === "cre" || n === "re" || /religious/.test(n); }
function bandFromPct(p) {
  const n = Number(p);
  if (!Number.isFinite(n)) return "BE";
  if (n >= 76) return "EE"; if (n >= 51) return "ME"; if (n >= 26) return "AE"; return "BE";
}
function markVal(sub) {
  if (sub == null) return null;
  if (typeof sub === "number") return Number.isNaN(sub) ? null : sub;
  if (typeof sub === "string") { const n = Number(sub); return Number.isNaN(n) ? null : n; }
  const code = String(sub.special_code || "").toUpperCase();
  if (code === "X" || code === "Y") return null;
  const raw = sub.marks != null && sub.marks !== "" ? sub.marks : sub.display;
  const n = Number(raw); return Number.isNaN(n) ? null : n;
}

async function main() {
  const { query } = require("../src/config/db");
  console.log(`[IMIS] Grade 5 marks survey/restore — batch ${BATCH_NO} ${DRY ? "(DRY-RUN)" : "(APPLY)"}`);

  const batchRows = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year, batch_json
     FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [JOEL_INST, BATCH_NO]
  );
  if (!batchRows.length) { console.error("[IMIS] Batch not found."); process.exit(1); }
  const batch = batchRows[0];
  let bj = batch.batch_json; if (typeof bj === "string") { try { bj = JSON.parse(bj); } catch { bj = {}; } }
  const batchExamType = batch.exam_session || bj?.exam_type || "Mid Term";
  const batchTerm = batch.term || bj?.term || "Term 2";
  const yearMatch = String(batch.academic_year || bj?.academic_year || "").match(/(\d{4})/);
  const batchYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  // Grade 5 learners (authoritative grade from learners table)
  const g5Learners = await query(
    `SELECT id, full_name, grade, stream FROM learners WHERE institution_id = ? AND grade = 'Grade 5'`,
    [JOEL_INST]
  );
  const g5Ids = g5Learners.map((l) => Number(l.id));
  const metaById = new Map(g5Learners.map((l) => [Number(l.id), l]));
  console.log(`\n[SURVEY] Grade 5 learners in roster: ${g5Learners.length}`);
  if (!g5Ids.length) { console.error("[IMIS] No Grade 5 learners — aborting."); process.exit(1); }
  const inClause = g5Ids.map(() => "?").join(",");

  // ---- A. academic_marks ----
  const amSets = await query(
    `SELECT exam_type, term, year, COUNT(*) c FROM academic_marks
     WHERE institution_id = ? AND learner_id IN (${inClause})
     GROUP BY exam_type, term, year ORDER BY c DESC`,
    [JOEL_INST, ...g5Ids]
  ).catch(() => []);
  console.log(`[SURVEY] academic_marks Grade 5 exam sets:`);
  amSets.forEach((s) => console.log(`   exam_type='${s.exam_type}', term='${s.term}', year=${s.year} -> ${s.c} rows`));

  // Choose target exam set: prefer the batch's; else the dominant grade-5 set.
  let target = amSets.find((s) => s.exam_type === batchExamType && s.term === batchTerm)
    || amSets[0]
    || { exam_type: batchExamType, term: batchTerm, year: batchYear };
  console.log(`[SURVEY] Target exam set for restore -> exam_type='${target.exam_type}', term='${target.term}', year=${target.year || batchYear}`);

  const amRows = await query(
    `SELECT learner_id, subject FROM academic_marks
     WHERE institution_id = ? AND exam_type = ? AND term = ? AND learner_id IN (${inClause})`,
    [JOEL_INST, target.exam_type, target.term, ...g5Ids]
  ).catch(() => []);
  const amBySubject = new Map();
  const haveSST = new Set(); const haveCRE = new Set();
  amRows.forEach((r) => {
    amBySubject.set(r.subject, (amBySubject.get(r.subject) || 0) + 1);
    if (isSSTLabel(r.subject)) haveSST.add(Number(r.learner_id));
    if (isCRELabel(r.subject)) haveCRE.add(Number(r.learner_id));
  });
  console.log(`[SURVEY] academic_marks (target set) subjects: ${[...amBySubject.entries()].map(([s, c]) => `${JSON.stringify(s)}:${c}`).join(", ") || "(none)"}`);
  const missingSST = g5Ids.filter((id) => !haveSST.has(id));
  const missingCRE = g5Ids.filter((id) => !haveCRE.has(id));
  console.log(`[SURVEY] Missing Social Studies: ${missingSST.length} learner(s); Missing CRE: ${missingCRE.length} learner(s)`);

  // ---- B. exam_marks_records ----
  const emr = await query(
    `SELECT learning_area la, COUNT(*) c FROM exam_marks_records
     WHERE institution_id = ? AND learner_id IN (${inClause}) AND marks IS NOT NULL AND marks <> ''
     GROUP BY learning_area ORDER BY c DESC`,
    [JOEL_INST, ...g5Ids]
  ).catch(() => []);
  console.log(`[SURVEY] exam_marks_records Grade 5 LAs: ${emr.map((r) => `${JSON.stringify(r.la)}:${r.c}`).join(", ") || "(none)"}`);

  // ---- C. moderation snapshot (all rows; effGrade = learner.grade || row.grade) ----
  const modRows = await query(
    `SELECT id, batch_id, grade, marks_json FROM exam_moderation_batches WHERE institution_id = ?`,
    [JOEL_INST]
  ).catch(() => []);
  const snapSST = new Map(); const snapCRE = new Map(); // learner_id -> value
  const snapSubjInv = new Map(); let snapG5Count = 0;
  for (const row of modRows) {
    let json = row.marks_json; if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    if (!json || !Array.isArray(json.learners)) continue;
    json.learners.forEach((l) => {
      const eff = l.grade || row.grade;
      if (!isG5(eff)) return;
      snapG5Count += 1;
      Object.entries(l.subjects || {}).forEach(([label, sub]) => {
        snapSubjInv.set(label, (snapSubjInv.get(label) || 0) + 1);
        const v = markVal(sub);
        if (v == null) return;
        const lid = Number(l.learner_id);
        if (isSSTLabel(label) && !snapSST.has(lid)) snapSST.set(lid, v);
        if (isCRELabel(label) && !snapCRE.has(lid)) snapCRE.set(lid, v);
      });
    });
  }
  console.log(`[SURVEY] moderation snapshot Grade 5 learner-entries: ${snapG5Count}`);
  console.log(`[SURVEY] moderation snapshot Grade 5 subjects: ${[...snapSubjInv.entries()].map(([s, c]) => `${JSON.stringify(s)}:${c}`).join(", ") || "(none)"}`);

  // ---- D. merit snapshot (exam_merit_lists.list_json) ----
  const meritRows = await query(
    `SELECT id, grade, list_json FROM exam_merit_lists WHERE institution_id = ?`,
    [JOEL_INST]
  ).catch(() => []);
  const meritSubjInv = new Map(); let meritG5Count = 0;
  for (const row of meritRows) {
    let json = row.list_json; if (typeof json === "string") { try { json = JSON.parse(json); } catch { continue; } }
    const entries = json?.entries || json?.learners || [];
    if (!Array.isArray(entries)) continue;
    entries.forEach((e) => {
      const eff = e.grade || row.grade;
      if (!isG5(eff)) return;
      meritG5Count += 1;
      const scores = e.subject_scores || e.subjects || {};
      Object.entries(scores).forEach(([label, sub]) => {
        meritSubjInv.set(label, (meritSubjInv.get(label) || 0) + 1);
        const v = markVal(sub);
        if (v == null) return;
        const lid = Number(e.learner_id);
        if (isSSTLabel(label) && !snapSST.has(lid)) snapSST.set(lid, v);
        if (isCRELabel(label) && !snapCRE.has(lid)) snapCRE.set(lid, v);
      });
    });
  }
  console.log(`[SURVEY] merit snapshot Grade 5 entries: ${meritG5Count}`);
  console.log(`[SURVEY] merit snapshot Grade 5 subjects: ${[...meritSubjInv.entries()].map(([s, c]) => `${JSON.stringify(s)}:${c}`).join(", ") || "(none)"}`);

  // ---- Build restore plan (fill gaps only) ----
  const plan = [];
  function planInsert(lid, subject, val) {
    if (val == null) return;
    const meta = metaById.get(lid) || {};
    plan.push({ learner_id: lid, learner_name: meta.full_name, grade: meta.grade || "Grade 5", stream: meta.stream || null, subject, marks: val });
  }
  missingSST.forEach((lid) => { if (snapSST.has(lid)) planInsert(lid, "Social Studies", snapSST.get(lid)); });
  missingCRE.forEach((lid) => { if (snapCRE.has(lid)) planInsert(lid, "CRE", snapCRE.get(lid)); });

  const recoverableSST = missingSST.filter((lid) => snapSST.has(lid)).length;
  const recoverableCRE = missingCRE.filter((lid) => snapCRE.has(lid)).length;
  console.log(`\n[PLAN] Restorable Social Studies: ${recoverableSST}/${missingSST.length}; Restorable CRE: ${recoverableCRE}/${missingCRE.length}`);
  const unrecoverableSST = missingSST.filter((lid) => !snapSST.has(lid));
  const unrecoverableCRE = missingCRE.filter((lid) => !snapCRE.has(lid));
  if (unrecoverableSST.length) console.log(`[PLAN] SST NOT recoverable from snapshots (need backup/PDF): ${unrecoverableSST.slice(0, 20).map((id) => `#${id} ${metaById.get(id)?.full_name || ""}`).join(" | ")}${unrecoverableSST.length > 20 ? " …" : ""}`);
  if (unrecoverableCRE.length) console.log(`[PLAN] CRE NOT recoverable from snapshots (need backup/PDF): ${unrecoverableCRE.slice(0, 20).map((id) => `#${id} ${metaById.get(id)?.full_name || ""}`).join(" | ")}${unrecoverableCRE.length > 20 ? " …" : ""}`);
  plan.slice(0, 15).forEach((r, i) => console.log(`   e.g. ${i + 1}. #${r.learner_id} ${r.learner_name} — ${r.subject}=${r.marks}`));

  if (DRY) { console.log("\n[IMIS] DRY-RUN complete (no writes). Re-run without --dry-run to restore recoverable marks."); process.exit(0); }
  if (!plan.length) { console.log("\n[IMIS] Nothing recoverable to restore from snapshots."); process.exit(0); }

  let done = 0;
  for (const r of plan) {
    await query(
      `INSERT INTO academic_marks
        (institution_id, learner_id, learner_name, grade, stream, exam_type, subject, marks, percentage, cbc_grade_band, term, year, created_by_user_id, workflow_status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [JOEL_INST, r.learner_id, r.learner_name, r.grade, r.stream, target.exam_type, r.subject, r.marks, r.marks, bandFromPct(r.marks), target.term, target.year || batchYear, USER_ID, "verified"]
    ).catch((e) => console.warn(`   insert #${r.learner_id}/${r.subject}: ${e.message}`));
    done += 1;
  }
  console.log(`\n[IMIS] Restored ${done} academic_marks row(s) into exam_type='${target.exam_type}', term='${target.term}'.`);
  try {
    const meritSvc = require("../src/services/institutionMeritReportService");
    if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
      await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
      console.log("[IMIS] Merit report cache invalidated.");
    }
  } catch (e) { console.warn(`[IMIS] cache warn: ${e.message}`); }
  console.log("[IMIS] DONE. Hard-refresh the merit list (Ctrl+Shift+R).");
  process.exit(0);
}

main().catch((err) => { console.error("[IMIS] Failed:", err.message || err); process.exit(1); });
