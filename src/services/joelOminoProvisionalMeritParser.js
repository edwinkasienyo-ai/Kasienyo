"use strict";

const fs = require("fs");
const pdf = require("pdf-parse");
const {
  STREAM_MAP,
  STREAM_ORDER,
  GRADE_9_HEADSTART_SUBJECTS,
  normalizeName,
  splitNameParts,
  parseCompositeGradeScoresFromDigits,
  parseScoresFromDigits,
  mergeLearnerRows
} = require("./joelOminoPdfParser");

const PDF_BASE = process.env.JOEL_OMINO_PDF_DIR || "C:/Users/PSC-0013/Downloads";

const MT_SUBJECTS_BY_GRADE = {
  1: [
    "English Grammar", "English Reading", "English Literature",
    "Kiswahili Lugha", "Kiswahili Kusoma", "Kiswahili Jumla",
    "Mathematical Activities", "Integrated Learning Activities"
  ],
  2: [
    "English Grammar", "English Reading", "English Literature",
    "Kiswahili Lugha", "Kiswahili Kusoma", "Kiswahili Jumla",
    "Mathematical Activities", "Integrated Learning Activities"
  ],
  3: [
    "English Grammar", "English Reading", "English Literature",
    "Kiswahili Lugha", "Kiswahili Kusoma", "Kiswahili Jumla",
    "Mathematical Activities", "Integrated Learning Activities"
  ],
  4: [
    "English/KSL", "Kiswahili/KSL", "Mathematics", "Science and Technology",
    "Agriculture and Nutrition", "Social Studies", "Religious Education", "Creative Arts"
  ],
  5: [
    "English/KSL", "Kiswahili/KSL", "Mathematics", "Science and Technology",
    "Agriculture and Nutrition", "Social Studies", "Religious Education", "Creative Arts"
  ],
  7: [...GRADE_9_HEADSTART_SUBJECTS],
  8: [...GRADE_9_HEADSTART_SUBJECTS],
  9: [...GRADE_9_HEADSTART_SUBJECTS]
};

const MT_PDF_FILES = {
  1: {
    Orange: `${PDF_BASE}/Grade 1 Orange Mini Merit List (1).pdf`,
    Yellow: `${PDF_BASE}/Grade 1 Yellow Mini Merit List (1).pdf`,
    Violet: `${PDF_BASE}/Grade 1 Violet Mini Merit List (1).pdf`
  },
  2: `${PDF_BASE}/Grade 2 Provisional Merit List.pdf`,
  3: `${PDF_BASE}/Grade 3 Provisional Merit List.pdf`,
  4: `${PDF_BASE}/Grade 4 Provisional Merit List.pdf`,
  5: `${PDF_BASE}/Grade 5 Provisional Merit List.pdf`,
  7: `${PDF_BASE}/Grade 7 Provisional Merit List.pdf`,
  8: `${PDF_BASE}/Grade 8 Provisional Merit List.pdf`,
  9: `${PDF_BASE}/Grade 9 Provisional Merit List (3).pdf`
};

function subjectsForGrade(gradeNum) {
  return MT_SUBJECTS_BY_GRADE[gradeNum] || MT_SUBJECTS_BY_GRADE[9];
}

function parseStreamLetter(ch) {
  return STREAM_MAP[String(ch || "").toUpperCase()] || null;
}

function isHeaderOrSkip(line) {
  if (!line || line.length < 1) return true;
  return /JOEL OMINO|PROVISIONAL|MERIT LIST|PERFORMANCE|OFFICIAL|Scan to Verify|SERIAL|BATCH NO|DATE PRINTED|PRINTED BY|USER ROLE|IP ADDRESS|SYSTEM|STATUS|ACADEMIC YEAR|EXAM TYPE|EXAM BATCH|GRADES COVERED|TOTAL CLASSES|TOTAL ENROLLED|TOTAL SAT|TOTAL ABSENT|CURRICULUM|FILTERED MEAN|SCHOOL EE|ATTENDANCE|COMPLETION|LEARNERS ASSESSED|GENERAL PERFORMANCE|No\.LEARNER|LITERACYKIS|ENGKSWMAT|GRMCOMPTOT|GRMREADTOT|TOTALPLPT|PLPTSSTGD|▸ GRADE|^No\./i.test(line);
}

function isNamePart(line) {
  return /^[A-Z][A-Z\s\-'\.]+$/.test(line) && !/\d/.test(line) && line.length >= 2 && !isHeaderOrSkip(line);
}

function splitMarksLine(line) {
  const raw = String(line || "").trim();
  const m = raw.match(/^([BYOV])(\d+)(EE|ME|AE|BE)(\d+(?:\.\d+)?)?(\d*)$/i);
  if (!m) return null;
  const streamLetter = m[1].toUpperCase();
  const digitsAll = m[2];
  let paperTotal = null;
  let position = null;
  if (m[5]) position = Number(m[5]);
  if (digitsAll.length >= 5) {
    paperTotal = Number(digitsAll.slice(-3));
    if (!Number.isFinite(paperTotal) || paperTotal < 50) paperTotal = null;
  }
  const marksDigits = paperTotal != null ? digitsAll.slice(0, -3) : digitsAll;
  return { streamLetter, marksDigits, paperTotal, position, raw };
}

function splitInlineRankRow(line) {
  const raw = String(line || "").trim();
  const m = raw.match(/^(\d{1,3})([A-Z][A-Z\s\-'\.]+?)([BYOV])(\d+)(EE|ME|AE|BE)(\d+(?:\.\d+)?)?(\d*)$/i);
  if (!m) return null;
  const marks = splitMarksLine(`${m[3]}${m[4]}${m[5]}${m[6] || ""}${m[7] || ""}`);
  if (!marks) return null;
  return {
    rank: Number(m[1]),
    name: normalizeName(m[2]),
    ...marks
  };
}

function parseMarksFromDigitRun(digits, gradeNum, paperTotal = null) {
  const gradeLabel = `Grade ${gradeNum}`;
  const subjects = subjectsForGrade(gradeNum);
  const n = subjects.length;
  if (gradeNum >= 7) {
    const parsed = parseCompositeGradeScoresFromDigits(digits, n, gradeLabel, subjects);
    if (parsed) return parsed;
  }
  const parsed = parseScoresFromDigits(digits, [n, n - 1, n + 1, n + 2]);
  if (parsed && paperTotal != null) parsed.total = paperTotal;
  return parsed;
}

function buildLearnerRow(gradeNum, streamLetter, nameParts, marksInfo, forcedStream) {
  const stream = forcedStream || parseStreamLetter(streamLetter) || "Orange";
  const fullName = normalizeName(nameParts.join(" "));
  if (!fullName || fullName.length < 3 || isHeaderOrSkip(fullName)) return null;
  const parsed = parseMarksFromDigitRun(marksInfo.marksDigits, gradeNum, marksInfo.paperTotal);
  const sectionSubjects = subjectsForGrade(gradeNum);
  const subjectMarks = {};
  if (parsed?.marks) {
    parsed.marks.forEach((mark, idx) => {
      subjectMarks[sectionSubjects[idx] || `Subject ${idx + 1}`] = mark;
    });
  }
  if (!Object.keys(subjectMarks).length) return null;
  const total = parsed?.total ?? marksInfo.paperTotal;
  return {
    grade: `Grade ${gradeNum}`,
    grade_num: gradeNum,
    stream,
    stream_letter: streamLetter,
    full_name: fullName,
    ...splitNameParts(fullName),
    subject_marks: subjectMarks,
    total,
    position: parsed?.position ?? marksInfo.position,
    mean: sectionSubjects.length && total
      ? Math.round((total / sectionSubjects.length) * 10) / 10
      : parsed?.mean ?? null,
    parsed: true
  };
}

function preprocessProvisionalMeritText(rawText = "", gradeHint = null) {
  const lines = String(rawText || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const rows = [];
  const gradeNum = gradeHint != null ? Number(gradeHint) : null;
  let started = false;
  let pendingRank = null;
  let pendingNames = [];

  function resetPending() {
    pendingRank = null;
    pendingNames = [];
  }

  function pushRow(streamLetter, names, marksInfo) {
    const row = buildLearnerRow(gradeNum, streamLetter, names, marksInfo, null);
    if (row) rows.push(row);
    resetPending();
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/▸ GRADE|All Learners/i.test(line)) {
      started = true;
      resetPending();
      continue;
    }
    if (isHeaderOrSkip(line)) continue;
    if (!started) continue;

    const inline = splitInlineRankRow(line);
    if (inline) {
      pushRow(inline.streamLetter, [inline.name], inline);
      continue;
    }

    const marksOnly = splitMarksLine(line);
    if (marksOnly && pendingNames.length) {
      pushRow(marksOnly.streamLetter, pendingNames, marksOnly);
      continue;
    }

    if (/^[BYOV]$/.test(line) && pendingNames.length) {
      const marksLine = lines[i + 1] || "";
      const totalLine = lines[i + 2] || "";
      if (/^\d{8,}$/.test(marksLine)) {
        let paperTotal = null;
        const tm = String(totalLine).match(/^(\d{2,4})/);
        if (tm) paperTotal = Number(tm[1]);
        pushRow(line, pendingNames, {
          streamLetter: line,
          marksDigits: marksLine,
          paperTotal,
          position: null
        });
        i += /^\d{2,4}(EE|ME|AE|BE)/i.test(totalLine) ? 2 : 1;
        continue;
      }
      const marksInfo = splitMarksLine(marksLine);
      if (marksInfo) {
        pushRow(line, pendingNames, marksInfo);
        i += 1;
        continue;
      }
    }

    if (/^\d{1,3}$/.test(line) && Number(line) <= 400) {
      pendingRank = Number(line);
      pendingNames = [];
      continue;
    }

    if (pendingRank != null && isNamePart(line)) {
      pendingNames.push(line);
    }
  }

  return rows;
}

async function extractPdfText(filePath) {
  const buf = fs.readFileSync(filePath);
  const data = await pdf(buf);
  return data.text || "";
}

async function parseProvisionalMeritPdf(gradeNum, filePath, options = {}) {
  if (!fs.existsSync(filePath)) throw new Error(`Provisional merit PDF not found: ${filePath}`);
  const text = await extractPdfText(filePath);
  let rows = preprocessProvisionalMeritText(text, gradeNum);
  if (options.forcedStream) rows = rows.map((r) => ({ ...r, stream: options.forcedStream }));
  rows = rows.filter((r) => Object.keys(r.subject_marks || {}).length > 0);
  const merged = mergeLearnerRows(rows.map((r) => ({ ...r, grade_num: gradeNum, grade: `Grade ${gradeNum}` })), gradeNum);
  return { grade: gradeNum, file: filePath, stream: options.forcedStream || null, learners: merged, learner_count: merged.length };
}

async function parseAllMidTermProvisionalPdfs(options = {}) {
  const files = options.files || MT_PDF_FILES;
  const grades = {};
  const summary = { by_grade: {}, by_grade_stream: {}, total_learners: 0, parse_warnings: [] };

  for (const [gradeKey, spec] of Object.entries(files)) {
    const gradeNum = Number(gradeKey);
    if (gradeNum === 6) {
      summary.parse_warnings.push("Grade 6 Mid Term skipped (no PDF supplied).");
      continue;
    }
    if (typeof spec === "string") {
      if (!fs.existsSync(spec)) {
        summary.parse_warnings.push(`Missing Grade ${gradeNum} file: ${spec}`);
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const parsed = await parseProvisionalMeritPdf(gradeNum, spec);
      grades[gradeNum] = parsed;
      summary.by_grade[gradeNum] = parsed.learner_count;
      summary.total_learners += parsed.learner_count;
      continue;
    }
    if (spec && typeof spec === "object") {
      grades[gradeNum] = { grade: `Grade ${gradeNum}`, streams: {}, learners: [] };
      for (const [streamName, filePath] of Object.entries(spec)) {
        if (!fs.existsSync(filePath)) {
          summary.parse_warnings.push(`Missing Grade ${gradeNum} ${streamName}: ${filePath}`);
          continue;
        }
        // eslint-disable-next-line no-await-in-loop
        const parsed = await parseProvisionalMeritPdf(gradeNum, filePath, { forcedStream: streamName });
        grades[gradeNum].streams[streamName] = parsed;
        grades[gradeNum].learners.push(...parsed.learners);
        summary.by_grade_stream[`${gradeNum}:${streamName}`] = parsed.learner_count;
        summary.total_learners += parsed.learner_count;
      }
      summary.by_grade[gradeNum] = grades[gradeNum].learners.length;
    }
  }

  return { grades, summary, meta: { exam_session: "Mid Term", term: "Term 2", academic_year: "2026/2027" } };
}

module.exports = {
  MT_PDF_FILES,
  MT_SUBJECTS_BY_GRADE,
  parseProvisionalMeritPdf,
  parseAllMidTermProvisionalPdfs,
  preprocessProvisionalMeritText,
  STREAM_ORDER
};
