#!/usr/bin/env node
"use strict";
/**
 * Fix G9 English / Kiswahili / Integrated Science composites on batch #56.
 * Uses handwritten photo JSON (strict subject — never mix int_sci/kis into English).
 * TOT/Jumla = PP1+PP2 via sumComponentParts; all marks capped 0–100.
 *
 * Usage:
 *   node scripts/fix-g9-composite-from-photo-batch56.js --dry-run
 *   node scripts/fix-g9-composite-from-photo-batch56.js
 *   node scripts/fix-g9-composite-from-photo-batch56.js --rebuild-moderation
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");
const { sumComponentParts } = require("../src/services/joelOminoLearningAreaGroups");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const dryRun = process.argv.includes("--dry-run");
const rebuildMod = process.argv.includes("--rebuild-moderation");

const VERIFIED_COMPOSITE_OVERRIDES = {
  // Frank Odhiambo Grade 9 Violet — photo authority PP1=43 PP2=37
  "Violet|english|FRANK ODHIAMBO": { pp1: 43, pp2: 37, tot: 80 }
};

const COMPOSITES = [
  {
    key: "english",
    subjects: ["english"],
    pp1: "English Grammar",
    pp2: "English Composition",
    tot: "English Literature",
    sumKeys: ["grm", "comp"]
  },
  {
    key: "kiswahili",
    subjects: ["kiswahili"],
    pp1: "Kiswahili Lugha",
    pp2: "Kiswahili Insha",
    tot: "Kiswahili Jumla",
    sumKeys: ["lug", "ins"]
  },
  {
    key: "integrated_science",
    subjects: ["integrated_science", "int_sci"],
    pp1: "Integrated Science Paper 1",
    pp2: "Integrated Science Paper 2",
    tot: "Integrated Science",
    sumKeys: ["pp1", "pp2"]
  }
];

const DATA_DIR = path.join(__dirname, "data");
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
  path.join("..", "tmp-grade9-extracted-marks.json"),
  path.join(__dirname, "tmp-g9-batch2-extract.json")
];

const WHOLE_SCHOOL_PDF = process.argv.find((a) => a.startsWith("--pdf="))?.split("=").slice(1).join("=")
  || path.join(process.env.USERPROFILE || "", "Downloads", "MARKS  GRADES 9.pdf");

const PDF_COLUMNS = [
  "English Grammar", "English Composition", "English Literature",
  "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla",
  "Mathematics", "Integrated Science Paper 1", "Integrated Science Paper 2", "Integrated Science",
  "Social Studies", "CRE", "Agriculture", "Pre-Technical Studies", "Creative Arts"
];

function num(v) {
  if (v == null || v === "" || v === "-") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100) / 100;
}

function normalizeSubject(raw) {
  const s = String(raw || "").toLowerCase().replace(/[\s/-]+/g, "_");
  const map = {
    english: "english",
    kiswahili: "kiswahili",
    kis: "kiswahili",
    int_sci: "integrated_science",
    integrated_science: "integrated_science"
  };
  return map[s] || s;
}

function learnerKey(name) {
  return normalizeName(name);
}

function expandPaperSections(rawSections) {
  const plain = [];
  const compositeBuckets = new Map();

  for (const sec of rawSections) {
    if (sec.grade !== "Grade 9") continue;
    const grade = sec.grade;
    const stream = String(sec.stream || "").trim();
    const subject = normalizeSubject(sec.subject);
    const paper = String(sec.paper || "").toLowerCase();

    if (subject === "integrated_science" && (paper === "pp1" || paper === "pp2")) {
      const key = `${grade}|${stream}|${subject}`;
      if (!compositeBuckets.has(key)) compositeBuckets.set(key, { grade, stream, subject, learners: new Map() });
      const bucket = compositeBuckets.get(key);
      for (const l of sec.learners || []) {
        const nk = learnerKey(l.name);
        const row = bucket.learners.get(nk) || { name: l.name };
        if (l.mark != null && l.mark !== "" && l.mark !== "-") row[paper] = num(l.mark);
        bucket.learners.set(nk, row);
      }
      continue;
    }

    if (subject === "kiswahili") {
      const paperMap = { lugha: "pp1", pp1: "pp1", insha: "pp2", pp2: "pp2", jumla: "jum", jum: "jum" };
      const field = paperMap[paper];
      if (field) {
        const key = `${grade}|${stream}|${subject}`;
        if (!compositeBuckets.has(key)) compositeBuckets.set(key, { grade, stream, subject, learners: new Map() });
        const bucket = compositeBuckets.get(key);
        for (const l of sec.learners || []) {
          const nk = learnerKey(l.name);
          const row = bucket.learners.get(nk) || { name: l.name };
          if (l.mark != null && l.mark !== "" && l.mark !== "-") row[field] = num(l.mark);
          else if (l[field] != null) row[field] = num(l[field]);
          bucket.learners.set(nk, row);
        }
        continue;
      }
    }

    if (!["english", "kiswahili", "integrated_science"].includes(subject)) continue;

    plain.push({
      grade,
      stream,
      subject,
      learners: (sec.learners || []).map((l) => {
        const row = { name: l.name };
        if (l.mark != null) row.mark = num(l.mark);
        if (l.pp1 != null) row.pp1 = num(l.pp1);
        if (l.pp2 != null) row.pp2 = num(l.pp2);
        if (l.jum != null) row.jum = num(l.jum);
        if (l.tot != null) row.tot = num(l.tot);
        return row;
      })
    });
  }

  for (const bucket of compositeBuckets.values()) {
    plain.push({
      grade: bucket.grade,
      stream: bucket.stream,
      subject: bucket.subject,
      learners: [...bucket.learners.values()]
    });
  }
  return plain;
}

function mergeLearnerRow(existing, incoming) {
  const out = { ...existing, name: existing.name || incoming.name };
  for (const k of ["pp1", "pp2", "jum", "tot", "mark"]) {
    if (incoming[k] != null) out[k] = incoming[k];
  }
  return out;
}

function loadPhotoComposites() {
  /** stream|subject|name → { pp1, pp2, jum/tot, source } */
  const map = new Map();
  let sections = [];

  for (const rel of PHOTO_FILES) {
    const p = path.isAbsolute(rel) ? rel : (rel.startsWith("..") ? path.join(__dirname, rel) : path.join(DATA_DIR, rel));
    if (!fs.existsSync(p)) continue;
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    sections = sections.concat(data.sections || []);
  }

  const expanded = expandPaperSections(sections);

  for (const sec of expanded) {
    const cfg = COMPOSITES.find((c) => c.subjects.includes(sec.subject));
    if (!cfg) continue;

    for (const row of sec.learners || []) {
      const key = `${sec.stream}|${cfg.key}|${learnerKey(row.name)}`;
      const prev = map.get(key) || { name: row.name, stream: sec.stream, subject: cfg.key };
      const merged = mergeLearnerRow(prev, row);

      if (sec.subject === "english") {
        const hasPp = merged.pp1 != null || merged.pp2 != null;
        if (!hasPp && merged.mark != null) {
          merged._markOnly = merged.mark;
        }
        if (merged.tot == null && merged.mark != null && merged.pp1 != null && merged.pp2 != null) {
          merged.tot = merged.mark;
        }
      }

      map.set(key, merged);
    }
  }
  return map;
}

function parseMarksTail(tail) {
  const clean = String(tail || "").replace(/\s+/g, "");
  if (!clean) return [];
  const segs = clean.split(".").filter(Boolean);
  const marks = [];
  for (const seg of segs) {
    const d = seg.replace(/[^\d]/g, "");
    if (!d || d === "00") continue;
    if (d.length <= 4) marks.push(Number(d));
    else if (d.length === 6) marks.push(Number(d.slice(0, 4)), Number(d.slice(4)));
    else marks.push(Number(d));
  }
  return marks.filter((n) => Number.isFinite(n) && n >= 0 && n <= 100);
}

function parseMarksUsingAdmission(admissionNumber, marksPart) {
  const clean = String(marksPart || "").replace(/\s+/g, "").toUpperCase();
  const adm = String(admissionNumber || "").trim().toUpperCase();
  if (adm && clean.includes(adm.replace(/\s+/g, ""))) {
    const idx = clean.indexOf(adm.replace(/\s+/g, ""));
    return parseMarksTail(clean.slice(idx + adm.replace(/\s+/g, "").length));
  }
  const joc = clean.match(/^(JOC\/G9\/[A-Z]\/\d+)/i);
  if (joc) return parseMarksTail(clean.slice(joc[1].length));
  const lin = clean.match(/^(LIN-\d+)/i);
  if (!lin) return [];
  return parseMarksTail(clean.slice(lin[1].length));
}

function extractRowFromSegment(seg) {
  const streamMatch = seg.match(/Grade\s+9\s+(Blue|Orange|Violet|Yellow)\s*/i);
  if (!streamMatch) return null;
  const stream = streamMatch[1];
  const afterStream = seg.slice(streamMatch.index + streamMatch[0].length);
  const admMatch = afterStream.match(/(LIN-\d+|JOC\/G9\/[A-Z]\/\d+)/i);
  if (!admMatch) return null;
  let name = afterStream.slice(0, admMatch.index).trim().replace(/\s+/g, " ");
  name = name.replace(/^(Blue|Orange|Violet|Yellow)\s*/i, "").trim();
  if (!name) return null;
  return { stream, name, admission: admMatch[1], marksPart: afterStream.slice(admMatch.index) };
}

async function loadPdfComposites(learners) {
  const out = new Map();
  if (!fs.existsSync(WHOLE_SCHOOL_PDF)) {
    console.warn(`[fix] PDF not found: ${WHOLE_SCHOOL_PDF}`);
    return out;
  }
  const parsed = await pdf(fs.readFileSync(WHOLE_SCHOOL_PDF));
  const norm = String(parsed.text || "").replace(/\s+/g, " ");
  const segments = norm.split(/(?=(?:\d+\s+)?Grade\s+9\s+(?:Blue|Orange|Violet|Yellow)\s*)/i);
  const seen = new Map();

  for (const seg of segments) {
    const row = extractRowFromSegment(seg);
    if (!row) continue;
    const key = `${row.stream}|${normalizeName(row.name)}`;
    if (!seen.has(key) || String(row.marksPart).length > String(seen.get(key).marksPart).length) {
      seen.set(key, row);
    }
  }

  for (const row of seen.values()) {
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === row.stream.toLowerCase());
    const learner = matchParsedLearnerToDb({ full_name: row.name, stream: row.stream }, pool);
    if (!learner) continue;
    const marks = parseMarksUsingAdmission(learner.admission_number || row.admission, row.marksPart);
    if (marks.length < 10) continue;
    const byLa = {};
    PDF_COLUMNS.forEach((la, i) => { if (marks[i] != null) byLa[la] = marks[i]; });
    out.set(learner.id, byLa);
  }
  return out;
}

function pdfTripleConsistent(pdfPp1, pdfPp2, pdfTot) {
  if (pdfPp1 == null || pdfPp2 == null || pdfTot == null) return false;
  return pdfPp1 + pdfPp2 <= 100.05 && Math.abs(pdfPp1 + pdfPp2 - pdfTot) < 0.05;
}

function resolveComposite(cfg, photoRow, pdfByLa, grade, dbCur, learner) {
  const oKey = `${learner.stream}|${cfg.key}|${normalizeName(learner.full_name)}`;
  const override = VERIFIED_COMPOSITE_OVERRIDES[oKey];
  if (override) {
    return { pp1: override.pp1, pp2: override.pp2, tot: override.tot };
  }

  let pp1 = photoRow?.pp1 ?? null;
  let pp2 = photoRow?.pp2 ?? null;
  let tot = photoRow?.jum ?? photoRow?.tot ?? null;
  const markOnly = photoRow?._markOnly ?? null;

  const pdfPp1 = num(pdfByLa?.[cfg.pp1]);
  const pdfPp2 = num(pdfByLa?.[cfg.pp2]);
  const pdfTot = num(pdfByLa?.[cfg.tot]);
  const pdfOk = pdfTripleConsistent(pdfPp1, pdfPp2, pdfTot);

  if (cfg.key === "english" && markOnly != null && pp1 == null && pp2 == null) {
    if (pdfOk && Math.abs(markOnly - pdfTot) < 0.05) {
      pp1 = pdfPp1;
      pp2 = pdfPp2;
      tot = pdfTot;
    } else if (pdfOk && Math.abs(markOnly - pdfPp1) < 0.05) {
      pp1 = pdfPp1;
      pp2 = pdfPp2;
      tot = pdfTot;
    } else {
      pp1 = markOnly;
    }
  }

  if (pp1 == null && pdfPp1 != null) pp1 = pdfPp1;
  if (pp2 == null && pdfPp2 != null && pp1 != null && pp1 + pdfPp2 <= 100.05) pp2 = pdfPp2;

  if (pp2 == null && pp1 != null && pdfOk && pp1 + pdfPp2 > 100.05 && markOnly == null) {
    pp1 = pdfPp1;
    pp2 = pdfPp2;
    tot = pdfTot;
  }

  const resolved = {};
  if (pp1 != null) resolved[cfg.sumKeys[0]] = pp1;
  if (pp2 != null) resolved[cfg.sumKeys[1]] = pp2;
  let computed = sumComponentParts({ sumKeys: cfg.sumKeys }, resolved, grade);

  if (computed != null && computed > 100) {
    if (pdfOk) {
      pp1 = pdfPp1;
      pp2 = pdfPp2;
      computed = pdfTot;
    } else {
      return null;
    }
  }

  if (pp2 == null && pp1 != null && dbCur?.tot != null && dbCur.tot <= 100 && dbCur.tot > pp1) {
    const derivedPp2 = Math.round((dbCur.tot - pp1) * 100) / 100;
    if (derivedPp2 >= 0 && pp1 + derivedPp2 <= 100.05) {
      pp2 = derivedPp2;
      computed = sumComponentParts({ sumKeys: cfg.sumKeys }, {
        [cfg.sumKeys[0]]: pp1,
        [cfg.sumKeys[1]]: pp2
      }, grade);
    }
  }

  if (pdfOk && pp1 != null && pp2 != null && Math.abs(pdfTot - (pp1 + pp2)) < 0.05) {
    computed = pdfTot;
  }

  if (computed == null) return null;
  if (computed > 100) return null;

  return { pp1, pp2, tot: computed };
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
      JSON.stringify({ source: "fix-g9-composite-from-photo-batch56", fixed_at: new Date().toISOString() })
    ]
  );
}

async function ensureReg(batchId, learner) {
  const ex = await query(
    `SELECT id FROM exam_candidate_registrations
     WHERE institution_id=? AND learner_id=? AND (batch_id=? OR batch_id IS NULL)
     ORDER BY batch_id=? DESC, id DESC LIMIT 1`,
    [JOEL, learner.id, batchId, batchId]
  );
  if (ex[0]?.id) return Number(ex[0].id);
  try {
    const res = await query(
      `INSERT INTO exam_candidate_registrations
       (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
       VALUES (?,?,?,?,?,?,?,?,1)`,
      [JOEL, batchId, learner.id, learner.full_name, learner.admission_number || "", "Grade 9", learner.stream, "registered"]
    );
    return Number(res.insertId);
  } catch (e) {
    if (e.code !== "ER_DUP_ENTRY") throw e;
    const again = await query(
      `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND learner_id=? LIMIT 1`,
      [JOEL, learner.id]
    );
    if (again[0]?.id) return Number(again[0].id);
    throw e;
  }
}

(async () => {
  console.log(`[fix] G9 composite fix batch #${BATCH} ${dryRun ? "(DRY-RUN)" : "(APPLY)"}`);

  const learners = await query(
    `SELECT id, full_name, admission_number, grade, stream FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );

  const photo = loadPhotoComposites();
  console.log(`[fix] Photo composite rows: ${photo.size}`);
  const pdfMap = await loadPdfComposites(learners);
  console.log(`[fix] PDF learners parsed: ${pdfMap.size}`);

  const over100 = await query(
    `SELECT l.full_name, l.stream, m.learning_area, m.marks, m.id
     FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
     WHERE m.institution_id=? AND m.batch_id=? AND l.grade='Grade 9' AND m.marks>100`,
    [JOEL, BATCH]
  );
  if (over100.length) {
    console.log(`[fix] Found ${over100.length} mark(s) > 100 — will correct`);
    over100.forEach((r) => console.log(`  ${r.stream} ${r.full_name} ${r.learning_area}: ${r.marks}`));
  }

  let fixed = 0;
  let skipped = 0;
  const changes = [];

  for (const learner of learners) {
    const pdfLa = pdfMap.get(learner.id) || {};
    const regId = dryRun ? 0 : await ensureReg(BATCH, learner);

    for (const cfg of COMPOSITES) {
      const photoKey = `${learner.stream}|${cfg.key}|${learnerKey(learner.full_name)}`;
      let photoRow = photo.get(photoKey);
      if (!photoRow) {
        for (const [k, v] of photo.entries()) {
          if (!k.startsWith(`${learner.stream}|${cfg.key}|`)) continue;
          const m = matchParsedLearnerToDb({ full_name: v.name, stream: learner.stream }, [learner]);
          if (m) { photoRow = v; break; }
        }
      }

      const curRows = await query(
        `SELECT learning_area, marks FROM exam_marks_records
         WHERE institution_id=? AND batch_id=? AND learner_id=? AND learning_area IN (?,?,?)`,
        [JOEL, BATCH, learner.id, cfg.pp1, cfg.pp2, cfg.tot]
      );
      const curMap = Object.fromEntries(curRows.map((r) => [r.learning_area, Number(r.marks)]));
      const dbCur = {
        pp1: curMap[cfg.pp1],
        pp2: curMap[cfg.pp2],
        tot: curMap[cfg.tot]
      };

      const resolved = resolveComposite(cfg, photoRow, pdfLa, "Grade 9", dbCur, learner);
      if (!resolved) {
        if (photoRow?.pp1 != null || photoRow?.pp2 != null) skipped += 1;
        continue;
      }

      const needs = [];
      if (resolved.pp1 != null && curMap[cfg.pp1] !== resolved.pp1) needs.push([cfg.pp1, curMap[cfg.pp1], resolved.pp1]);
      if (resolved.pp2 != null && curMap[cfg.pp2] !== resolved.pp2) needs.push([cfg.pp2, curMap[cfg.pp2], resolved.pp2]);
      if (resolved.tot != null && curMap[cfg.tot] !== resolved.tot) needs.push([cfg.tot, curMap[cfg.tot], resolved.tot]);

      if (!needs.length) continue;

      changes.push({
        name: learner.full_name,
        stream: learner.stream,
        subject: cfg.key,
        pp1: resolved.pp1,
        pp2: resolved.pp2,
        tot: resolved.tot,
        updates: needs
      });

      if (!dryRun) {
        if (resolved.pp1 != null) await upsertMark(BATCH, learner.id, regId, cfg.pp1, resolved.pp1);
        if (resolved.pp2 != null) await upsertMark(BATCH, learner.id, regId, cfg.pp2, resolved.pp2);
        if (resolved.tot != null) await upsertMark(BATCH, learner.id, regId, cfg.tot, resolved.tot);
      }
      fixed += needs.length;
    }
  }

  console.log(`\n[fix] ${dryRun ? "Would apply" : "Applied"} ${fixed} field update(s), skipped ${skipped} unresolved`);
  const focus = ["FRANK ODHIAMBO", "JOAN PENDO", "JUDITH MORAA", "KELLY OGUTU", "BRAVIA NICOLE", "BOB RALPH"];
  console.log("\n[fix] Key learners:");
  for (const c of changes.filter((x) => focus.some((f) => normalizeName(f) === normalizeName(x.name)))) {
    console.log(`  ${c.stream} ${c.name} ${c.subject}: PP1=${c.pp1} PP2=${c.pp2} TOT=${c.tot}`);
    c.updates.forEach(([la, was, now]) => console.log(`    ${la}: ${was ?? "—"} → ${now}`));
  }

  if (changes.length > 20) console.log(`  ... and ${changes.length - focus.length} more learners`);

  if (!dryRun && rebuildMod) {
    console.log("\n[fix] Rebuilding moderation...");
    const { spawnSync } = require("child_process");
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
