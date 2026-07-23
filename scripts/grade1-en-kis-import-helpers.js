"use strict";
const fs = require("fs");
const { query } = require("../src/config/db");
const { filterRowByTableColumns } = require("../src/utils/tableColumns");

const GRADE = "Grade 1";
const VPS_EN_PDF = "/var/www/imis/uploads/gramma-grade1.pdf";
const VPS_KIS_PDF = "/var/www/imis/uploads/kiswahili-grade1.pdf";

const CREATE_MISSING_PDF_NAMES = new Set(["FINLEY DAREN", "JOY SHANTEL", "SCARLET PINKET"]);
const PROMOTE_TO_GRADE1_PDF_NAMES = new Set(["CYNTHIA ADHIAMBO"]);
const FUZZY_MATCH_PDF_NAMES = new Set(["ANDRIAN OMONDI", "ADRIAN OMONDI", "HIMAYA KATIBA", "JOY PRECIOUS"]);

function resolvePdfPath(envValue, vpsPath, localDefault) {
  if (envValue) return envValue;
  if (fs.existsSync(vpsPath)) return vpsPath;
  return localDefault;
}

function titleCaseStream(s) {
  const lower = String(s || "").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function titleCaseName(name, normalizeName) {
  return normalizeName(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => titleCaseStream(part))
    .join(" ");
}

function nameTokens(name, normalizeName) {
  return normalizeName(name).split(/\s+/).filter((t) => t.length > 1);
}

function scoreNameMatch(wantName, candidateName, normalizeName) {
  const want = nameTokens(wantName, normalizeName);
  const cand = nameTokens(candidateName, normalizeName);
  if (!want.length || !cand.length) return 0;
  if (normalizeName(wantName) === normalizeName(candidateName)) return 1;
  const wantSet = new Set(want);
  let shared = 0;
  cand.forEach((t) => {
    if (wantSet.has(t)) shared += 1;
  });
  let score = shared / Math.max(want.length, cand.length);
  if (want[want.length - 1] === cand[cand.length - 1]) score += 0.2;
  if (want[0] === cand[0]) score += 0.05;
  return Math.min(1, score);
}

function learnerRecordFromRow(r, gradeOverride) {
  return {
    learner_id: Number(r.id),
    full_name: r.full_name,
    admission_number: String(r.admission_number || "").trim(),
    grade: gradeOverride || r.grade || r.form_name || GRADE,
    stream: r.stream || ""
  };
}

function registerLearnerMaps(rec, byName, byAdm, normalizeName) {
  byName.set(normalizeName(rec.full_name), rec);
  if (rec.admission_number) {
    byAdm.set(rec.admission_number.toUpperCase(), rec);
    byAdm.set(rec.admission_number.replace(/^LIN-/i, ""), rec);
  }
}

function findLearnerFuzzy(pdfName, stream, allLearners, normalizeName, minScore = 0.55) {
  let best = null;
  let bestScore = 0;
  const aliasName = String(pdfName || "").replace(/\bANDRIAN\b/gi, "ADRIAN");
  for (const row of allLearners) {
    let score = scoreNameMatch(aliasName, row.full_name, normalizeName);
    if (stream && row.stream && String(stream).toLowerCase() === String(row.stream).toLowerCase()) {
      score += 0.08;
    }
    if (score > bestScore) {
      bestScore = score;
      best = row;
    }
  }
  if (best && bestScore >= minScore) return { learner: best, score: bestScore };
  return null;
}

function guessLinAdmission(digitBlob, byAdm, findLearnerByAdmDigits) {
  const hit = findLearnerByAdmDigits(digitBlob, byAdm);
  if (hit?.admNo) return hit.admNo;
  const digits = String(digitBlob || "").replace(/X$/i, "");
  for (let len = Math.min(6, digits.length); len >= 4; len -= 1) {
    const cand = "LIN-" + digits.slice(0, len);
    const key = cand.replace(/^LIN-/i, "");
    if (!byAdm.has(cand) && !byAdm.has(key) && !byAdm.has(cand.toUpperCase())) {
      return cand;
    }
  }
  return "LIN-" + digits.slice(0, Math.min(6, digits.length));
}

async function loadInstitutionLearners(institutionId) {
  return query(
    "SELECT id, full_name, admission_number, grade, form_name, stream FROM learners WHERE institution_id=?",
    [institutionId]
  ).catch(() => []);
}

async function createGrade1Learner(institutionId, pdfName, stream, digitBlob, byAdm, dryRun, normalizeName, findLearnerByAdmDigits) {
  const admissionNumber = guessLinAdmission(digitBlob, byAdm, findLearnerByAdmDigits);
  const tokens = nameTokens(pdfName, normalizeName);
  const fullName = titleCaseName(pdfName, normalizeName);
  const admDigits = String(admissionNumber || "").replace(/^LIN-/i, "").padStart(6, "0");
  const base = {
    institution_id: institutionId,
    full_name: fullName,
    first_name: titleCaseStream(tokens[0] || ""),
    middle_name: tokens.length > 2 ? titleCaseStream(tokens.slice(1, -1).join(" ")) : "",
    last_name: titleCaseStream(tokens[tokens.length - 1] || tokens[0] || ""),
    admission_number: admissionNumber,
    birth_certificate_number: `BC/JOC/G1/${admDigits}`,
    upi_number: admissionNumber,
    assessment_number: admissionNumber,
    date_of_admission: "2026-01-06",
    grade: GRADE,
    form_name: GRADE,
    stream: stream || "Orange",
    gender: "Female",
    nationality: "Kenyan",
    status: "Active",
    year_joined: 2026,
    term_joined: "Term 1"
  };
  if (dryRun) {
    return {
      learner_id: 0,
      full_name: fullName,
      admission_number: admissionNumber,
      grade: GRADE,
      stream: base.stream
    };
  }
  const insertRow = await filterRowByTableColumns("learners", base);
  const cols = Object.keys(insertRow);
  const placeholders = cols.map(() => "?").join(", ");
  const res = await query(
    "INSERT INTO learners (" + cols.join(", ") + ") VALUES (" + placeholders + ")",
    cols.map((c) => insertRow[c])
  );
  return {
    learner_id: Number(res.insertId),
    full_name: fullName,
    admission_number: admissionNumber,
    grade: GRADE,
    stream: base.stream
  };
}

async function promoteLearnerToGrade1(learnerId, stream, admissionNumber, dryRun) {
  if (dryRun) return;
  await query(
    "UPDATE learners SET grade=?, form_name=?, stream=?, admission_number=COALESCE(NULLIF(?, ''), admission_number) WHERE id=?",
    [GRADE, GRADE, stream || "Orange", admissionNumber || "", learnerId]
  );
}

async function loadLearnerMaps(institutionId, normalizeName) {
  const institutionRows = await loadInstitutionLearners(institutionId);
  const rows = institutionRows.filter(
    (r) => r.grade === GRADE || r.form_name === GRADE || /^Grade 1/i.test(String(r.grade || ""))
  );
  const byName = new Map();
  const byAdm = new Map();
  institutionRows.forEach((r) => {
    registerLearnerMaps(learnerRecordFromRow(r, r.grade || r.form_name || GRADE), byName, byAdm, normalizeName);
  });
  rows.forEach((r) => registerLearnerMaps(learnerRecordFromRow(r, GRADE), byName, byAdm, normalizeName));
  return { byName, byAdm, total: rows.length, allLearners: institutionRows };
}

async function ensureImportLearners(rows, institutionId, byName, byAdm, allLearners, dryRun, deps) {
  const actions = [];
  const seen = new Set();
  for (const row of rows) {
    const key = deps.normalizeName(row.name) + "|" + row.stream;
    if (seen.has(key)) continue;
    seen.add(key);
    const resolved = deps.resolveMarksForRow(row, byName, byAdm, allLearners);
    if (resolved.learner) continue;

    const pdfName = deps.normalizeName(row.name);
    if (PROMOTE_TO_GRADE1_PDF_NAMES.has(pdfName)) {
      const fuzzy = findLearnerFuzzy(row.name, row.stream, allLearners, deps.normalizeName);
      if (fuzzy?.learner) {
        const adm = guessLinAdmission(row.digit_blob, byAdm, deps.findLearnerByAdmDigits);
        await promoteLearnerToGrade1(fuzzy.learner.id, row.stream, adm, dryRun);
        const rec = learnerRecordFromRow({ ...fuzzy.learner, stream: row.stream, admission_number: adm }, GRADE);
        registerLearnerMaps(rec, byName, byAdm, deps.normalizeName);
        actions.push({ action: "promote_grade1", name: pdfName, learner_id: rec.learner_id, admission_number: rec.admission_number });
        continue;
      }
    }

    if (CREATE_MISSING_PDF_NAMES.has(pdfName)) {
      const created = await createGrade1Learner(
        institutionId,
        row.name,
        row.stream,
        row.digit_blob,
        byAdm,
        dryRun,
        deps.normalizeName,
        deps.findLearnerByAdmDigits
      );
      registerLearnerMaps(created, byName, byAdm, deps.normalizeName);
      if (!dryRun && created.learner_id) {
        allLearners.push({
          id: created.learner_id,
          full_name: created.full_name,
          admission_number: created.admission_number,
          grade: GRADE,
          form_name: GRADE,
          stream: created.stream
        });
      }
      actions.push({ action: "created", name: pdfName, learner_id: created.learner_id, admission_number: created.admission_number });
      continue;
    }

    const fuzzyMin = FUZZY_MATCH_PDF_NAMES.has(pdfName) ? 0.42 : 0.55;
    const fuzzy = findLearnerFuzzy(row.name, row.stream, allLearners, deps.normalizeName, fuzzyMin);
    if (fuzzy?.learner) {
      const rec = learnerRecordFromRow(fuzzy.learner, GRADE);
      registerLearnerMaps(rec, byName, byAdm, deps.normalizeName);
      actions.push({ action: "fuzzy_match", name: pdfName, matched: rec.full_name, score: fuzzy.score, learner_id: rec.learner_id });
    }
  }
  return actions;
}

module.exports = {
  GRADE,
  VPS_EN_PDF,
  VPS_KIS_PDF,
  resolvePdfPath,
  learnerRecordFromRow,
  registerLearnerMaps,
  findLearnerFuzzy,
  loadLearnerMaps,
  ensureImportLearners
};
