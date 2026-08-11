#!/usr/bin/env node
"use strict";
/**
 * Sync G9 batch #56 marks per learning area from photos + zonal PDF authority.
 * Register-locked (267 learners). English PP1/PP2 priority from photo extracts.
 *
 * Usage:
 *   node scripts/sync-g9-zonal-marks-per-la-batch56.js --dry-run
 *   node scripts/sync-g9-zonal-marks-per-la-batch56.js --rebuild-moderation
 *   node scripts/sync-g9-zonal-marks-per-la-batch56.js --la=english
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { sumComponentParts } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = process.argv.includes("--dry-run");
const rebuildMod = process.argv.includes("--rebuild-moderation");
const laFilter = process.argv.find((a) => a.startsWith("--la="))?.split("=")[1]?.toLowerCase() || "all";

const ZONAL_PDF = process.argv.find((a) => a.startsWith("--zonal-pdf="))?.split("=").slice(1).join("=")
  || "C:/Users/PSC-0013/Desktop/2 Zonal Assessment Script — Grade 9.pdf";
const REG_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");
const DATA = path.join(__dirname, "data");

const ENGLISH_EXTRACTS = [
  "g9-english-orange-from-wave11.json",
  "g9-english-violet-from-wave11.json",
  "g9-english-yellow-from-wave11.json"
];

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
  "joel-handwritten-marks-batch83.json"
];

const SUBJECT_TO_LA = {
  agriculture: "Agriculture and Nutrition",
  creative_arts: "Creative Arts and Sports",
  cre: "Christian Religious Education",
  mathematics: "Mathematics",
  pre_technical: "Pre-Technical Studies",
  social_studies: "Social Studies",
  sst: "Social Studies"
};

const COMPOSITES = [
  {
    key: "english",
    la: ["English Grammar", "English Composition", "English Literature"],
    parts: { pp1: "English Grammar", pp2: "English Composition", tot: "English Literature" }
  },
  {
    key: "kiswahili",
    la: ["Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla"],
    parts: { pp1: "Kiswahili Lugha", pp2: "Kiswahili Insha", tot: "Kiswahili Jumla" }
  },
  {
    key: "integrated_science",
    la: ["Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science"],
    parts: { pp1: "Integrated Science Paper 1", pp2: "Integrated Science Paper 2", tot: "Integrated Science" }
  }
];

const ZONAL_FIELD_MAP = {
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

function num(v) {
  if (v == null || v === "" || v === "-") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

function normRegName(s) {
  return String(s || "").toUpperCase().replace(/[^A-Z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function loadRegister() {
  const reg = JSON.parse(fs.readFileSync(REG_PATH, "utf8"));
  const entries = [];
  for (const [stream, list] of Object.entries(reg.streams || {})) {
    for (const e of list || []) {
      if (e.status && String(e.status).toLowerCase() !== "active") continue;
      entries.push({ ...e, stream });
    }
  }
  return entries;
}

function loadEnglishExtracts() {
  const map = new Map();
  for (const f of ENGLISH_EXTRACTS) {
    const p = path.join(DATA, f);
    if (!fs.existsSync(p)) continue;
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    const stream = data.stream;
    for (const l of data.learners || []) {
      const key = `${stream}|${normRegName(l.name)}`;
      const pp1 = num(l.pp1);
      const pp2 = num(l.pp2);
      let tot = num(l.tot);
      if (pp1 != null && pp2 != null) {
        const sum = Math.round((pp1 + pp2) * 100) / 100;
        if (tot == null || Math.abs(tot - sum) > 0.05) tot = sum;
        if (sum > 100.05) continue;
      }
      if (pp1 != null || pp2 != null) {
        map.set(key, { pp1, pp2, tot, source: f });
      }
    }
  }
  return map;
}

function expandPhotoSections(sections) {
  const singles = new Map();
  const composites = new Map();

  for (const sec of sections || []) {
    if (sec.grade !== "Grade 9") continue;
    const stream = sec.stream;
    const sub = String(sec.subject || "").toLowerCase();

    if (sub === "english") {
      const key = `${stream}|english`;
      if (!composites.has(key)) composites.set(key, new Map());
      const bucket = composites.get(key);
      for (const l of sec.learners || []) {
        const nk = normRegName(l.name);
        const row = bucket.get(nk) || { name: l.name };
        if (l.pp1 != null) row.pp1 = num(l.pp1);
        if (l.pp2 != null) row.pp2 = num(l.pp2);
        if (l.tot != null) row.tot = num(l.tot);
        if (l.mark != null) row.mark = num(l.mark);
        bucket.set(nk, row);
      }
      continue;
    }

    if (sub === "kiswahili") {
      const key = `${stream}|kiswahili`;
      if (!composites.has(key)) composites.set(key, new Map());
      const bucket = composites.get(key);
      for (const l of sec.learners || []) {
        const nk = normRegName(l.name);
        const row = bucket.get(nk) || { name: l.name };
        if (l.pp1 != null) row.pp1 = num(l.pp1);
        if (l.pp2 != null) row.pp2 = num(l.pp2);
        if (l.jum != null) row.tot = num(l.jum);
        if (l.tot != null) row.tot = num(l.tot);
        bucket.set(nk, row);
      }
      continue;
    }

    if (sub === "integrated_science" || sub === "int_sci") {
      const key = `${stream}|integrated_science`;
      if (!composites.has(key)) composites.set(key, new Map());
      const bucket = composites.get(key);
      for (const l of sec.learners || []) {
        const nk = normRegName(l.name);
        const row = bucket.get(nk) || { name: l.name };
        if (l.pp1 != null) row.pp1 = num(l.pp1);
        if (l.pp2 != null) row.pp2 = num(l.pp2);
        if (l.mark != null && row.pp1 == null) row.pp1 = num(l.mark);
        bucket.set(nk, row);
      }
      continue;
    }

    const la = SUBJECT_TO_LA[sub];
    if (!la) continue;
    const key = `${stream}|${la}`;
    if (!singles.has(key)) singles.set(key, new Map());
    const bucket = singles.get(key);
    for (const l of sec.learners || []) {
      const nk = normRegName(l.name);
      if (l.mark != null) bucket.set(nk, num(l.mark));
    }
  }

  return { singles, composites };
}

function loadPhotoAuthority() {
  let sections = [];
  for (const rel of PHOTO_FILES) {
    const p = path.join(DATA, rel);
    if (!fs.existsSync(p)) continue;
    sections = sections.concat(JSON.parse(fs.readFileSync(p, "utf8")).sections || []);
  }
  return expandPhotoSections(sections);
}

function loadZonalPdfAuthority() {
  const p = path.join(DATA, "g9-zonal-pdf-authority.json");
  if (fs.existsSync(p)) {
    try {
      return JSON.parse(fs.readFileSync(p, "utf8"));
    } catch (_) { /* fall through */ }
  }
  return { byName: {} };
}

function resolveEnglish(stream, name, englishExtract, photoEng, zonalMarks, dbMarks) {
  const nk = normRegName(name);
  const exKey = `${stream}|${nk}`;
  let pp1 = null;
  let pp2 = null;
  let tot = null;
  let source = null;
  let totalOnly = false;

  const ex = englishExtract.get(exKey);
  if (ex?.pp1 != null && ex?.pp2 != null) {
    pp1 = ex.pp1;
    pp2 = ex.pp2;
    tot = ex.tot ?? Math.round((pp1 + pp2) * 100) / 100;
    source = ex.source;
  }

  const photo = photoEng?.get(nk);
  if (photo) {
    if (pp1 == null && photo.pp1 != null) pp1 = photo.pp1;
    if (pp2 == null && photo.pp2 != null) pp2 = photo.pp2;
    if (tot == null && photo.tot != null) tot = photo.tot;
    if (pp1 == null && pp2 == null && photo.mark != null && photo.mark <= 100) {
      if (photo.mark <= 50) {
        pp1 = photo.mark;
        source = source || "photo-mark-as-pp1";
      } else {
        tot = photo.mark;
        totalOnly = true;
        source = source || "photo-mark-as-total";
      }
    }
    if (!source && (photo.pp1 != null || photo.pp2 != null)) source = "photo-english";
  }

  const z = zonalMarks || {};
  const z1 = num(z.eng1);
  const z2 = num(z.eng2);
  const zt = num(z.engTot);
  const zonalOk = z1 != null && z2 != null && zt != null && z1 + z2 <= 100.05 && Math.abs(z1 + z2 - zt) < 0.05;

  if (!totalOnly) {
    if (zonalOk) {
      if (pp1 == null) pp1 = z1;
      if (pp2 == null) pp2 = z2;
      if (tot == null) tot = zt;
      source = source || "zonal-pdf-valid";
    } else if (pp1 == null && pp2 == null && tot == null) {
      if (z1 != null && z2 != null && z1 + z2 <= 100) {
        pp1 = z1;
        pp2 = z2;
        tot = Math.round((z1 + z2) * 100) / 100;
        source = "zonal-pdf-realigned";
      } else if (zt != null && zt <= 100) {
        tot = zt;
        totalOnly = true;
        source = source || "zonal-total-only";
      }
    }
  }

  if (!totalOnly && pp1 != null && pp2 != null) {
    tot = sumComponentParts({ sumKeys: ["grm", "comp"] }, { grm: pp1, comp: pp2 }, "Grade 9");
    if (tot != null && tot > 100) return null;
  } else if (!totalOnly && pp1 != null && tot == null && dbMarks.pp2 != null && dbMarks.pp1 + dbMarks.pp2 <= 100) {
    pp2 = dbMarks.pp2;
    tot = sumComponentParts({ sumKeys: ["grm", "comp"] }, { grm: pp1, comp: pp2 }, "Grade 9");
  }

  if (totalOnly) {
    pp1 = null;
    pp2 = null;
  }

  if (pp1 == null && pp2 == null && tot == null) return null;
  if (pp1 != null && pp1 > 100) return null;
  if (pp2 != null && pp2 > 100) return null;
  if (tot != null && tot > 100) return null;
  if (!totalOnly && pp1 != null && pp2 != null && tot != null && Math.abs(pp1 + pp2 - tot) > 0.05) {
    tot = Math.min(100, Math.round((pp1 + pp2) * 100) / 100);
  }

  const dbSum = (dbMarks.pp1 != null && dbMarks.pp2 != null) ? dbMarks.pp1 + dbMarks.pp2 : null;
  const clearParts = totalOnly || (dbSum != null && dbSum > 100.05 && pp1 == null && pp2 == null && tot != null);

  return { pp1, pp2, tot, source, totalOnly, clearParts };
}

function resolveGenericComposite(cfg, photoBucket, zonalMarks, zKeys, dbMarks) {
  let pp1 = photoBucket?.pp1 ?? null;
  let pp2 = photoBucket?.pp2 ?? null;
  let tot = photoBucket?.tot ?? null;

  const [k1, k2, kt] = zKeys;
  const z1 = num(zonalMarks?.[k1]);
  const z2 = num(zonalMarks?.[k2]);
  const zt = num(zonalMarks?.[kt]);

  if (pp1 == null && z1 != null) pp1 = z1;
  if (pp2 == null && z2 != null && pp1 != null && pp1 + z2 <= 100.05) pp2 = z2;
  if (tot == null && zt != null && zt <= 100) tot = zt;

  if (pp1 != null && pp2 != null) {
    tot = Math.min(100, Math.round((pp1 + pp2) * 100) / 100);
  } else if (pp1 != null && tot == null && dbMarks.pp2 != null) {
    pp2 = dbMarks.pp2;
    tot = Math.min(100, Math.round((pp1 + pp2) * 100) / 100);
  }

  if (pp1 != null && pp1 > 100) return null;
  if (pp2 != null && pp2 > 100) return null;
  if (tot != null && tot > 100) return null;
  if (pp1 == null && pp2 == null && tot == null) return null;

  return { pp1, pp2, tot, source: "photo+zonal" };
}

async function deleteMark(batchId, learnerId, la) {
  await query(
    `DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area=?`,
    [JOEL, batchId, learnerId, la]
  );
}

async function upsertMark(batchId, learnerId, regId, la, marks) {
  if (marks == null) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [
      JOEL, batchId, learnerId, regId, la, marks, USER_ID,
      JSON.stringify({ source: "sync-g9-zonal-marks-per-la-batch56", fixed_at: new Date().toISOString() })
    ]
  );
}

async function ensureReg(batchId, learner) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? ORDER BY id DESC LIMIT 1`,
    [JOEL, learner.id]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,1)`,
    [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", "Grade 9", learner.stream, "registered"]
  );
  return Number(res.insertId);
}

(async () => {
  console.log(`[sync-g9] Batch #${BATCH} per-LA sync ${dryRun ? "(DRY-RUN)" : "(APPLY)"} filter=${laFilter}`);

  if (fs.existsSync(ZONAL_PDF)) {
    const { execSync } = require("child_process");
    execSync(`node "${path.join(__dirname, "parse-g9-zonal-pdf-authority.js")}" "${ZONAL_PDF}"`, { stdio: "inherit" });
  }

  const register = loadRegister();
  const englishExtract = loadEnglishExtracts();
  const photo = loadPhotoAuthority();
  const zonalAuth = loadZonalPdfAuthority();

  const learners = await query(
    `SELECT id, full_name, stream, admission_number FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );
  const learnerByReg = new Map();
  for (const entry of register) {
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === entry.stream.toLowerCase());
    let match = pool.find((l) => normRegName(l.full_name) === normRegName(entry.name));
    if (!match) match = matchParsedLearnerToDb({ full_name: entry.name, stream: entry.stream }, pool);
    if (match) learnerByReg.set(`${entry.stream}|${normRegName(entry.name)}`, { ...match, registerName: entry.name });
  }

  console.log(`[sync-g9] Register ${register.length} → matched DB ${learnerByReg.size}`);

  const report = {};
  const bump = (stream, la, field) => {
    const k = `${stream}|${la}`;
    if (!report[k]) report[k] = { stream, la, updated: 0, filled: 0, missing: 0, skipped: 0 };
    report[k][field] += 1;
  };

  let totalUpdates = 0;

  for (const entry of register) {
    const regKey = `${entry.stream}|${normRegName(entry.name)}`;
    const learner = learnerByReg.get(regKey);
    if (!learner) continue;

    const marksRows = await query(
      `SELECT learning_area, marks FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
      [JOEL, BATCH, learner.id]
    );
    const db = Object.fromEntries(marksRows.map((r) => [r.learning_area, num(r.marks)]));

    const zName = normRegName(entry.name);
    const zonalRow = zonalAuth.byName?.[zName]?.marks || {};

    const regId = dryRun ? 0 : await ensureReg(BATCH, learner);

    if (laFilter === "all" || laFilter === "english") {
      const photoEng = photo.composites.get(`${entry.stream}|english`);
      const resolved = resolveEnglish(
        entry.stream,
        entry.name,
        englishExtract,
        photoEng,
        zonalRow,
        { pp1: db["English Grammar"], pp2: db["English Composition"], tot: db["English Literature"] }
      );
      if (resolved?.clearParts) {
        for (const la of ["English Grammar", "English Composition"]) {
          if (db[la] == null) continue;
          bump(entry.stream, la, "updated");
          if (!dryRun) await deleteMark(BATCH, learner.id, la);
          totalUpdates += 1;
        }
      }
      const parts = [
        ["English Grammar", resolved?.pp1],
        ["English Composition", resolved?.pp2],
        ["English Literature", resolved?.tot]
      ];
      for (const [la, val] of parts) {
        if (val == null) {
          if (db[la] == null) bump(entry.stream, la, "missing");
          continue;
        }
        if (db[la] === val) continue;
        if (db[la] == null) bump(entry.stream, la, "filled");
        else bump(entry.stream, la, "updated");
        if (!dryRun) await upsertMark(BATCH, learner.id, regId, la, val);
        totalUpdates += 1;
      }
    }

    if (laFilter === "all" || laFilter === "kiswahili") {
      const bucket = photo.composites.get(`${entry.stream}|kiswahili`);
      const resolved = resolveGenericComposite(
        COMPOSITES[1],
        bucket?.get(zName),
        zonalRow,
        ["kis1", "kis2", "kisTot"],
        { pp1: db["Kiswahili Lugha"], pp2: db["Kiswahili Insha"], tot: db["Kiswahili Jumla"] }
      );
      for (const [la, val] of [
        ["Kiswahili Lugha", resolved?.pp1],
        ["Kiswahili Insha", resolved?.pp2],
        ["Kiswahili Jumla", resolved?.tot]
      ]) {
        if (val == null) { if (db[la] == null) bump(entry.stream, la, "missing"); continue; }
        if (db[la] === val) continue;
        if (db[la] == null) bump(entry.stream, la, "filled");
        else bump(entry.stream, la, "updated");
        if (!dryRun) await upsertMark(BATCH, learner.id, regId, la, val);
        totalUpdates += 1;
      }
    }

    if (laFilter === "all" || laFilter === "maths" || laFilter === "mathematics") {
      const la = "Mathematics";
      const val = photo.singles.get(`${entry.stream}|${la}`)?.get(zName) ?? num(zonalRow.maths) ?? db[la];
      if (val == null) { if (db[la] == null) bump(entry.stream, la, "missing"); }
      else if (db[la] !== val) {
        if (db[la] == null) bump(entry.stream, la, "filled");
        else bump(entry.stream, la, "updated");
        if (!dryRun) await upsertMark(BATCH, learner.id, regId, la, val);
        totalUpdates += 1;
      }
    }

    if (laFilter === "all" || laFilter === "integrated_science" || laFilter === "int_sci") {
      const bucket = photo.composites.get(`${entry.stream}|integrated_science`);
      const resolved = resolveGenericComposite(
        COMPOSITES[2],
        bucket?.get(zName),
        zonalRow,
        ["is1", "is2", "isTot"],
        { pp1: db["Integrated Science Paper 1"], pp2: db["Integrated Science Paper 2"], tot: db["Integrated Science"] }
      );
      for (const [la, val] of [
        ["Integrated Science Paper 1", resolved?.pp1],
        ["Integrated Science Paper 2", resolved?.pp2],
        ["Integrated Science", resolved?.tot]
      ]) {
        if (val == null) { if (db[la] == null) bump(entry.stream, la, "missing"); continue; }
        if (db[la] === val) continue;
        if (db[la] == null) bump(entry.stream, la, "filled");
        else bump(entry.stream, la, "updated");
        if (!dryRun) await upsertMark(BATCH, learner.id, regId, la, val);
        totalUpdates += 1;
      }
    }

    if (laFilter === "all" || laFilter === "other") {
      const zFieldBySub = {
        social_studies: "sst",
        cre: "cre",
        agriculture: "agric",
        creative_arts: "ca",
        pre_technical: "pt"
      };
      for (const [sub, la] of Object.entries(SUBJECT_TO_LA)) {
        if (la === "Mathematics") continue;
        const zField = zFieldBySub[sub];
        const val = photo.singles.get(`${entry.stream}|${la}`)?.get(zName)
          ?? (zField ? num(zonalRow[zField]) : null)
          ?? db[la];
        if (val == null) { if (db[la] == null) bump(entry.stream, la, "missing"); continue; }
        if (db[la] === val) continue;
        if (db[la] == null) bump(entry.stream, la, "filled");
        else bump(entry.stream, la, "updated");
        if (!dryRun) await upsertMark(BATCH, learner.id, regId, la, val);
        totalUpdates += 1;
      }
    }
  }

  console.log(`\n[sync-g9] ${dryRun ? "Would apply" : "Applied"} ${totalUpdates} field update(s)\n`);
  console.log("=".repeat(80));
  console.log("PER STREAM · LEARNING AREA SUMMARY");
  console.log("=".repeat(80));
  const streams = ["Blue", "Orange", "Violet", "Yellow"];
  for (const stream of streams) {
    console.log(`\n### ${stream}`);
    const rows = Object.values(report).filter((r) => r.stream === stream).sort((a, b) => a.la.localeCompare(b.la));
    if (!rows.length) { console.log("  (no changes)"); continue; }
    for (const r of rows) {
      console.log(`  ${r.la}: filled=${r.filled} updated=${r.updated} still_missing=${r.missing}`);
    }
  }

  const outPath = path.join(DATA, "g9-sync-per-la-report.json");
  fs.writeFileSync(outPath, JSON.stringify({ generated_at: new Date().toISOString(), register: register.length, matched: learnerByReg.size, totalUpdates, report }, null, 2));
  console.log(`\n[sync-g9] Report → ${outPath}`);

  if (!dryRun && rebuildMod) {
    console.log("\n[sync-g9] Rebuilding moderation...");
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
