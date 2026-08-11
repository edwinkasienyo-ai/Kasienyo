#!/usr/bin/env node
"use strict";
/**
 * Targeted G9 batch #56 fixes — ONLY script positions 83, 208, 219–267.
 * Does not modify marks for any other learners.
 *
 * Usage:
 *   node scripts/fix-g9-targeted-learners-batch56.js --dry-run
 *   node scripts/fix-g9-targeted-learners-batch56.js --apply --rebuild-moderation
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const MAX_MARK = 99;
const dryRun = !process.argv.includes("--apply");
const rebuildMod = process.argv.includes("--rebuild-moderation");

const DATA = path.join(__dirname, "data");
const REG_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");
const ZONAL_JSON = path.join(DATA, "g9-zonal-pdf-authority.json");
const WS_CSV = path.join(DATA, "whole-school-marks-26-27-02-MT-ALL-001.csv");
const OUT_REPORT = path.join(DATA, "g9-targeted-fix-report.json");

const TARGET_POSITIONS = new Set([83, 208, ...Array.from({ length: 49 }, (_, i) => 219 + i)]);

/** Verified from photos + prior reconcile — CRE absent (X on sheet). */
const EDWIN_ODHIAMBO_MARKS = {
  is1: 42,
  is2: 10,
  isTot: 52,
  agric: 54,
  ca: 56,
  pt: 44
};

/** Zonal script display name → canonical DB learner name */
const ZONAL_TO_DB_NAME = {
  "NICOLE JACKY ATIENO": "NICOLE ATIENO",
  "NICOLE JACKY": "NICOLE ATIENO",
  "ERICK JUNIOR": "ERICK JUNIOR OBILO",
  "ERICK JUNIOR O": "ERICK JUNIOR OBILO",
  "ERICK OBILO": "ERICK JUNIOR OBILO",
  "LEON HENRY OMONDI": "LEON HENRY",
  "BRANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "BRAVIN OBAMA": "BRAVINO OBAMA",
  "VICTORY ADIDI": "VICTOR ADIDI"
};

const NAME_ALIASES = { ...ZONAL_TO_DB_NAME };

const FIELD_TO_LA = {
  eng1: "English Grammar",
  eng2: "English Composition",
  engTot: "English Literature",
  kis1: "Kiswahili Lugha",
  kis2: "Kiswahili Insha",
  kisTot: "Kiswahili Jumla",
  maths: "Mathematics",
  is1: "Integrated Science Paper 1",
  is2: "Integrated Science Paper 2",
  isTot: "Integrated Science",
  sst: "Social Studies",
  cre: "Christian Religious Education",
  agric: "Agriculture and Nutrition",
  ca: "Creative Arts and Sports",
  pt: "Pre-Technical Studies"
};

const LA_ALIASES = {
  "Christian Religious Education": ["Christian Religious Education Activities", "Religious Education"],
  "Agriculture and Nutrition": ["Agriculture"],
  "Creative Arts and Sports": ["Creative Arts"]
};

const PHOTO_FILES = [
  "joel-handwritten-marks-batch83-wave11-batch1-intsci-kis.json",
  "joel-handwritten-marks-batch83-wave11.json",
  "joel-handwritten-marks-batch83-wave9-images.json",
  "joel-handwritten-marks-batch83-wave9.json",
  "joel-handwritten-marks-batch83-wave10.json",
  "joel-handwritten-marks-batch83-wave8.json",
  "joel-handwritten-marks-batch83-wave7.json",
  "joel-handwritten-marks-batch83-wave6.json",
  "joel-handwritten-marks-batch83-wave5.json",
  "joel-handwritten-marks-batch83-wave4.json",
  "joel-handwritten-marks-batch83-wave3.json",
  "joel-handwritten-marks-batch83-wave2.json",
  "joel-handwritten-marks-batch83-ext.json",
  "joel-handwritten-marks-batch83-v2.json",
  "joel-handwritten-marks-batch83.json",
  "g9-english-orange-from-wave11.json",
  "g9-english-violet-from-wave11.json",
  "g9-english-yellow-from-wave11.json"
];

function norm(s) {
  const n = normalizeName(String(s || ""));
  return NAME_ALIASES[n] ? normalizeName(NAME_ALIASES[n]) : n;
}

function cap(v) {
  if (v == null || v === "" || v === "-" || String(v).toUpperCase() === "X") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 100) return MAX_MARK;
  return Math.round(n * 100) / 100;
}

function loadRegister() {
  const reg = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
  const out = [];
  for (const [stream, list] of Object.entries(reg.streams || {})) {
    for (const e of list) out.push({ ...e, stream: e.stream || stream });
  }
  return out;
}

function loadWholeSchoolCsv() {
  const map = new Map();
  if (!fs.existsSync(WS_CSV)) return map;
  const lines = fs.readFileSync(WS_CSV, "utf8").split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes("Grade 9") || !line.includes("LIN-")) continue;
    const parts = line.match(/("(?:[^"]|"")*"|[^,]+)(?=\s*,|\s*$)/g);
    if (!parts || parts.length < 19) continue;
    const clean = parts.map((p) => p.replace(/^"|"$/g, "").replace(/""/g, '"'));
    if (clean[1] !== "Grade 9") continue;
    const stream = clean[2];
    const name = clean[3];
    const key = `${stream}|${norm(name)}`;
    map.set(key, {
      stream,
      name: norm(name),
      lin: clean[4],
      marks: {
        eng1: cap(clean[5]),
        eng2: cap(clean[6]),
        engTot: cap(clean[7]),
        kis1: cap(clean[8]),
        kis2: cap(clean[9]),
        kisTot: cap(clean[10]),
        maths: cap(clean[11]),
        is1: cap(clean[12]),
        is2: cap(clean[13]),
        isTot: cap(clean[14]),
        sst: cap(clean[15]),
        cre: cap(clean[16]),
        agric: cap(clean[17]),
        pt: cap(clean[18]),
        ca: cap(clean[19])
      }
    });
  }
  return map;
}

function loadPhotoAuthorityForKey(stream, nameKey) {
  let sections = [];
  for (const rel of PHOTO_FILES) {
    const p = path.join(DATA, rel);
    if (!fs.existsSync(p)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(p, "utf8"));
      if (data.learners && data.stream) {
        sections.push({ grade: "Grade 9", stream: data.stream, subject: data.subject || "english", learners: data.learners });
      } else {
        sections = sections.concat(data.sections || []);
      }
    } catch (_) { /* skip */ }
  }
  const marks = {};
  for (const sec of sections) {
    if (sec.grade !== "Grade 9" || String(sec.stream).toLowerCase() !== stream.toLowerCase()) continue;
    const sub = String(sec.subject || "").toLowerCase();
    for (const l of sec.learners || []) {
      if (norm(l.name) !== nameKey) continue;
      if (sub === "english") {
        if (l.pp1 != null) marks.eng1 = cap(l.pp1);
        if (l.pp2 != null) marks.eng2 = cap(l.pp2);
        if (l.tot != null) marks.engTot = cap(l.tot);
      } else if (sub === "kiswahili") {
        if (l.pp1 != null) marks.kis1 = cap(l.pp1);
        if (l.pp2 != null) marks.kis2 = cap(l.pp2);
        if (l.jum != null || l.tot != null) marks.kisTot = cap(l.jum ?? l.tot);
      } else if (sub === "integrated_science" || sub === "int_sci") {
        if (l.pp1 != null) marks.is1 = cap(l.pp1);
        if (l.pp2 != null) marks.is2 = cap(l.pp2);
        if (l.mark != null && marks.is1 == null) marks.is1 = cap(l.mark);
      } else if (sub === "mathematics") marks.maths = cap(l.mark);
      else if (sub === "social_studies" || sub === "sst") marks.sst = cap(l.mark);
      else if (sub === "cre") marks.cre = cap(l.mark);
      else if (sub === "agriculture") marks.agric = cap(l.mark);
      else if (sub === "creative_arts") marks.ca = cap(l.mark);
      else if (sub === "pre_technical") marks.pt = cap(l.mark);
    }
  }
  return marks;
}

function mergeAuthority(wsMarks, photoMarks) {
  const out = {};
  const fields = Object.keys(FIELD_TO_LA);
  for (const f of fields) {
    out[f] = photoMarks[f] ?? wsMarks[f] ?? null;
  }
  return out;
}

function dbLookupNames(name) {
  const nk = norm(name);
  const db = ZONAL_TO_DB_NAME[nk];
  return db ? [nk, norm(db)] : [nk];
}

function findRegisterEntry(register, name, streamHint) {
  for (const nk of dbLookupNames(name)) {
    let hit = register.find((e) => norm(e.name) === nk);
    if (hit) return hit;
    if (streamHint) {
      hit = register.find((e) => norm(e.name) === nk && e.stream.toLowerCase() === streamHint.toLowerCase());
      if (hit) return hit;
    }
  }
  return null;
}

function findDbLearner(learners, name, stream) {
  const pool = stream
    ? learners.filter((l) => String(l.stream).toLowerCase() === String(stream).toLowerCase())
    : learners;
  for (const nk of dbLookupNames(name)) {
    const hit = pool.find((l) => norm(l.full_name) === nk);
    if (hit) return hit;
  }
  return matchParsedLearnerToDb({ full_name: ZONAL_TO_DB_NAME[norm(name)] || name, stream }, pool);
}

async function upsertMark(batchId, learnerId, regId, la, marks) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [JOEL, batchId, learnerId, regId, la, marks, USER_ID,
      JSON.stringify({ source: "g9-targeted-fix-batch56", at: new Date().toISOString() })]
  );
}

async function ensureReg(batchId, learner, stream) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, learner.id]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", "Grade 9", stream, "registered"]
  );
  return Number(res.insertId);
}

function shouldFillField(pos, field, dbVal, authVal, name) {
  if (authVal == null) return false;
  if (pos === 83) return false; // gender only for Leila
  if (pos === 208 && norm(name) === norm("EDWIN ODHIAMBO")) {
    if (["is1", "is2", "agric", "ca", "pt"].includes(field)) return true;
    if (field === "cre" && authVal != null) return dbVal == null;
    if (dbVal == null) return true;
    return false;
  }
  return dbVal == null;
}

(async () => {
  console.log(`[g9-targeted] ${dryRun ? "DRY-RUN" : "APPLY"} — positions 83, 208, 219–267 only`);

  if (!fs.existsSync(ZONAL_JSON)) {
    console.error("Missing g9-zonal-pdf-authority.json — run parse-g9-zonal-pdf-authority.js first");
    process.exit(1);
  }

  const zonal = JSON.parse(fs.readFileSync(ZONAL_JSON, "utf8"));
  const register = loadRegister();
  const wsMap = loadWholeSchoolCsv();

  const learners = await query(
    `SELECT id, full_name, stream, admission_number, gender FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );

  const dbMarksAll = await query(
    `SELECT learner_id, learning_area, marks FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [JOEL, BATCH]
  );
  const LA_TO_FIELD = Object.fromEntries(Object.entries(FIELD_TO_LA).map(([f, la]) => [la, f]));
  const dbByLearner = new Map();
  for (const r of dbMarksAll) {
    if (!dbByLearner.has(r.learner_id)) dbByLearner.set(r.learner_id, {});
    const f = LA_TO_FIELD[r.learning_area];
    if (f) dbByLearner.get(r.learner_id)[f] = cap(r.marks);
  }

  const report = {
    generated_at: new Date().toISOString(),
    dry_run: dryRun,
    gender_updates: [],
    mark_updates: [],
    final_marks: [],
    skipped: [],
    not_in_db: []
  };

  let applied = 0;

  for (let i = 0; i < zonal.learners.length; i++) {
    const pos = i + 1;
    if (!TARGET_POSITIONS.has(pos)) continue;

    const row = zonal.learners[i];
    const name = row.name;
    const regEntry = findRegisterEntry(register, name);
    const stream = regEntry?.stream || row.stream || "Yellow";
    const nk = norm(name);
    const wsKey = `${stream}|${nk}`;
    const wsRow = wsMap.get(wsKey);
    const photoMarks = loadPhotoAuthorityForKey(stream, nk);
    const authMarks = mergeAuthority(wsRow?.marks || {}, photoMarks);
    if (pos === 208 && norm(name) === norm("EDWIN ODHIAMBO")) {
      Object.assign(authMarks, EDWIN_ODHIAMBO_MARKS);
      authMarks.cre = null;
    }

    let learner = findDbLearner(learners, name, stream);

    // #83 LEILA PAVINE — gender F
    if (pos === 83 && norm(name) === norm("LEILA PAVINE AKINYI")) {
      if (learner) {
        const cur = String(learner.gender || "").toUpperCase();
        if (cur !== "F" && cur !== "FEMALE") {
          report.gender_updates.push({ pos, name, from: learner.gender, to: "F" });
          if (!dryRun) {
            await query(`UPDATE learners SET gender='Female' WHERE id=? AND institution_id=?`, [learner.id, JOEL]);
          }
        }
      } else {
        report.not_in_db.push({ pos, name, reason: "gender" });
      }
    }

    if (!learner) {
      report.not_in_db.push({ pos, name, stream });
      report.final_marks.push({ pos, name, stream, marks: authMarks, note: "not in DB" });
      continue;
    }

    // #208 EDWIN — gender M
    if (pos === 208 && norm(name) === norm("EDWIN ODHIAMBO")) {
      const cur = String(learner.gender || "").toUpperCase();
      if (cur !== "M" && cur !== "MALE") {
        report.gender_updates.push({ pos, name, from: learner.gender, to: "M" });
        if (!dryRun) {
          await query(`UPDATE learners SET gender='Male' WHERE id=? AND institution_id=?`, [learner.id, JOEL]);
        }
      }
    }

    const dbMarks = dbByLearner.get(learner.id) || {};
    const updates = [];
    for (const [field, la] of Object.entries(FIELD_TO_LA)) {
      const dbVal = dbMarks[field] ?? null;
      const authVal = authMarks[field] ?? null;
      if (!shouldFillField(pos, field, dbVal, authVal, name)) continue;
      updates.push({ field, la, from: dbVal, to: authVal });
    }

    if (updates.length) {
      report.mark_updates.push({ pos, name, stream, learner_id: learner.id, updates });
      if (!dryRun) {
        const regId = await ensureReg(BATCH, learner, stream);
        for (const u of updates) {
          await upsertMark(BATCH, learner.id, regId, u.la, u.to);
          for (const alias of LA_ALIASES[u.la] || []) {
            await upsertMark(BATCH, learner.id, regId, alias, u.to);
          }
          applied += 1;
        }
      }
    }

    const finalMarks = { ...dbMarks };
    for (const u of updates) finalMarks[u.field] = u.to;
    report.final_marks.push({
      pos,
      name,
      stream,
      learner_id: learner.id,
      marks: finalMarks,
      sources: { whole_school: !!wsRow, photo: Object.keys(photoMarks).length > 0 }
    });
  }

  report.applied_writes = applied;
  fs.writeFileSync(OUT_REPORT, JSON.stringify(report, null, 2));

  console.log(`\n[g9-targeted] Gender updates: ${report.gender_updates.length}`);
  report.gender_updates.forEach((g) => console.log(`  #${g.pos} ${g.name}: ${g.from || "—"} → ${g.to}`));

  console.log(`\n[g9-targeted] Mark updates: ${report.mark_updates.length} learners`);
  report.mark_updates.forEach((m) => {
    console.log(`  #${m.pos} ${m.name} (${m.updates.length} fields)`);
    m.updates.forEach((u) => console.log(`    ${u.field}: ${u.from ?? "—"} → ${u.to}`));
  });

  console.log(`\n[g9-targeted] Not in DB: ${report.not_in_db.length}`);
  report.not_in_db.forEach((n) => console.log(`  #${n.pos} ${n.name}`));

  console.log(`\n[g9-targeted] Report → ${OUT_REPORT}`);
  if (!dryRun) console.log(`[g9-targeted] Applied ${applied} mark field writes`);

  if (!dryRun && rebuildMod) {
    console.log("\n[g9-targeted] Rebuilding moderation...");
    spawnSync(process.execPath, [path.join(__dirname, "vps-g9-process-moderation-batch56.js")], {
      stdio: "inherit",
      cwd: path.join(__dirname, "..")
    });
  }

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
