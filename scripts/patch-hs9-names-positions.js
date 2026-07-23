#!/usr/bin/env node
"use strict";

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const { buildInstitutionMeritReport } = require("../src/services/institutionMeritReportService");
const { buildParsedLearnerLookup, matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { normalizeName } = require("../src/services/joelOminoPdfParser");

const JSON_PATH = path.join(__dirname, "data", "joel-omino-parsed", "headstart-g9-term2-2026-docx.json");
const BATCH_ID = 79;
const INST = 3;

async function syncAuthoritativeMeritPositions(institutionId, batchId, parsedLearners, actorUserId) {
  const { matchDbLearnerToParsed } = require("../src/services/joelOminoLearnerMatch");
  const lookup = buildParsedLearnerLookup(parsedLearners);
  const modRows = await query(
    `SELECT id, marks_json FROM exam_moderation_batches WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  );
  if (modRows[0]?.marks_json) {
    const marksJson = typeof modRows[0].marks_json === "string"
      ? JSON.parse(modRows[0].marks_json)
      : modRows[0].marks_json;
    marksJson.learners = (marksJson.learners || []).map((learner) => {
      const hit = matchDbLearnerToParsed(
        { stream: learner.stream, full_name: learner.learner_name },
        lookup
      );
      return hit?.position ? { ...learner, position: hit.position } : learner;
    });
    await query(`UPDATE exam_moderation_batches SET marks_json = ?, updated_at = NOW() WHERE id = ?`, [
      JSON.stringify(marksJson),
      modRows[0].id
    ]);
  }
  const meritRows = await query(
    `SELECT id, list_json FROM exam_merit_lists WHERE institution_id = ? AND batch_id = ? ORDER BY id DESC LIMIT 1`,
    [institutionId, batchId]
  );
  if (!meritRows.length) return;
  const listJson = typeof meritRows[0].list_json === "string"
    ? JSON.parse(meritRows[0].list_json)
    : meritRows[0].list_json;
  listJson.entries = (listJson.entries || []).map((entry) => {
    const hit = matchDbLearnerToParsed(
      { stream: entry.stream, full_name: entry.learner_name },
      lookup
    );
    if (!hit?.position) return entry;
    return {
      ...entry,
      learner_name: hit.full_name,
      position: hit.position,
      total: hit.total ?? entry.total
    };
  });
  await query(
    `UPDATE exam_merit_lists SET list_json = ?, generated_at = NOW(), generated_by = ? WHERE id = ?`,
    [JSON.stringify(listJson), actorUserId, meritRows[0].id]
  );
}

async function main() {
  const parsed = JSON.parse(fs.readFileSync(JSON_PATH, "utf8"));
  const learners = parsed.grades["9"].learners;
  const dbLearners = await query(
    `SELECT id, full_name, stream FROM learners WHERE institution_id = ? AND grade = 'Grade 9'`,
    [INST]
  );
  let namesFixed = 0;
  for (const p of learners) {
    const hit = matchParsedLearnerToDb(p, dbLearners);
    if (!hit) continue;
    const dbNorm = normalizeName(hit.full_name);
    const paperNorm = normalizeName(p.full_name);
    if (dbNorm === paperNorm) continue;
    await query(
      `UPDATE learners SET full_name = ?, first_name = ?, middle_name = ?, last_name = ? WHERE id = ?`,
      [p.full_name, p.first_name, p.middle_name, p.last_name, hit.id]
    );
    namesFixed += 1;
  }
  await syncAuthoritativeMeritPositions(INST, BATCH_ID, learners, 1);
  const report = await buildInstitutionMeritReport(query, INST, {
    batch_number: "26-27-02-HS-9-001",
    exam_type: "Head Start",
    term: "Term 2",
    academic_year: "2026/2027",
    user: { full_name: "Patch", role: "HOI" }
  });
  const sys = report.fullMeritByGrade?.[0]?.rows || [];
  const lookup = buildParsedLearnerLookup(learners);
  let mism = 0;
  for (const ref of learners) {
    let row = sys.find((r) => normalizeName(r.name) === ref.full_name && r.stream === ref.stream);
    if (!row) {
      row = sys.find((r) => {
        if (r.stream !== ref.stream) return false;
        const hit = matchDbLearnerToParsed({ stream: r.stream, full_name: r.name }, lookup);
        return hit && normalizeName(hit.full_name) === ref.full_name;
      });
    }
    if (!row || row.total !== ref.total || Number(String(row.instRank).replace(/\D/g, "")) !== ref.position) mism += 1;
  }
  const r5 = sys.filter((r) => Number(String(r.instRank).replace(/\D/g, "")) === 5);
  console.log(JSON.stringify({
    names_fixed: namesFixed,
    import_count: learners.length,
    system_count: sys.length,
    mismatch_count: mism,
    rank_5: r5.map((r) => ({ name: r.name, stream: r.stream, total: r.total, rank: r.instRank }))
  }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
