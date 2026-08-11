#!/usr/bin/env node
"use strict";
/**
 * Restore Wanyama exam_marks_records from pre-incident SQL backup.
 * Usage: node scripts/restore-wanyama-marks-from-backup.js [--backup=path] [--dry-run]
 */
console.log = (...args) => console.error(...args);
require("dotenv").config();
const fs = require("fs");
const readline = require("readline");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");

const WANYAMA = 4;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const DEFAULT_BACKUP = "/var/backups/imis/iims_school_system_20260719_105111.sql";
const dryRun = process.argv.includes("--dry-run");
const backupPath = (process.argv.find((a) => a.startsWith("--backup=")) || `--backup=${DEFAULT_BACKUP}`).split("=").slice(1).join("=");

function parseInsertValues(chunk) {
  const rows = [];
  let i = 0;
  const s = String(chunk || "");
  while (i < s.length) {
    while (i < s.length && s[i] !== "(") i += 1;
    if (i >= s.length) break;
    i += 1;
    let depth = 1;
    let cur = "";
    let inStr = false;
    let esc = false;
    while (i < s.length && depth > 0) {
      const ch = s[i];
      if (inStr) {
        cur += ch;
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === "'") inStr = false;
      } else if (ch === "'") {
        inStr = true;
        cur += ch;
      } else if (ch === "(") {
        depth += 1;
        cur += ch;
      } else if (ch === ")") {
        depth -= 1;
        if (depth > 0) cur += ch;
      } else {
        cur += ch;
      }
      i += 1;
    }
    if (cur.trim()) rows.push(cur);
  }
  return rows;
}

function splitSqlFields(row) {
  const out = [];
  let cur = "";
  let inStr = false;
  let esc = false;
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (inStr) {
      cur += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === "'") inStr = false;
    } else if (ch === "'") {
      inStr = true;
      cur += ch;
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.map((v) => {
    if (v === "NULL") return null;
    if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\");
    const n = Number(v);
    return Number.isFinite(n) ? n : v;
  });
}

async function extractMarksFromBackup(path) {
  if (!fs.existsSync(path)) throw new Error(`Backup not found: ${path}`);
  const rl = readline.createInterface({ input: fs.createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  let capture = false;
  let buf = "";
  const records = [];
  for await (const line of rl) {
    if (line.includes("INSERT INTO `exam_marks_records`")) {
      capture = true;
      buf = line;
      if (line.trim().endsWith(";")) {
        const valPart = buf.split("VALUES")[1] || "";
        for (const row of parseInsertValues(valPart)) {
          const f = splitSqlFields(row);
          if (Number(f[1]) === WANYAMA) records.push(f);
        }
        capture = false;
        buf = "";
      }
      continue;
    }
    if (capture) {
      buf += line;
      if (line.trim().endsWith(";")) {
        const valPart = buf.split("VALUES")[1] || "";
        for (const row of parseInsertValues(valPart)) {
          const f = splitSqlFields(row);
          if (Number(f[1]) === WANYAMA) records.push(f);
        }
        capture = false;
        buf = "";
      }
    }
  }
  return records;
}

(async () => {
  console.log(`Reading backup: ${backupPath}`);
  const records = await extractMarksFromBackup(backupPath);
  console.log(`Found ${records.length} Wanyama mark rows in backup`);

  const byGrade = {};
  const byBatch = {};
  for (const f of records) {
    byBatch[f[2]] = (byBatch[f[2]] || 0) + 1;
  }

  const learners = await query(`SELECT id, grade FROM learners WHERE institution_id=?`, [WANYAMA]);
  const learnerGrade = new Map(learners.map((l) => [Number(l.id), l.grade]));
  for (const f of records) {
    const g = learnerGrade.get(Number(f[3])) || "Unknown";
    byGrade[g] = (byGrade[g] || 0) + 1;
  }

  if (!records.length) {
    process.stdout.write(JSON.stringify({ restored: 0, message: "No Wanyama marks in backup" }, null, 2));
    process.exit(0);
  }

  let inserted = 0;
  let skipped = 0;
  const batchIds = new Set();

  if (!dryRun) {
    for (const f of records) {
      const [
        , institutionId, batchId, learnerId, candidateRegistrationId,
        learningArea, marks, specialCode, enteredBy, status, metadataJson
      ] = f;
      batchIds.add(Number(batchId));
      const exists = await query(
        `SELECT id FROM exam_marks_records
         WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=? LIMIT 1`,
        [institutionId, batchId, learnerId, learningArea]
      );
      if (exists[0]?.id) {
        skipped += 1;
        continue;
      }
      await query(
        `INSERT INTO exam_marks_records
         (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          institutionId, batchId, learnerId,
          candidateRegistrationId || null,
          learningArea,
          marks, specialCode || null,
          enteredBy || USER_ID,
          status || "entered",
          metadataJson || JSON.stringify({ source: "backup-restore-20260719" })
        ]
      );
      inserted += 1;
    }
  }

  const moderation = [];
  if (!dryRun) {
    for (const batchId of batchIds) {
      if (!batchId) continue;
      const mod = await wf.processModeration(query, WANYAMA, batchId, { incremental: false }, USER_ID).catch((e) => ({ error: e.message }));
      await wf.generateMeritList(query, WANYAMA, batchId, USER_ID).catch(() => null);
      moderation.push({ batch_id: batchId, status: mod?.status || mod?.error || "ok" });
    }
  }

  const after = await query(
    `SELECT l.grade, COUNT(*) n FROM exam_marks_records m
     JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? GROUP BY l.grade ORDER BY l.grade`,
    [WANYAMA]
  );

  process.stdout.write(JSON.stringify({
    backup: backupPath,
    dry_run: dryRun,
    found_in_backup: records.length,
    by_batch: byBatch,
    by_grade: byGrade,
    inserted,
    skipped_existing: skipped,
    moderation,
    marks_after: after
  }, null, 2));
  process.exit(0);
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
