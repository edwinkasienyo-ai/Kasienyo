#!/usr/bin/env node
"use strict";
/**
 * Grade 9 Integrated Science PP1/PP2 audit — Orange, Yellow, Violet only (photo streams).
 * Source: g9-integrated-science-session1-voy.json + wave11 int_sci paper splits.
 * Updates DB batch #56 + g9-zonal-pdf-authority.json. Does NOT touch Blue or other subjects.
 *
 * Usage:
 *   node scripts/fix-g9-intsci-photo-audit-batch56.js --dry-run
 *   node scripts/fix-g9-intsci-photo-audit-batch56.js --apply
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { roundMarkToWhole } = require("../src/utils/markRounding");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = !process.argv.includes("--apply");
const PHOTO_STREAMS = new Set(["Orange", "Yellow", "Violet"]);

const DATA = path.join(__dirname, "data");
const SESSION_JSON = path.join(DATA, "g9-integrated-science-session1-voy.json");
const BATCH1_JSON = path.join(DATA, "joel-handwritten-marks-batch83-wave11-batch1-intsci-kis.json");
const REG_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");
const ZONAL_PATHS = [
  path.join(__dirname, "..", "public", "data", "g9-zonal-pdf-authority.json"),
  path.join(DATA, "g9-zonal-pdf-authority.json")
];
const OUT_REPORT = path.join(DATA, "g9-intsci-photo-audit-report.json");

const PP1_LA = "Integrated Science Paper 1";
const PP2_LA = "Integrated Science Paper 2";
const TOT_LA = "Integrated Science";

function norm(s) {
  return normalizeName(s);
}

function num(v) {
  if (v == null || v === "" || v === "-") return null;
  const n = roundMarkToWhole(v);
  if (n == null || n < 0 || n > 100) return null;
  return n;
}

function loadRegister() {
  const reg = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
  const out = [];
  for (const stream of PHOTO_STREAMS) {
    for (const e of reg.streams[stream] || []) out.push(e);
  }
  return out;
}

function loadPhotoIntSci() {
  /** stream|name → { stream, name, pp1, pp2, tot } */
  const map = new Map();

  if (fs.existsSync(SESSION_JSON)) {
    const session = JSON.parse(fs.readFileSync(SESSION_JSON, "utf8"));
    for (const l of session.learners || []) {
      if (!PHOTO_STREAMS.has(l.stream)) continue;
      const pp1 = num(l.pp1);
      const pp2 = num(l.pp2);
      if (pp1 == null || pp2 == null) continue;
      const tot = num(l.tot) ?? pp1 + pp2;
      if (tot > 100) continue;
      map.set(`${l.stream}|${norm(l.name)}`, { stream: l.stream, name: l.name, pp1, pp2, tot, source: "session1-voy" });
    }
  }

  if (fs.existsSync(BATCH1_JSON)) {
    const batch1 = JSON.parse(fs.readFileSync(BATCH1_JSON, "utf8"));
    for (const sec of batch1.sections || []) {
      if (sec.grade !== "Grade 9" || !PHOTO_STREAMS.has(sec.stream)) continue;
      const sub = String(sec.subject || "").toLowerCase();
      if (sub !== "int_sci" && sub !== "integrated_science") continue;
      const paper = String(sec.paper || "").toLowerCase();
      if (paper !== "pp1" && paper !== "pp2") continue;
      for (const row of sec.learners || []) {
        const mark = num(row.mark);
        if (mark == null) continue;
        const key = `${sec.stream}|${norm(row.name)}`;
        const prev = map.get(key) || { stream: sec.stream, name: row.name, source: "wave11-batch1" };
        prev[paper] = mark;
        if (prev.pp1 != null && prev.pp2 != null) {
          prev.tot = prev.pp1 + prev.pp2;
          if (prev.tot > 100) continue;
        }
        prev.source = "wave11-batch1";
        map.set(key, prev);
      }
    }
  }

  return map;
}

const PHOTO_NAME_ALIASES = {
  "STANLEY DAIRUS": "Stanley Dirus"
};

function findPhotoRow(photoMap, stream, dbName, pool) {
  const nk = norm(dbName);
  const aliasPhoto = PHOTO_NAME_ALIASES[nk];
  if (aliasPhoto) {
    const aliasKey = `${stream}|${norm(aliasPhoto)}`;
    const aliasHit = photoMap.get(aliasKey);
    if (aliasHit?.pp1 != null && aliasHit?.pp2 != null) return aliasHit;
  }
  let hit = photoMap.get(`${stream}|${nk}`);
  if (hit?.pp1 != null && hit?.pp2 != null) return hit;

  const regLast = nk.split(" ").pop();
  const candidates = [];
  for (const [key, row] of photoMap.entries()) {
    if (!key.startsWith(`${stream}|`)) continue;
    if (row.pp1 == null || row.pp2 == null) continue;
    if (norm(row.name) === nk) return row;
    const m = matchParsedLearnerToDb({ full_name: row.name, stream }, pool);
    if (m && norm(m.full_name) === nk) candidates.push(row);
  }
  const lastMatch = candidates.filter((r) => norm(r.name).split(" ").pop() === regLast);
  return lastMatch[0] || candidates[0] || null;
}

function patchZonal(zonal, zonalName, pp1, pp2, tot) {
  let patched = false;
  const entry = zonal.byName?.[zonalName];
  if (entry?.marks) {
    entry.marks.is1 = pp1;
    entry.marks.is2 = pp2;
    entry.marks.isTot = tot;
    patched = true;
  }
  const idx = (zonal.learners || []).findIndex((l) => norm(l.name) === norm(zonalName));
  if (idx >= 0 && zonal.learners[idx].marks) {
    zonal.learners[idx].marks.is1 = pp1;
    zonal.learners[idx].marks.is2 = pp2;
    zonal.learners[idx].marks.isTot = tot;
    patched = true;
  }
  return patched;
}

async function upsertMark(learnerId, regId, la, marks) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [JOEL, BATCH, learnerId, regId, la, marks, USER_ID,
      JSON.stringify({ source: "g9-intsci-photo-audit-batch56", at: new Date().toISOString() })]
  );
}

async function ensureReg(learner) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, learner.id]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [JOEL, BATCH, learner.id, learner.full_name, learner.admission_number || "", "Grade 9", learner.stream, "registered"]
  );
  return Number(res.insertId);
}

(async () => {
  console.log(`[g9-intsci-audit] ${dryRun ? "DRY-RUN" : "APPLY"} — Orange/Yellow/Violet INT SCI only`);

  const photoMap = loadPhotoIntSci();
  console.log(`[g9-intsci-audit] Photo rows with PP1+PP2: ${[...photoMap.values()].filter((r) => r.pp1 != null && r.pp2 != null).length}`);

  const register = loadRegister();
  const learners = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );

  const zonal = JSON.parse(fs.readFileSync(ZONAL_PATHS[0], "utf8"));
  const report = {
    batch: BATCH,
    dry_run: dryRun,
    photo_streams: [...PHOTO_STREAMS],
    corrections: [],
    unchanged: 0,
    no_photo: [],
    not_in_db: [],
    zonal_patched: 0,
    db_fields_updated: 0
  };

  for (const regEntry of register) {
    const stream = regEntry.stream;
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === stream.toLowerCase());
    let learner = pool.find((l) => norm(l.full_name) === norm(regEntry.name));
    if (!learner) learner = matchParsedLearnerToDb({ full_name: regEntry.name, stream }, pool);

    const photoRow = learner
      ? findPhotoRow(photoMap, stream, learner.full_name, pool)
      : findPhotoRow(photoMap, stream, regEntry.name, pool);

    if (!photoRow) {
      report.no_photo.push({ stream, name: regEntry.name });
      continue;
    }

    const { pp1, pp2, tot } = photoRow;

    if (!learner) {
      report.not_in_db.push({ stream, name: regEntry.name, photo: { pp1, pp2, tot } });
      if (!dryRun) patchZonal(zonal, regEntry.name, pp1, pp2, tot);
      continue;
    }

    const curRows = await query(
      `SELECT learning_area, marks FROM exam_marks_records
       WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area IN (?,?,?)`,
      [JOEL, BATCH, learner.id, PP1_LA, PP2_LA, TOT_LA]
    );
    const cur = Object.fromEntries(curRows.map((r) => [r.learning_area, r.marks != null ? Number(r.marks) : null]));

    const updates = [];
    if (cur[PP1_LA] !== pp1) updates.push({ la: PP1_LA, from: cur[PP1_LA], to: pp1 });
    if (cur[PP2_LA] !== pp2) updates.push({ la: PP2_LA, from: cur[PP2_LA], to: pp2 });
    if (cur[TOT_LA] !== tot) updates.push({ la: TOT_LA, from: cur[TOT_LA], to: tot });

    const zonalName = regEntry.name;
    const zEntry = zonal.byName?.[zonalName]?.marks;
    const zonalDiff = zEntry && (zEntry.is1 !== pp1 || zEntry.is2 !== pp2 || zEntry.isTot !== tot);

    if (!updates.length && !zonalDiff) {
      report.unchanged += 1;
      continue;
    }

    report.corrections.push({
      stream,
      name: learner.full_name,
      zonal_name: zonalName,
      learner_id: learner.id,
      photo_name: photoRow.name,
      pp1, pp2, tot,
      updates,
      zonal_before: zEntry ? { is1: zEntry.is1, is2: zEntry.is2, isTot: zEntry.isTot } : null
    });

    if (!dryRun) {
      const regId = await ensureReg(learner);
      for (const u of updates) {
        await upsertMark(learner.id, regId, u.la, u.to);
        report.db_fields_updated += 1;
      }
      if (patchZonal(zonal, zonalName, pp1, pp2, tot)) report.zonal_patched += 1;
    }
  }

  console.log(`[g9-intsci-audit] Corrections: ${report.corrections.length}, unchanged: ${report.unchanged}, no photo: ${report.no_photo.length}`);

  if (report.corrections.length) {
    console.log("\nSample corrections (first 15):");
    report.corrections.slice(0, 15).forEach((c) => {
      console.log(`  ${c.stream} ${c.name}: PP1 ${c.updates.find((u) => u.la === PP1_LA)?.from ?? "—"}→${c.pp1}, PP2 ${c.updates.find((u) => u.la === PP2_LA)?.from ?? "—"}→${c.pp2}, TOT ${c.updates.find((u) => u.la === TOT_LA)?.from ?? "—"}→${c.tot}`);
    });
    if (report.corrections.length > 15) console.log(`  ... and ${report.corrections.length - 15} more`);
  }

  if (!dryRun) {
    const zonalOut = path.join("/tmp", "g9-zonal-pdf-authority-patched.json");
    fs.writeFileSync(zonalOut, JSON.stringify(zonal, null, 2) + "\n");
    console.log(`[g9-intsci-audit] Zonal snapshot: ${zonalOut}`);
    fs.writeFileSync(OUT_REPORT, JSON.stringify(report, null, 2));
    spawnSync(process.execPath, [path.join(__dirname, "vps-g9-process-moderation-batch56.js")], {
      stdio: "inherit",
      cwd: path.join(__dirname, "..")
    });
  } else {
    fs.writeFileSync(OUT_REPORT, JSON.stringify(report, null, 2));
  }

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
