#!/usr/bin/env node
"use strict";
/**
 * Comprehensive G9 batch #56 marks reconcile — register-locked (267).
 * Merges: zonal PDFs + whole-school PDF + photo JSON + DB.
 * Caps marks at 99 (no 100). Outputs ranked learner list.
 *
 * Usage:
 *   node scripts/g9-comprehensive-marks-reconcile-batch56.js --dry-run
 *   node scripts/g9-comprehensive-marks-reconcile-batch56.js --apply --rebuild-moderation
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const pdf = require("pdf-parse");
const { query } = require("../src/config/db");
const { normalizeName } = require("../src/services/joelOminoPdfParser");
const { matchParsedLearnerToDb } = require("../src/services/joelOminoLearnerMatch");

const JOEL = Number(process.env.JOEL_OMINO_INSTITUTION_ID || 3);
const BATCH = 56;
const USER_ID = Number(process.env.IMIS_SYSTEM_USER_ID || 1);
const MAX_MARK = 99;
const dryRun = !process.argv.includes("--apply");
const rebuildMod = process.argv.includes("--rebuild-moderation");

const REG_PATH = path.join(__dirname, "..", "public", "data", "g9-master-register-authority.json");
const DATA = path.join(__dirname, "data");
const OUT_LIST = path.join(DATA, "g9-comprehensive-marks-list.json");
const OUT_REPORT = path.join(DATA, "g9-comprehensive-reconcile-report.json");

const ZONAL_PDFS = [
  process.argv.find((a) => a.startsWith("--zonal="))?.split("=").slice(1).join("="),
  process.env.G9_ZONAL_PDF_5 || "/tmp/zonal5.pdf",
  process.env.G9_ZONAL_PDF_MUSIC || "/tmp/zonal-music.pdf",
  "C:/Users/PSC-0013/Desktop/5 Zonal Assessment Script — Grade 9.pdf",
  "C:/Users/PSC-0013/Music/Zonal Assessment Script — Grade 9.pdf",
  "C:/Users/PSC-0013/Desktop/Zonal Assessment Script — Grade 9.pdf"
].filter((p, i, a) => p && a.indexOf(p) === i && fs.existsSync(p));

const WHOLE_SCHOOL_PDFS = [
  process.env.G9_WHOLE_SCHOOL_PDF || "/tmp/whole-school.pdf",
  process.env.G9_WHOLE_SCHOOL_PDF_DOC || "/tmp/whole-school-doc.pdf",
  "C:/Users/PSC-0013/Pictures/WHOLE SCHOOL MARKS — GRADES 9 TO 1.pdf",
  "C:/Users/PSC-0013/Documents/WHOLE SCHOOL MARKS — GRADES 9 TO 1.pdf"
].filter((p, i, a) => p && a.indexOf(p) === i);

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

const NAME_ALIASES = {
  "BABRA ATIENO": "ABRA ATIENO",
  "BRANNAM BRIGHTON": "BRANAM BRIGHTONE",
  "BRANAM BRIGHTON": "BRANAM BRIGHTONE",
  "LEON HENRY OMONDI": "LEON HENRY",
  "NICOLE JACKY ATIENO": "NICOLE ATIENO",
  "LEILA PAVINE AKINYI": "LEILA PAVINE AKINYI",
  "POLICAP OCHIENG": "POLICUP OCHIENG",
  "AGOROT MOU": "AGOROT ATEM",
  "AVRIL CARTE": "AVRIL CATE ACHIENG",
  "CECILIA TABITHA": "CECIL TABITHA",
  "JOHANNES OTIENO": "JOHANES OTIENO",
  "JOHNA OTieno": "JOHANES OTIENO",
  "MITCHELLE KHONDY": "MITCHEL KHENDY",
  "MITCHELLE KHANDY": "MITCHEL KHENDY",
  "BOAZ OTIENO": "BOAZ OTIENO",
  "VONIA VOLEAR": "VONIA VEALER",
  "LIZI AM": "LIZZY ANN",
  "LIZI ANN": "LIZZY ANN",
  "ALLAN ARTHUR": "ALLAN AURTHER",
  "BYRON DACHI": "BYRONE DACHI",
  "CEAL JOHN": "CECIL JOHN",
  "ARION MORO": "ARION MOSE",
  "FREDRICK BATUKO": "FREDRICK BATUKE",
  "JAMES TERENCE": "JAMES TERRENCE",
  "TOBBY RONNY": "TOBBY RENNY",
  "VOTE VIDNEY SMITH": "VIDNEY SMITH",
  "VICTOR ADIDI": "VICTORY ADIDI",
  "ROSE HARRIET": "ROSE HARIET",
  "ROONEY OGUTU": "ROONEY OGUTU",
  "PEACE NEVILLE": "PEACE NEVILE",
  "KEVIN OINDO": "KEVINE OINDO",
  "HANNS GODWIN": "HANNS GODWIN",
  "LAVENDA ATIENO OTIENO": "LAVENDER ATIENO",
  "MAGARET JOEL ARWA": "MARGARET JAEL",
  "PRINCESS ACHEING": "PRINCESS ACHIENG",
  "PRECIOUS DIANA SAOKE": "PRECIOUS DIANA SAOKE",
  "SELFRY AKINYI": "SELFRY AKINYI",
  "SHARLET AKINYI": "SHARLET AKINYI",
  "AGLINE ADHIAMBO": "AGLINE ADHIAMBO",
  "ANGNES ANGILA": "ANGNES ANGILA",
  "BRIANA KAGEHA": "BRIANA KAGEHA",
  "EVY MARIAN": "EVY MARION",
  "IVY MARION": "EVY MARION",
  "KEYLA ADDah": "KEILA ANGIE",
  "KEYLA ANGIE": "KEILA ANGIE",
  "KOCH NYOK": "KOCH NYOK ABIEM",
  "TRIXER ACHIENG": "TRIZA ACHIENG",
  "TWAYNE VALINE": "TWAYNE VALINE",
  "TRACYNE VALINE": "TWAYNE VALINE",
  "SHERYL AKINYI": "SHERIL AKINYI",
  "SHERIL CHRISTINE": "SHERYL CHRISTINE",
  "EMMANUEL SONELA": "EMMANUEL SONELA",
  "FABRIGRAS OMONDI": "FABRIGAS OMONDI",
  "FERDINAND OTOYJ": "FERDINAND OTOYI",
  "FIDEL OGAOLA": "FIDEL OGADA",
  "HILLARY OJIVA": "HILLARY OJIWA",
  "DANIEL OAITI": "DANIEL OWITI",
  "DANIEL SAITI": "DANIEL OWITI",
  "CLINTON OMORO": "CLINTON OMONDI",
  "MAXIMAM ATIENO": "MAXMIRIAM ATIENO",
  "MICHELLE ATIENO": "MITCHEL ATIENO",
  "NELLY DAVINE": "NELLY DARVINE",
  "ROMICK KERLEY": "ROMICK WESLEY",
  "TEVIA ASHLEY": "TEVIA TASHLEY",
  "VIDAWHITE ARVONA": "VIDAH WHITE",
  "WESLEY FRANCIS": "WESLEY FRANCIS",
  "DOREEN OKOTCH": "DORINE ATIENO OKEC",
  "DOREEN OCHUODHO": "DORINE ATIENO OCHU",
  "DAVID OCHIENG'O": "DAVID OCHIENG",
  "CHRISTIAN OMUSINA": "CHRISTIAN OMUSINA",
  "AGARET MARU": "AGOROT ATEM"
};

const COLS15 = [
  "eng1", "eng2", "engTot", "kis1", "kis2", "kisTot", "maths",
  "is1", "is2", "isTot", "sst", "cre", "agric", "pt", "ca"
];

function norm(s) {
  const n = normalizeName(String(s || ""));
  return NAME_ALIASES[n] ? normalizeName(NAME_ALIASES[n]) : n;
}

function cap(v) {
  if (v == null || v === "" || v === "-") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n >= 100) return MAX_MARK;
  return Math.round(n * 100) / 100;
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
    else if (d.length === 5) marks.push(Number(d.slice(0, 3)), Number(d.slice(3)));
    else marks.push(Number(d));
  }
  return marks.map((n) => cap(n)).filter((n) => n != null);
}

function parseMarksUsingAdmission(admissionNumber, marksPart) {
  const clean = String(marksPart || "").replace(/\s+/g, "").toUpperCase();
  const adm = String(admissionNumber || "").trim().toUpperCase();
  if (adm && clean.includes(adm)) {
    return parseMarksTail(clean.slice(clean.indexOf(adm) + adm.length));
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
  return { stream, name, marksPart: afterStream.slice(admMatch.index) };
}

function parsePdfRowsWholeSchool(text) {
  const normText = String(text || "").replace(/\s+/g, " ");
  const segments = normText.split(/(?=(?:\d+\s+)?Grade\s+9\s+(?:Blue|Orange|Violet|Yellow)\s*)/i);
  const seen = new Map();
  for (const seg of segments) {
    const row = extractRowFromSegment(seg);
    if (!row) continue;
    const alias = NAME_ALIASES[norm(row.name)] || row.name;
    const key = `${row.stream}|${norm(alias)}`;
    const prev = seen.get(key);
    if (!prev || String(row.marksPart || "").length > String(prev.marksPart || "").length) {
      seen.set(key, { ...row, name: norm(alias), source: "whole-school" });
    }
  }
  return seen;
}

function marksFromWholeSchoolRow(row, lin) {
  if (!row?.marksPart) return {};
  const nums = parseMarksUsingAdmission(lin, row.marksPart);
  const out = {};
  COLS15.forEach((k, i) => {
    if (nums[i] != null) out[k] = nums[i];
  });
  return sanitizeMarks(out);
}

async function loadWholeSchoolAuthority() {
  const merged = new Map();
  for (const pdfPath of WHOLE_SCHOOL_PDFS) {
    if (!fs.existsSync(pdfPath)) continue;
    const parsed = await pdf(fs.readFileSync(pdfPath));
    const rows = parsePdfRowsWholeSchool(parsed.text);
    for (const [k, v] of rows) {
      const prev = merged.get(k);
      if (!prev || String(v.marksPart || "").length > String(prev.marksPart || "").length) merged.set(k, v);
    }
  }
  return merged;
}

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
        if (l.mark != null && l.mark <= 50) marks.eng1 = cap(l.mark);
        else if (l.mark != null) marks.engTot = cap(l.mark);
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
  return sanitizeMarks(marks);
}

function loadZonalAuthorityFromFile(jsonPath, label) {
  if (!fs.existsSync(jsonPath)) return new Map();
  const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const map = new Map();
  for (const [name, row] of Object.entries(data.byName || {})) {
    map.set(norm(name), { marks: row.marks || {}, gender: row.gender, source: label });
  }
  return map;
}

function fieldQuality(field, val, allMarks) {
  const v = cap(val);
  if (v == null) return -1;
  if (field === "is1" || field === "is2" || field === "eng1" || field === "eng2" || field === "kis1" || field === "kis2") {
    const pair = field.startsWith("is") ? ["is1", "is2"] : field.startsWith("eng") ? ["eng1", "eng2"] : ["kis1", "kis2"];
    const a = cap(allMarks[pair[0]]);
    const b = cap(allMarks[pair[1]]);
    if (a != null && b != null && a + b > MAX_MARK) return -5;
    if (v > 70 && field.startsWith("is")) return -3;
  }
  if (field === "sst" && v < 12) return -10;
  if (field === "cre" && v < 12) return -10;
  if ((field === "pt" || field === "agric" || field === "ca") && v < 50 && cap(allMarks.sst) >= 85) return -8;
  return v;
}

async function loadAllZonalAuthority() {
  const merged = new Map();
  for (const pdfPath of ZONAL_PDFS) {
    if (!pdfPath || !fs.existsSync(pdfPath)) continue;
    const label = path.basename(pdfPath);
    spawnSync(process.execPath, [path.join(__dirname, "parse-g9-zonal-pdf-authority.js"), pdfPath], { stdio: "pipe" });
    const authPath = path.join(DATA, "g9-zonal-pdf-authority.json");
    if (!fs.existsSync(authPath)) continue;
    const data = JSON.parse(fs.readFileSync(authPath, "utf8"));
    for (const [name, row] of Object.entries(data.byName || {})) {
      const nk = norm(name);
      const sanitized = sanitizeMarks(row.marks || {});
      const prev = merged.get(nk) || { marks: {}, gender: row.gender, source: label };
      for (const f of COLS15) {
        const v = sanitized[f];
        if (v == null) continue;
        const q = fieldQuality(f, v, sanitized);
        const pq = fieldQuality(f, prev.marks[f], prev.marks);
        if (pq < 0 || q > pq) {
          prev.marks[f] = v;
        }
      }
      if (row.gender) prev.gender = row.gender;
      prev.source = label;
      merged.set(nk, prev);
    }
  }
  return merged;
}

function validPart(v) {
  const n = cap(v);
  return n != null ? n : null;
}

function compositeOk(pp1, pp2, tot) {
  const a = cap(pp1);
  const b = cap(pp2);
  const t = cap(tot);
  if (a != null && b != null && a + b > MAX_MARK) return false;
  if (a != null && b != null && t != null && Math.abs(a + b - t) > 1) return false;
  return true;
}

function pickField(sources, field) {
  for (const src of sources) {
    const v = cap(src?.marks?.[field]);
    if (v != null) return { val: v, source: src.source || "unknown" };
  }
  return { val: null, source: null };
}

function sanitizeMarks(m) {
  const out = { ...m };
  const fixComposite = (p1, p2, tot) => {
    const a = cap(out[p1]);
    const b = cap(out[p2]);
    let t = cap(out[tot]);
    if (a != null && b != null && a + b > MAX_MARK) {
      const cands = [a, b, t].filter((v) => v != null && v <= MAX_MARK);
      out[p1] = null;
      out[p2] = null;
      out[tot] = cands.find((v) => v >= 30) || cands[0] || null;
    } else if (a != null && b != null) {
      out[p1] = a;
      out[p2] = b;
      out[tot] = Math.min(MAX_MARK, Math.round(a + b));
    } else if (a != null && b == null && t != null && a > t) {
      out[p1] = null;
      out[tot] = t;
    } else if (a == null && b != null && t != null && b > t) {
      out[p2] = null;
      out[tot] = t;
    }
    if (cap(out[p1]) != null && cap(out[p2]) != null && cap(out[tot]) != null) {
      const sum = cap(out[p1]) + cap(out[p2]);
      if (Math.abs(sum - cap(out[tot])) > 1) out[tot] = Math.min(MAX_MARK, sum);
    }
  };
  fixComposite("eng1", "eng2", "engTot");
  fixComposite("kis1", "kis2", "kisTot");
  fixComposite("is1", "is2", "isTot");
  for (const f of COLS15) {
    const v = cap(out[f]);
    if (v != null && v < 5 && !f.endsWith("Tot") && f !== "maths") {
      /* keep low PP marks — valid */
    }
    out[f] = v;
  }
  if (out.sst != null && out.sst < 12) out.sst = null;
  if (out.pt != null && out.pt < 50 && cap(out.sst) >= 85 && cap(out.cre) >= 80) out.pt = null;
  if (out.agric != null && out.agric < 50 && cap(out.sst) >= 85) out.agric = null;
  if (out.is1 != null && out.is2 == null && out.isTot != null && out.is1 === out.isTot) out.is1 = null;
  if (out.is2 != null && out.is1 == null && out.isTot != null && out.is2 === out.isTot) out.is2 = null;
  return out;
}

function scoreMarkSet(m) {
  const s = sanitizeMarks(m);
  let score = 0;
  for (const f of COLS15) if (s[f] != null) score += 2;
  if (s.eng1 != null && s.eng2 != null && s.eng1 + s.eng2 <= MAX_MARK) score += 3;
  if (s.kis1 != null && s.kis2 != null && s.kis1 + s.kis2 <= MAX_MARK) score += 3;
  if (s.is1 != null && s.is2 != null && s.is1 + s.is2 <= MAX_MARK) score += 2;
  if (s.isTot != null && s.is1 == null && s.is2 == null) score += 1;
  if (s.sst != null && s.sst >= 15) score += 2;
  if (s.cre != null && s.cre >= 15) score += 2;
  return score;
}

function mergeLearnerMarks(sources) {
  let best = {};
  let bestScore = -1;
  let bestSource = "none";
  for (const src of sources) {
    if (!src?.marks) continue;
    const sc = scoreMarkSet(src.marks);
    if (sc > bestScore) {
      bestScore = sc;
      best = sanitizeMarks(src.marks);
      bestSource = src.source || "unknown";
    }
  }
  for (const src of sources) {
    if (!src?.marks) continue;
    const s = sanitizeMarks(src.marks);
    for (const f of COLS15) {
      if (best[f] == null && s[f] != null) best[f] = s[f];
    }
  }
  best = sanitizeMarks(best);
  const srcUsed = {};
  for (const f of COLS15) if (best[f] != null) srcUsed[f] = bestSource;
  return { marks: best, srcUsed };
}

function grandTotal(marks) {
  const parts = ["engTot", "kisTot", "maths", "isTot", "sst", "cre", "agric", "ca", "pt"];
  let sum = 0;
  let any = false;
  for (const p of parts) {
    const v = cap(marks[p]);
    if (v != null) { sum += v; any = true; }
  }
  return any ? Math.round(sum * 100) / 100 : null;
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
  return entries.slice(0, 268);
}

async function upsertMark(batchId, learnerId, regId, la, marks) {
  await query(
    `INSERT INTO exam_marks_records
     (institution_id, batch_id, learner_id, candidate_registration_id, learning_area, marks, entered_by, status, metadata_json)
     VALUES (?,?,?,?,?,?,?,'entered',?)
     ON DUPLICATE KEY UPDATE marks=VALUES(marks), special_code=NULL, status='entered', updated_at=NOW(), metadata_json=VALUES(metadata_json)`,
    [JOEL, batchId, learnerId, regId, la, marks, USER_ID,
      JSON.stringify({ source: "g9-comprehensive-reconcile-batch56", at: new Date().toISOString() })]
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

(async () => {
  console.log(`[g9-reconcile] Comprehensive merge ${dryRun ? "DRY-RUN" : "APPLY"}`);

  const register = loadRegister();
  console.log(`[g9-reconcile] Register learners: ${register.length}`);

  const zonal = await loadAllZonalAuthority();
  const wholeSchool = await loadWholeSchoolAuthority();
  console.log(`[g9-reconcile] Zonal names: ${zonal.size}, Whole-school names: ${wholeSchool.size}`);

  const learners = await query(
    `SELECT id, full_name, stream, admission_number, gender FROM learners
     WHERE institution_id=? AND status='Active' AND grade='Grade 9'`,
    [JOEL]
  );

  const dbMarksAll = await query(
    `SELECT learner_id, learning_area, marks FROM exam_marks_records WHERE institution_id=? AND batch_id=?`,
    [JOEL, BATCH]
  );
  const dbByLearner = new Map();
  for (const r of dbMarksAll) {
    if (!dbByLearner.has(r.learner_id)) dbByLearner.set(r.learner_id, {});
    dbByLearner.get(r.learner_id)[r.learning_area] = cap(r.marks);
  }

  const LA_TO_FIELD = Object.fromEntries(Object.entries(FIELD_TO_LA).map(([f, la]) => [la, f]));

  const mergedRows = [];
  const report = { missing: [], applied: 0, capped: 0, notInDb: [] };

  for (const entry of register) {
    const nk = norm(entry.name);
    const key = `${entry.stream}|${nk}`;
    const pool = learners.filter((l) => String(l.stream).toLowerCase() === entry.stream.toLowerCase());
    let learner = pool.find((l) => norm(l.full_name) === nk);
    if (!learner) learner = matchParsedLearnerToDb({ full_name: entry.name, stream: entry.stream }, pool);

    const dbMarks = {};
    if (learner) {
      const raw = dbByLearner.get(learner.id) || {};
      for (const [la, v] of Object.entries(raw)) {
        const f = LA_TO_FIELD[la];
        if (f && v != null) dbMarks[f] = v;
      }
    } else {
      report.notInDb.push({ stream: entry.stream, name: entry.name, lin: entry.lin });
    }

    const wsRow = wholeSchool.get(key);
    const wsMarks = wsRow ? marksFromWholeSchoolRow(wsRow, entry.lin || learner?.admission_number) : {};
    const photoMarks = loadPhotoAuthorityForKey(entry.stream, nk);

    const sources = [
      { marks: zonal.get(nk)?.marks || {}, source: zonal.get(nk)?.source || "zonal-pdf" },
      { marks: wsMarks, source: "whole-school" },
      { marks: photoMarks, source: "photo" },
      { marks: dbMarks, source: "db" }
    ].filter((s) => s.marks && Object.keys(s.marks).some((k) => s.marks[k] != null));

    // Prefer whole-school when zonal composite clearly misaligned
    for (const src of sources) {
      if (!src?.marks) continue;
      const m = src.marks;
      if ((m.is1 != null && m.is2 != null && m.is1 + m.is2 > MAX_MARK)
        || (m.eng1 != null && m.eng2 != null && m.eng1 + m.eng2 > MAX_MARK)) {
        src._penalize = true;
      }
    }
    sources.sort((a, b) => {
      if (a._penalize && !b._penalize) return 1;
      if (!a._penalize && b._penalize) return -1;
      return scoreMarkSet(b.marks || {}) - scoreMarkSet(a.marks || {});
    });

    const { marks, srcUsed } = mergeLearnerMarks(sources);
    const total = grandTotal(marks);
    const missingFields = COLS15.filter((f) => marks[f] == null);

    if (missingFields.length) {
      report.missing.push({ rank: 0, stream: entry.stream, name: entry.name, missing: missingFields, inDb: !!learner });
    }

    mergedRows.push({
      registerNo: entry.no,
      stream: entry.stream,
      name: entry.name,
      gender: learner?.gender || zonal.get(nk)?.gender || null,
      learner_id: learner?.id || null,
      marks: {
        eng_pp1: marks.eng1 ?? null,
        eng_pp2: marks.eng2 ?? null,
        eng_total: marks.engTot ?? null,
        kis_pp1: marks.kis1 ?? null,
        kis_pp2: marks.kis2 ?? null,
        kis_total: marks.kisTot ?? null,
        maths: marks.maths ?? null,
        int_pp1: marks.is1 ?? null,
        int_pp2: marks.is2 ?? null,
        int_total: marks.isTot ?? null,
        sst: marks.sst ?? null,
        cre: marks.cre ?? null,
        agric: marks.agric ?? null,
        ca: marks.ca ?? null,
        pre_tec: marks.pt ?? null,
        grand_total: total
      },
      sources: srcUsed,
      missing_count: missingFields.length
    });
  }

  mergedRows.sort((a, b) => (b.marks.grand_total || 0) - (a.marks.grand_total || 0));
  mergedRows.forEach((r, i) => { r.rank = i + 1; });

  if (!dryRun) {
    for (const row of mergedRows) {
      if (!row.learner_id) continue;
      await query(
        `DELETE FROM exam_marks_records WHERE institution_id=? AND batch_id=? AND learner_id=?`,
        [JOEL, BATCH, row.learner_id]
      );
      const regId = await ensureReg(BATCH, { id: row.learner_id, full_name: row.name, admission_number: "" }, row.stream);
      const m = row.marks;
      const pairs = [
        ["English Grammar", m.eng_pp1],
        ["English Composition", m.eng_pp2],
        ["English Literature", m.eng_total],
        ["Kiswahili Lugha", m.kis_pp1],
        ["Kiswahili Insha", m.kis_pp2],
        ["Kiswahili Jumla", m.kis_total],
        ["Mathematics", m.maths],
        ["Integrated Science Paper 1", m.int_pp1],
        ["Integrated Science Paper 2", m.int_pp2],
        ["Integrated Science", m.int_total],
        ["Social Studies", m.sst],
        ["Christian Religious Education", m.cre],
        ["Agriculture and Nutrition", m.agric],
        ["Creative Arts and Sports", m.ca],
        ["Pre-Technical Studies", m.pre_tec]
      ];
      for (const [la, val] of pairs) {
        if (val == null) continue;
        await upsertMark(BATCH, row.learner_id, regId, la, val);
        for (const alias of LA_ALIASES[la] || []) {
          await upsertMark(BATCH, row.learner_id, regId, alias, val);
        }
        report.applied += 1;
      }
    }
  }

  fs.mkdirSync(DATA, { recursive: true });
  const listPath = OUT_LIST;
  const reportPath = OUT_REPORT;
  try {
    fs.writeFileSync(listPath, JSON.stringify({
      generated_at: new Date().toISOString(),
      register_count: register.length,
      ranked_learners: mergedRows
    }, null, 2));
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  } catch (e) {
    const fallback = "/tmp/g9-comprehensive-marks-list.json";
    fs.writeFileSync(fallback, JSON.stringify({
      generated_at: new Date().toISOString(),
      register_count: register.length,
      ranked_learners: mergedRows
    }, null, 2));
    console.log(`[g9-reconcile] Wrote list to ${fallback} (${e.message})`);
  }

  console.log(`\n[g9-reconcile] Ranked list → ${OUT_LIST}`);
  console.log(`[g9-reconcile] Missing gaps: ${report.missing.length} learners with gaps`);
  console.log(`[g9-reconcile] Not in DB: ${report.notInDb.length}`);
  if (!dryRun) console.log(`[g9-reconcile] Applied ${report.applied} mark field writes`);

  console.log("\n=== TOP 10 ===");
  mergedRows.slice(0, 10).forEach((r) => {
    console.log(`${r.rank}. ${r.name} (${r.stream}) — ${r.marks.grand_total ?? "—"}`);
  });

  const over99 = mergedRows.filter((r) => {
    const m = r.marks;
    const fields = ["eng_pp1", "eng_pp2", "eng_total", "kis_pp1", "kis_pp2", "kis_total", "maths", "int_pp1", "int_pp2", "int_total", "sst", "cre", "agric", "ca", "pre_tec"];
    return fields.some((f) => m[f] != null && Number(m[f]) >= 100);
  });
  console.log(`\n[g9-reconcile] Learners with mark>=100 in output: ${over99.length}`);

  if (!dryRun && rebuildMod) {
    console.log("\n[g9-reconcile] Rebuilding moderation...");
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
