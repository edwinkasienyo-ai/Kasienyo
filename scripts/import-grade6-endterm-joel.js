#!/usr/bin/env node
"use strict";

/**
 * Grade 6 End-Term (Southern Zone Cluster Assessment, Term Two 2026) import for
 * Joel Omino — into the Mid Term 2 batch (26-27-02-MT-ALL-001).
 *
 * Source: scripts/data/grade6-endterm-marks.json (236 learners, hand-transcribed
 * from the printed cluster result sheets; every row's five marks were verified to
 * sum to the printed TOT and the grand total reconciles to the sheet's 61,534).
 *
 * Learning areas entered (single total each — this exam has no component split):
 *   English, Kiswahili, Mathematics, Integrated Science, Social Studies/CAS
 * "Social Studies/CAS" is a combined learning area added specifically for this exam.
 *
 * Streams: photo GR letters O=Orange, V=Violet, Y=Yellow, B=Blue. When a learner is
 * matched to an existing DB record we KEEP the learner's stored stream (authoritative)
 * and only fall back to the photo letter for newly-created learners.
 *
 * Usage:
 *   node scripts/import-grade6-endterm-joel.js --dry-run     # validate + report, no writes
 *   node scripts/import-grade6-endterm-joel.js               # apply + moderation + merit
 *   node scripts/import-grade6-endterm-joel.js --skip-moderation
 *
 * Env: DB_* / dotenv, JOEL_OMINO_INSTITUTION_ID (default 3), IMIS_SYSTEM_USER_ID (default 1)
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { query } = require("../src/config/db");
const wf = require("../src/services/examWorkflowPipelineService");
const { filterRowByTableColumns } = require("../src/utils/tableColumns");

const JOEL_INST = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const BATCH_NUMBER = String(process.env.IMIS_IMPORT_BATCH || "26-27-02-MT-ALL-001").trim();
const GRADE = "Grade 6";
const DATA_FILE = path.join(__dirname, "data", "grade6-endterm-marks.json");

const LA_ORDER = ["English", "Kiswahili", "Mathematics", "Integrated Science", "Social Studies/CAS"];
/** Also write canonical Joel labels so moderation/merit resolve marks for Grade 4–6. */
const LA_ALIASES = {
  English: ["English/KSL"],
  Kiswahili: ["Kiswahili/KSL"],
  Mathematics: ["Mathematics"],
  "Integrated Science": ["Science and Technology"],
  "Social Studies/CAS": ["Social Studies"]
};
const STREAM_MAP = { O: "Orange", V: "Violet", Y: "Yellow", B: "Blue" };

function normalizeName(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .replace(/[^A-Z0-9\s\-']/gi, "")
    .trim()
    .toUpperCase();
}
function titleCase(s) {
  return String(s || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
function tokens(name) {
  return normalizeName(name).split(/\s+/).filter((t) => t.length > 1);
}
function scoreNameMatch(want, cand) {
  const a = tokens(want);
  const b = tokens(cand);
  if (!a.length || !b.length) return 0;
  if (normalizeName(want) === normalizeName(cand)) return 1;
  const set = new Set(a);
  let shared = 0;
  b.forEach((t) => { if (set.has(t)) shared += 1; });
  let score = shared / Math.max(a.length, b.length);
  if (a[a.length - 1] === b[b.length - 1]) score += 0.15;
  if (a[0] === b[0]) score += 0.1;
  return Math.min(1, score);
}

function loadData() {
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  const rows = raw.rows.map((r, i) => {
    const [gr, name, eng, kis, mat, ints, sst, tot, pst] = r;
    const marks = { English: eng, Kiswahili: kis, Mathematics: mat, "Integrated Science": ints, "Social Studies/CAS": sst };
    const sum = eng + kis + mat + ints + sst;
    return { idx: i + 1, gr, name: normalizeName(name), streamPhoto: STREAM_MAP[gr] || gr, marks, tot, pst, sum, checksumOk: sum === tot };
  });
  return { meta: raw.meta, rows };
}

async function resolveBatch(institutionId) {
  const rows = await query(
    `SELECT id, batch_number, grade, term, exam_session, academic_year
     FROM exam_batch_numbers WHERE institution_id=? AND batch_number=? LIMIT 1`,
    [institutionId, BATCH_NUMBER]
  );
  if (!rows[0]?.id) throw new Error(`Batch not found: ${BATCH_NUMBER} (institution ${institutionId})`);
  return rows[0];
}

async function loadGrade6Learners(institutionId) {
  const all = await query(
    "SELECT id, full_name, admission_number, grade, form_name, stream FROM learners WHERE institution_id=?",
    [institutionId]
  ).catch(() => []);
  const g6 = all.filter((r) => r.grade === GRADE || r.form_name === GRADE || /^Grade 6/i.test(String(r.grade || "")));
  return { all, g6 };
}

function firstTokenClose(a, b) {
  const fa = tokens(a)[0];
  const fb = tokens(b)[0];
  if (!fa || !fb) return false;
  if (fa === fb) return true;
  if (Math.abs(fa.length - fb.length) > 2) return false;
  if (fa.length === fb.length) {
    let diff = 0;
    for (let i = 0; i < fa.length; i += 1) if (fa[i] !== fb[i]) diff += 1;
    return diff <= 1;
  }
  return fa.startsWith(fb) || fb.startsWith(fa);
}

function matchLearner(row, g6Learners) {
  const key = normalizeName(row.name);
  const exact = g6Learners.filter((l) => normalizeName(l.full_name) === key);
  if (exact.length === 1) return { learner: exact[0], score: 1, how: "exact" };
  if (exact.length > 1) {
    const byStream = exact.find((l) => String(l.stream || "").toLowerCase() === String(row.streamPhoto).toLowerCase());
    return { learner: byStream || exact[0], score: 1, how: "exact_dup" };
  }
  const wantTok = tokens(row.name);
  const wantLast = wantTok[wantTok.length - 1];
  let best = null; let bestScore = 0;
  for (const l of g6Learners) {
    const candLast = tokens(l.full_name).slice(-1)[0];
    if (wantLast && candLast && wantLast !== candLast) continue;
    if (!firstTokenClose(row.name, l.full_name)) continue;
    let s = scoreNameMatch(row.name, l.full_name);
    if (l.stream && String(l.stream).toLowerCase() === String(row.streamPhoto).toLowerCase()) s += 0.08;
    if (s > bestScore) { bestScore = s; best = l; }
  }
  if (best && bestScore >= 0.72) return { learner: best, score: Math.min(1, bestScore), how: "fuzzy" };
  return { learner: null, score: bestScore, how: "unmatched" };
}

let createSeq = 0;
async function createLearner(institutionId, row, dryRun) {
  createSeq += 1;
  const fullName = titleCase(row.name);
  const seq = String(Date.now()).slice(-5) + String(createSeq).padStart(2, "0");
  const adm = `JOC/G6/${seq}`;
  const tk = tokens(row.name);
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    first_name: titleCase(tk[0] || ""),
    middle_name: tk.length > 2 ? titleCase(tk.slice(1, -1).join(" ")) : "",
    last_name: titleCase(tk[tk.length - 1] || tk[0] || ""),
    admission_number: adm,
    birth_certificate_number: `BC/${adm}`,
    upi_number: adm,
    assessment_number: adm,
    date_of_admission: "2026-01-06",
    grade: GRADE,
    form_name: GRADE,
    stream: row.streamPhoto || "Orange",
    gender: "Female",
    nationality: "Kenyan",
    status: "Active",
    year_joined: 2026,
    term_joined: "Term 1"
  };
  if (dryRun) return { learner_id: 0, full_name: fullName, admission_number: adm, grade: GRADE, stream: base.stream, created: true };
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const res = await query(
    "INSERT INTO learners (" + cols.join(", ") + ") VALUES (" + cols.map(() => "?").join(", ") + ")",
    cols.map((c) => insertRow[c])
  );
  return { learner_id: Number(res.insertId), full_name: fullName, admission_number: adm, grade: GRADE, stream: base.stream, created: true };
}

async function ensureRegistration(institutionId, batchId, learner, dryRun) {
  if (dryRun) return 0;
  const existing = await query(
    `SELECT id FROM exam_candidate_registrations WHERE institution_id=? AND batch_id=? AND learner_id=? LIMIT 1`,
    [institutionId, batchId, learner.learner_id]
  ).catch(() => []);
  if (existing[0]?.id) return Number(existing[0].id);
  const res = await query(
    `INSERT INTO exam_candidate_registrations
     (institution_id, batch_id, learner_id, learner_name, admission_number, grade, stream, status, session_id)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [institutionId, batchId, learner.learner_id, learner.full_name, learner.admission_number, GRADE, learner.stream, "registered", 1]
  ).catch(() => null);
  return Number(res?.insertId || 0);
}

async function upsertMark(institutionId, batchId, learner, regId, la, marks, dryRun) {
  if (dryRun) return;
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, special_code, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, entered_by=VALUES(entered_by),
       status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [institutionId, batchId, learner.learner_id, regId, la, marks, null, USER_ID, "entered",
     JSON.stringify({ source: "import-grade6-endterm-joel", batch_number: BATCH_NUMBER })]
  );
}

function summarizeStreams(entries, keyOf) {
  const s = {};
  entries.forEach((e) => {
    const st = keyOf(e) || "?";
    s[st] = s[st] || { n: 0, tot: 0, English: 0, Kiswahili: 0, Mathematics: 0, "Integrated Science": 0, "Social Studies/CAS": 0 };
    s[st].n += 1; s[st].tot += e.row.tot;
    LA_ORDER.forEach((la) => { s[st][la] += e.row.marks[la]; });
  });
  return s;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const skipModeration = process.argv.includes("--skip-moderation");

  console.log(`[IMIS] Grade 6 End-Term import — batch ${BATCH_NUMBER}, institution #${JOEL_INST} (${dryRun ? "DRY-RUN" : "APPLY"})`);

  const { meta, rows } = loadData();
  const badChecksum = rows.filter((r) => !r.checksumOk);
  console.log(`[IMIS] Rows: ${rows.length}  Checksum failures: ${badChecksum.length}`);
  if (badChecksum.length) {
    badChecksum.slice(0, 20).forEach((r) => console.log(`   ! ${r.name}: sum=${r.sum} tot=${r.tot}`));
    throw new Error("Checksum failures present — fix data file before importing.");
  }

  const batch = await resolveBatch(JOEL_INST);
  const batchId = Number(batch.id);
  console.log(`[IMIS] Batch #${batchId}: ${batch.batch_number} — session=${batch.exam_session || "?"}, term=${batch.term || "?"}, year=${batch.academic_year || "?"}`);

  const { g6 } = await loadGrade6Learners(JOEL_INST);
  console.log(`[IMIS] Existing Grade 6 learners in DB: ${g6.length}`);

  const entries = [];
  const created = [];
  const matched = [];
  const fuzzy = [];
  for (const row of rows) {
    let m = matchLearner(row, g6);
    let learner;
    if (m.learner) {
      learner = {
        learner_id: Number(m.learner.id),
        full_name: m.learner.full_name,
        admission_number: String(m.learner.admission_number || "").trim(),
        grade: GRADE,
        stream: m.learner.stream || row.streamPhoto
      };
      if (m.how === "fuzzy") fuzzy.push({ photo: row.name, matched: learner.full_name, score: Math.round(m.score * 100) / 100 });
      matched.push({ learner, row, how: m.how });
    } else {
      learner = await createLearner(JOEL_INST, row, dryRun);
      created.push({ name: row.name, stream: learner.stream, learner_id: learner.learner_id });
      // Newly created learners join the pool so later duplicates match.
      g6.push({ id: learner.learner_id, full_name: learner.full_name, admission_number: learner.admission_number, grade: GRADE, form_name: GRADE, stream: learner.stream });
    }
    entries.push({ row, learner, how: m.how, streamResolved: learner.stream });
  }

  // ---- Validation report (before/without writing) ----
  console.log(`\n[IMIS] Matched existing: ${matched.length}  (fuzzy: ${fuzzy.length})   Created new: ${created.length}`);
  if (fuzzy.length) { console.log("[IMIS] Fuzzy matches (verify spelling):"); fuzzy.slice(0, 40).forEach((f) => console.log(`   ~ "${f.photo}" -> "${f.matched}" (${f.score})`)); }
  if (created.length) { console.log("[IMIS] Newly created learners:"); created.slice(0, 60).forEach((c) => console.log(`   + ${c.name} [${c.stream}]`)); }

  // Per-stream subtotals: photo GR letters vs resolved DB stream vs expected sheet totals.
  const byPhoto = summarizeStreams(entries, (e) => e.row.streamPhoto);
  const byResolved = summarizeStreams(entries, (e) => e.streamResolved);
  const fmt = (x) => `n=${x.n} ENG=${x.English} KIS=${x.Kiswahili} MAT=${x.Mathematics} INT=${x["Integrated Science"]} SST=${x["Social Studies/CAS"]} TOT=${x.tot}`;
  console.log("\n[IMIS] Stream subtotals by PHOTO letter:");
  Object.keys(byPhoto).sort().forEach((s) => console.log(`   ${s}: ${fmt(byPhoto[s])}`));
  console.log("[IMIS] Stream subtotals by RESOLVED (DB) stream:");
  Object.keys(byResolved).sort().forEach((s) => console.log(`   ${s}: ${fmt(byResolved[s])}`));
  console.log("[IMIS] Expected (from sheet summary):");
  Object.entries(meta.expected_stream_totals).forEach(([s, x]) => console.log(`   ${s}: n=? ENG=${x.English} KIS=${x.Kiswahili} MAT=${x.Mathematics} INT=${x["Integrated Science"]} SST=${x["Social Studies/CAS"]} TOT=${x.tot}`));

  // Ranking check: computed order by tot desc should match the sheet PST order.
  const ranked = [...rows].sort((a, b) => b.tot - a.tot || a.pst - b.pst);
  let rankMismatch = 0;
  ranked.forEach((r, i) => { const pos = i + 1; if (Math.abs(pos - r.pst) > 3 && r.tot !== ranked[Math.max(0, i - 1)].tot) rankMismatch += 1; });
  console.log(`\n[IMIS] Ranking (by total) vs sheet PST — approximate mismatches: ${rankMismatch}`);

  if (dryRun) {
    console.log("\n[IMIS] DRY-RUN complete — no DB writes. Review matches/streams above, then re-run without --dry-run.");
    process.exit(0);
  }

  // ---- Apply marks ----
  let markRows = 0;
  for (const e of entries) {
    const regId = await ensureRegistration(JOEL_INST, batchId, e.learner, false);
    if (!regId) { console.log(`   ! No registration for ${e.learner.full_name}`); continue; }
    for (const la of LA_ORDER) {
      const val = e.row.marks[la];
      await upsertMark(JOEL_INST, batchId, e.learner, regId, la, val, false);
      markRows += 1;
      for (const alias of LA_ALIASES[la] || []) {
        await upsertMark(JOEL_INST, batchId, e.learner, regId, alias, val, false);
        markRows += 1;
      }
    }
  }
  console.log(`\n[IMIS] Mark rows written: ${markRows}`);

  if (!skipModeration) {
    console.log("[IMIS] Incremental moderation merge (preserves other grades in snapshot)…");
    await wf.processModeration(query, JOEL_INST, batchId, { incremental: true }, USER_ID).catch((err) => console.log("   moderation:", err?.message || err));
    console.log("[IMIS] Regenerating merit list…");
    await wf.generateMeritList(query, JOEL_INST, batchId, USER_ID).catch((err) => console.log("   merit:", err?.message || err));
    try {
      const meritSvc = require("../src/services/institutionMeritReportService");
      if (typeof meritSvc.invalidateInstitutionMeritReportCache === "function") {
        await meritSvc.invalidateInstitutionMeritReportCache(JOEL_INST);
        console.log("[IMIS] Merit report cache invalidated.");
      }
    } catch (e) {
      console.warn("[IMIS] Cache invalidation:", e?.message || e);
    }
  }

  const report = { batch_id: batchId, learners: entries.length, matched: matched.length, created: created.length, fuzzy, mark_rows: markRows };
  const reportPath = path.join(__dirname, "data", "grade6-endterm-import-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`\n[IMIS] DONE. Report: ${reportPath}`);
  console.log("[IMIS] Restart app if needed, then hard-refresh (Ctrl+Shift+R) and open the Mid Term 2 merit list for Grade 6.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[IMIS] Grade 6 import failed:", err.message || err);
  process.exit(1);
});
