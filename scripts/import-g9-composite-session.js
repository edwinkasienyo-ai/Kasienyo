#!/usr/bin/env node
"use strict";
/**
 * Import G9 composite marks (PP1 + PP2 = Total) for one subject / selected streams.
 * Only learners listed in the JSON are updated (photo authority).
 *
 * Usage:
 *   node scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json --dry-run
 *   node scripts/import-g9-composite-session.js --data=scripts/data/g9-english-session1-voy.json
 *   node scripts/import-g9-composite-session.js --data=... --rebuild-moderation
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { sumComponentParts } = require("../src/services/joelOminoLearningAreaGroups");
const { resolveBatchRow } = require("../src/utils/batchNumberFormat");
const { roundMarkToWhole } = require("../src/utils/markRounding");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = process.argv.includes("--dry-run");
const rebuildMod = process.argv.includes("--rebuild-moderation");
const dataArg = process.argv.find((a) => a.startsWith("--data="));
const DATA_FILE = dataArg ? path.resolve(dataArg.split("=").slice(1).join("=")) : "";

const SUBJECT_MAP = {
  english: { pp1: "English Grammar", pp2: "English Composition", tot: "English Literature", sumKeys: ["grm", "comp"] },
  kiswahili: { pp1: "Kiswahili Lugha", pp2: "Kiswahili Insha", tot: "Kiswahili Jumla", sumKeys: ["lug", "ins"] },
  integrated_science: { pp1: "Integrated Science Paper 1", pp2: "Integrated Science Paper 2", tot: "Integrated Science", sumKeys: ["pp1", "pp2"] }
};

const ALIAS_PATH = path.join(__dirname, "data", "g9-photo-name-aliases.json");
const PHOTO_ALIASES = fs.existsSync(ALIAS_PATH) ? JSON.parse(fs.readFileSync(ALIAS_PATH, "utf8")) : {};

function photoDbName(grade, stream, name) {
  const key = `${grade}|${stream}|${String(name || "").trim()}`;
  return PHOTO_ALIASES[key] || String(name || "").trim();
}

function num(v) {
  return roundMarkToWhole(v);
}

function computeTot(pp1, pp2, explicit, grade, cfg) {
  const p1 = num(pp1);
  const p2 = num(pp2);
  if (p1 == null || p2 == null) return null;
  if (p1 + p2 > 100.05) return null;
  const resolved = {};
  resolved[cfg.sumKeys[0]] = p1;
  resolved[cfg.sumKeys[1]] = p2;
  const fromSum = sumComponentParts({ sumKeys: cfg.sumKeys }, resolved, grade || "Grade 9");
  const exp = num(explicit);
  if (exp != null && Math.abs(exp - fromSum) < 0.05) return exp;
  return fromSum;
}

async function resolveBatch(batchNumber) {
  const row = await resolveBatchRow(query, JOEL, batchNumber);
  if (!row) throw new Error(`Batch not found: ${batchNumber}`);
  return row;
}

async function ensureReg(batchId, learner, grade, stream) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`,
    [JOEL, learner.id]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  if (dryRun) return 0;
  try {
    const res = await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
       VALUES (?,?,?,?,?,?,?,?,1)`,
      [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", grade, stream, "registered"]
    );
    return Number(res.insertId);
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") {
      const again = await query(`SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`, [JOEL, learner.id]);
      return Number(again[0]?.id || 0);
    }
    throw e;
  }
}

async function upsertMark(batchId, learnerId, regId, la, marks) {
  if (dryRun) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [JOEL, batchId, learnerId, regId, la, marks, USER, JSON.stringify({ source: "import-g9-composite-session" })]
  );
}

(async () => {
  if (!DATA_FILE || !fs.existsSync(DATA_FILE)) throw new Error("Provide --data=path/to/session.json");
  const spec = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  const subject = String(spec.subject || "").toLowerCase().replace(/[\s-]+/g, "_");
  const cfg = SUBJECT_MAP[subject];
  if (!cfg) throw new Error(`Unknown subject: ${spec.subject}`);
  const batchNumber = spec.batch_number || "26-27-02-ET-SEL-001";
  const grade = spec.grade || "Grade 9";
  const batch = await resolveBatch(batchNumber);
  const batchId = Number(batch.id);

  const allLearners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade=?`,
    [JOEL, grade]
  );

  const byStream = {};
  const applied = [];
  const unmatchedPhoto = [];
  const skippedInvalid = [];

  for (const row of spec.learners || []) {
    const stream = String(row.stream || "").trim();
    if (!stream) continue;
    const pp1 = num(row.pp1);
    const pp2 = num(row.pp2);
    const tot = computeTot(pp1, pp2, row.tot, grade, cfg);
    if (pp1 == null || pp2 == null || tot == null) {
      skippedInvalid.push({ stream, name: row.name, pp1: row.pp1, pp2: row.pp2, reason: "invalid or sum>100" });
      continue;
    }

    const dbName = photoDbName(grade, stream, row.name);
    const pool = allLearners.filter((l) => String(l.stream).toLowerCase() === stream.toLowerCase());
    let learner = matchParsedLearnerToDb({ full_name: dbName, stream }, pool);
    if (!learner && dbName !== row.name) {
      learner = matchParsedLearnerToDb({ full_name: row.name, stream }, pool);
    }
    if (!learner) {
      const globalMatches = [];
      for (const l of allLearners) {
        const m = matchParsedLearnerToDb({ full_name: dbName, stream: l.stream }, [l])
          || matchParsedLearnerToDb({ full_name: row.name, stream: l.stream }, [l]);
        if (m && Number(m.id) === Number(l.id)) globalMatches.push(l);
      }
      const uniq = [...new Map(globalMatches.map((l) => [l.id, l])).values()];
      if (uniq.length === 1) learner = uniq[0];
    }
    if (!learner) {
      unmatchedPhoto.push({ stream, name: row.name, pp1, pp2, tot });
      continue;
    }

    const regId = dryRun ? 0 : await ensureReg(batchId, learner, grade, stream);
    if (!dryRun) {
      await upsertMark(batchId, learner.id, regId, cfg.pp1, pp1);
      await upsertMark(batchId, learner.id, regId, cfg.pp2, pp2);
      await upsertMark(batchId, learner.id, regId, cfg.tot, tot);
    }

    const entry = {
      stream,
      name: learner.full_name,
      learner_id: learner.id,
      pp1,
      pp2,
      total: tot
    };
    applied.push(entry);
    if (!byStream[stream]) byStream[stream] = [];
    byStream[stream].push(entry);
  }

  const report = {
    session: path.basename(DATA_FILE),
    subject: spec.subject,
    batch_id: batchId,
    batch_number: batchNumber,
    dry_run: dryRun,
    applied_count: applied.length,
    unmatched_in_db: unmatchedPhoto,
    skipped_invalid: skippedInvalid,
    by_stream: Object.fromEntries(
      Object.entries(byStream).map(([st, rows]) => [st, { count: rows.length, learners: rows }])
    )
  };

  const reportPath = path.join(__dirname, "data", `g9-${subject}-session-import-report${dryRun ? "-dryrun" : ""}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log(`\n=== G9 ${spec.subject} session import (${dryRun ? "DRY-RUN" : "APPLIED"}) ===`);
  console.log(`Batch #${batchId} ${batchNumber}`);
  for (const [st, block] of Object.entries(report.by_stream)) {
    console.log(`\n--- ${st} (${block.count} learners) ---`);
    block.learners.forEach((l) => {
      console.log(`  ${l.name}: PP1=${l.pp1} PP2=${l.pp2} TOTAL=${l.total}`);
    });
  }
  if (unmatchedPhoto.length) {
    console.log(`\n*** IN PHOTO BUT NOT IN DB (${unmatchedPhoto.length}) ***`);
    unmatchedPhoto.forEach((u) => console.log(`  ${u.stream} ${u.name} PP1=${u.pp1} PP2=${u.pp2}`));
  }
  if (skippedInvalid.length) {
    console.log(`\n*** SKIPPED INVALID (${skippedInvalid.length}) ***`);
    skippedInvalid.forEach((u) => console.log(`  ${u.stream} ${u.name}: ${u.reason}`));
  }
  console.log(`\nReport: ${reportPath}`);

  if (!dryRun && rebuildMod) {
    const wf = require("../src/services/examWorkflowPipelineService");
    console.log("\nRebuilding moderation + merit...");
    await wf.processModeration(query, JOEL, batchId, {}, USER);
    await wf.generateMeritList(query, JOEL, batchId, USER);
  }
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
