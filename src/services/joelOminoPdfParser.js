"use strict";

const fs = require("fs");
const path = require("path");
const pdf = require("pdf-parse");

const STREAM_MAP = {
  B: "Blue",
  Y: "Yellow",
  O: "Orange",
  V: "Violet"
};

const STREAM_ORDER = { Blue: 1, Orange: 2, Violet: 3, Yellow: 4 };

const PDF_BASE = process.env.JOEL_OMINO_PDF_DIR || "C:/Users/PSC-0013/Downloads";

const GRADE_FILES = {
  1: `${PDF_BASE}/GRADE ONE E T ONE 2026 (1).pdf`,
  2: `${PDF_BASE}/GRADE 2 E T ONE 2026 (1).pdf`,
  3: `${PDF_BASE}/GRADE 3 E T ONE 2026 (1).pdf`,
  4: `${PDF_BASE}/GRADE 4 E T ONE 2026 (1).pdf`,
  5: `${PDF_BASE}/GRADE FIVE 2026 E T0NE (1).pdf`,
  6: `${PDF_BASE}/GRADE 6 END TERM 1_260405_191325 (1).pdf`,
  7: `${PDF_BASE}/GRADE 7 END TERM 1 2026_260405_191210 (1).pdf`,
  8: `${PDF_BASE}/Copy of GRADE_EIGHT_ET_ONE_2026(1)_260405_191411 (1).pdf`,
  9: `${PDF_BASE}/Copy of GRADE_NINE_END TERM1 - Copy_260405_191252 (1).pdf`
};

const HEADSTART_FILES = {
  9: `${PDF_BASE}/GRADE NINE HEADSTART TERM 2 2026 (2).pdf`
};

/** Grade 9 Head Start Term 2 — 13 learning areas per row (GRM COMP TOT LUG INS JUM MATS INT AGRIC SST CRE C/A PRE). */
const GRADE_9_HEADSTART_SUBJECTS = [
  "English Grammar",
  "English Composition",
  "English Literature",
  "Kiswahili Lugha",
  "Kiswahili Insha",
  "Kiswahili Jumla",
  "Mathematics",
  "Integrated Science",
  "Agriculture",
  "Social Studies",
  "CRE",
  "Creative Arts",
  "Pre-Technical Studies"
];

/** Grade 9 End Term — same 13-subject column order as Head Start (GRM COMP TOT LUG INS JUM MAT INTS AGRIC SST CRE CA PT). */
const GRADE_9_END_TERM_SUBJECTS = [...GRADE_9_HEADSTART_SUBJECTS];

/** Subject labels per grade section (from PDF headers). */
const GRADE_SECTION_SUBJECTS = {
  1: [
    { match: /MATHSCREEN|TOTPOS/i, subjects: ["Mathematics", "English", "Kiswahili", "Environmental Activities", "CRE", "Creative Arts", "Music", "Physical Education"] },
    { match: /ENGLISHKISWAHILI/i, subjects: ["English Language", "Kiswahili Language"] }
  ],
  2: [
    { match: /GRAMREAD|LUGHAKUS|SCREENVIC/i, subjects: ["English Grammar", "English Reading", "Kiswahili Lugha", "Kiswahili Kusoma", "Mathematics", "Environmental Activities", "Creative Arts"] },
    { match: /GRNAMESMATHS/i, subjects: ["Mathematics", "English", "Kiswahili", "Environmental Activities", "CRE", "Creative Arts"] }
  ],
  3: [
    { match: /TOTPOS|TOTALPOS/i, subjects: ["English", "Kiswahili", "Mathematics", "Environmental Activities", "CRE", "Creative Arts", "Agriculture"] }
  ],
  4: [
    { match: /ENGTECHNUTR|SCI&AGRIC/i, subjects: ["English", "Kiswahili", "Mathematics", "Science & Technology", "Agriculture & Nutrition", "Social Studies", "CRE", "Creative Arts"] }
  ],
  5: [
    { match: /ENGKISWAMATH|SCI&TECH|SST\/CRE/i, subjects: ["English", "Kiswahili", "Mathematics", "Science & Technology", "Creative Arts", "Agriculture & Nutrition", "Social Studies", "CRE"] }
  ],
  6: [
    { match: /ENGKISWAMATH|SCIAGRI|SST\/CRT/i, subjects: ["English", "Kiswahili", "Mathematics", "Science & Technology", "Agriculture & Nutrition", "Creative Arts", "Social Studies", "CRE"] }
  ],
  7: [
    { match: /GRGRMCOMP|LUGINSH|PR\.TEC|TOTALPOS/i, subjects: ["English Grammar", "English Composition", "English Literature", "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla", "Mathematics", "Integrated Science", "Agriculture", "Social Studies", "CRE", "Creative Arts", "Pre-Technical Studies"] }
  ],
  8: [
    { match: /GRAMCOMP|LUGHAINSHA|MATHSINTAGRI/i, subjects: ["English Grammar", "English Composition", "English Literature", "Kiswahili Lugha", "Kiswahili Insha", "Kiswahili Jumla", "Mathematics", "Integrated Science", "Agriculture", "Social Studies", "CRE", "Creative Arts", "Pre-Technical Studies"] }
  ],
  9: [
    { match: /MAHTSINT|GRAMCOMP|GRNAMESGRAM|SPORTSTECH|LUGHAINSHA|TOTALPOS/i, subjects: GRADE_9_END_TERM_SUBJECTS }
  ]
};

function normalizeName(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .replace(/[^A-Z\s\-']/gi, "")
    .trim()
    .toUpperCase();
}

function splitNameParts(fullName) {
  const parts = normalizeName(fullName).split(" ").filter(Boolean);
  if (!parts.length) return { first_name: "Learner", last_name: "Unknown", full_name: "Learner Unknown" };
  if (parts.length === 1) return { first_name: parts[0], last_name: parts[0], full_name: parts[0] };
  return {
    first_name: parts[0],
    middle_name: parts.length > 2 ? parts.slice(1, -1).join(" ") : null,
    last_name: parts[parts.length - 1],
    full_name: parts.join(" ")
  };
}

function isSkipLine(line) {
  if (!line || line.length < 2) return true;
  if (/^#{2,}/.test(line)) return true;
  if (/JOEL OMINO|END TERM|HEADSTART|HEAD START|ASSESMENT|ASSESSMENT|COMBINED|P\.O\.|BOX|KISUMU/i.test(line)) return true;
  if (/^GRAND MEANSCORE|^POSITION\s+\d/i.test(line)) return true;
  if (/^GRAND TOTAL/i.test(line)) return true;
  if (/^GRADE\s+(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|\d)/i.test(line)) return true;
  if (/^\d+\.\d+/.test(line) && !/^[BYOV]/i.test(line)) return true;
  if (/^GRNAMES|^NAMESGRAM|^ENGLISHKISWAHILI|^SCI&|^MATHSINT|^MAHT/i.test(line)) return true;
  if (/TOTALPOS|TOTPOS|TOTALPOS\./i.test(line) && /GRNAMES|NAMES/i.test(line)) return true;
  return false;
}

function isStreamOnly(line) {
  return /^[BYOV]{1,2}$/.test(line);
}

function isNameOnly(line) {
  return /^[A-Z][A-Z\s\-'\.]+$/.test(line) && !/\d/.test(line);
}

function parseStreamLetters(letters) {
  const out = [];
  for (const ch of String(letters || "").toUpperCase()) {
    if (STREAM_MAP[ch]) out.push(STREAM_MAP[ch]);
  }
  return out[0] || "Blue";
}

/** Prefer shortest stream prefix so OVICTOR → O+VICTOR, not OV+ICTOR. */
function parseInlineStreamNameDigits(line) {
  const digitMatch = String(line || "").match(/(\d{4,})$/);
  if (!digitMatch) return null;
  const digits = digitMatch[1];
  const body = line.slice(0, -digits.length);
  if (!body || body.length < 5) return null;

  let best = null;
  const maxStreamLen = 1;
  for (let streamLen = 1; streamLen <= maxStreamLen; streamLen += 1) {
    const streamLetter = body.slice(0, streamLen);
    const name = body.slice(streamLen).trim();
    if (!/^[BYOV]+$/.test(streamLetter)) continue;
    if (!/^[A-Z][A-Z\s\-'.]+$/i.test(name) || /\d/.test(name)) continue;
    const first = name.split(/\s+/)[0] || "";
    let score = first.length;
    if (/^[AEIOU]/i.test(first)) score += 3;
    if (first.length >= 5) score += 2;
    if (/^[IV][A-Z]{3,}$/.test(first)) score -= 4;
    score -= streamLen * 0.5;
    if (!best || score > best.score) {
      best = { streamLetter, name, digits, score };
    }
  }
  return best;
}

/** Blue-stream only: BRAXTON parsed as B+RAXTON — prepend B when first token looks chopped. */
function recoverStreamEatenInitial(streamLetter, name) {
  const s = String(streamLetter || "").toUpperCase();
  const n = String(name || "").trim();
  if (s !== "B" || !STREAM_MAP.B) return n;
  const first = (n.split(/\s+/)[0] || "");
  if (!first || first[0] === "B" || first.length < 4) return n;
  if (!/^[RIVO][A-Z]{3,}$/.test(first)) return n;
  const recovered = `B${n}`;
  const rf = recovered.split(/\s+/)[0] || "";
  if (rf.length < 4 || rf[0] !== "B") return n;
  return recovered;
}

/** Split digit run into N marks (2–3 digits each; 100 uses three digits). */
function splitMarksVariableWidth(marksStr, subjectCount) {
  const s = String(marksStr || "");
  function dfs(idx, scores) {
    if (scores.length === subjectCount) return idx === s.length ? scores : null;
    if (scores.length > subjectCount || idx >= s.length) return null;
    if (s.startsWith("100", idx)) {
      const hit = dfs(idx + 3, scores.concat([100]));
      if (hit) return hit;
    }
    if (idx + 2 <= s.length) {
      const v = Number.parseInt(s.slice(idx, idx + 2), 10);
      if (!Number.isNaN(v) && v >= 0 && v <= 100) {
        const hit = dfs(idx + 2, scores.concat([v]));
        if (hit) return hit;
      }
    }
    return null;
  }
  return dfs(0, []);
}

function joelGrandTotalFromMarks(marks, subjectLabels, gradeLabel) {
  const { buildJoelMeritRow, fillAbsentSubjects } = require("./joelOminoLearningAreaGroups");
  const subject_marks = {};
  subjectLabels.forEach((label, i) => { subject_marks[label] = marks[i]; });
  return buildJoelMeritRow(fillAbsentSubjects(subject_marks, gradeLabel, "X"), gradeLabel).grandTotal;
}

/**
 * G7–9 composite rows: anchor on paper total + position, allow 100 as three digits.
 * Validates using Joel canonical grand total (not raw component sum).
 */
function parseCompositeGradeScoresFromDigits(digits, subjectCount, gradeLabel, subjectLabels) {
  const d = String(digits || "");
  if (!d.length || !subjectLabels?.length) return null;

  function scoreCandidate(posDigits, totalDigits, useVariableWidth) {
    if (d.length < posDigits + (totalDigits || 0) + subjectCount * 2 - 1) return null;
    const pos = Number.parseInt(d.slice(-posDigits), 10);
    if (!Number.isFinite(pos) || pos < 1 || pos > 400) return null;
    let rest = d.slice(0, -posDigits);
    let paperTotal = null;
    if (totalDigits > 0) {
      paperTotal = Number.parseInt(rest.slice(-totalDigits), 10);
      rest = rest.slice(0, -totalDigits);
    }
    if (!rest.length) return null;

    let marks = null;
    if (useVariableWidth) {
      marks = splitMarksVariableWidth(rest, subjectCount);
    } else if (rest.length >= subjectCount * 2) {
      const marksStr = rest.slice(0, subjectCount * 2);
      marks = [];
      for (let i = 0; i < marksStr.length; i += 2) {
        marks.push(Number.parseInt(marksStr.slice(i, i + 2), 10));
      }
    }
    if (!marks || marks.some((m) => Number.isNaN(m) || m < 0 || m > 100)) return null;

    const grandTotal = joelGrandTotalFromMarks(marks, subjectLabels, gradeLabel);
    if (typeof grandTotal !== "number" || Number.isNaN(grandTotal)) return null;
    const totalError = totalDigits > 0 && paperTotal != null
      ? Math.abs(grandTotal - paperTotal)
      : 0;
    if (totalDigits > 0 && totalError > 2) return null;
    if (!grandTotal || grandTotal < subjectCount) return null;

    return {
      marks,
      total: grandTotal,
      position: pos,
      subjectCount,
      complete: totalDigits > 0 && totalError <= 2,
      score: totalError * 100 + posDigits + (pos > 50 ? 50 : 0)
    };
  }

  let best = null;
  for (const posDigits of [1, 2, 3]) {
    for (const totalDigits of [3, 2, 0]) {
      for (const useVar of [true, false]) {
        const candidate = scoreCandidate(posDigits, totalDigits, useVar);
        if (!candidate) continue;
        if (!best || candidate.score < best.score) best = candidate;
      }
    }
  }
  if (best) {
    const { score, ...result } = best;
    return result;
  }
  return null;
}

function parseHeadStartScoresFromDigits(digits, subjectCount = 13) {
  return parseCompositeGradeScoresFromDigits(
    digits,
    subjectCount,
    "Grade 9",
    GRADE_9_HEADSTART_SUBJECTS.slice(0, subjectCount)
  );
}

function parseScoresFromDigits(digits, preferredCounts = []) {
  const tries = preferredCounts.length ? preferredCounts : [7, 8, 9, 10, 11, 12, 13, 6, 5, 14];
  for (const subjectCount of tries) {
    for (const posDigits of [2, 1, 3]) {
      for (const totalDigits of [3, 2, 0]) {
        const minLen = subjectCount * 2 + posDigits + (totalDigits || 0);
        if (digits.length < minLen) continue;
        const pos = Number.parseInt(digits.slice(-posDigits), 10);
        if (!Number.isFinite(pos) || pos < 1 || pos > 400) continue;
        const withoutPos = digits.slice(0, -posDigits);
        let total = null;
        let marksStr = withoutPos;
        if (totalDigits > 0) {
          if (withoutPos.length < subjectCount * 2 + totalDigits) continue;
          total = Number.parseInt(withoutPos.slice(-totalDigits), 10);
          marksStr = withoutPos.slice(0, -totalDigits);
        }
        if (marksStr.length < subjectCount * 2) continue;
        marksStr = marksStr.slice(0, subjectCount * 2);
        const marks = [];
        for (let i = 0; i < marksStr.length; i += 2) {
          marks.push(Number.parseInt(marksStr.slice(i, i + 2), 10));
        }
        if (marks.some((m) => Number.isNaN(m) || m < 0 || m > 100)) continue;
        const sum = marks.reduce((a, b) => a + b, 0);
        const resolvedTotal = totalDigits > 0 ? total : sum;
        if (!resolvedTotal || resolvedTotal < subjectCount) continue;
        if (totalDigits === 0 || Math.abs(sum - resolvedTotal) <= 15) {
          return { marks, total: resolvedTotal, position: pos, subjectCount, sum };
        }
      }
    }
  }

  // Fallback: fixed subject count, derive total from marks, position from trailing digits.
  for (const subjectCount of tries) {
    if (digits.length < subjectCount * 2 + 1) continue;
    for (const posDigits of [2, 1]) {
      const pos = Number.parseInt(digits.slice(-posDigits), 10);
      if (!Number.isFinite(pos) || pos < 1 || pos > 400) continue;
      const marksStr = digits.slice(0, -posDigits).slice(0, subjectCount * 2);
      if (marksStr.length < subjectCount * 2) continue;
      const marks = [];
      for (let i = 0; i < marksStr.length; i += 2) {
        marks.push(Number.parseInt(marksStr.slice(i, i + 2), 10));
      }
      if (marks.some((m) => Number.isNaN(m) || m < 0 || m > 100)) continue;
      const sum = marks.reduce((a, b) => a + b, 0);
      if (sum > 0) {
        return { marks, total: sum, position: pos, subjectCount, sum, fallback: true };
      }
    }
  }
  return null;
}

function subjectsForSection(gradeNum, headerLine) {
  const header = String(headerLine || "");
  if (gradeNum === 9 && /MAHTSINT|GRAMCOMP|GRNAMESGRAM|SPORTSTECH|LUGHAINSHA|TOTALPOS/i.test(header)) {
    return [...GRADE_9_END_TERM_SUBJECTS];
  }
  const sections = GRADE_SECTION_SUBJECTS[gradeNum] || [];
  for (const sec of sections) {
    if (sec.match.test(header)) return sec.subjects;
  }
  if (gradeNum === 9) return [...GRADE_9_END_TERM_SUBJECTS];
  const fallback = sections[0];
  return fallback ? fallback.subjects : ["Mathematics", "English", "Kiswahili"];
}

function detectHeaderLine(line) {
  return /GRNAMES|NAMESGRAM|ENGLISHKISWAHILI|TOTALPOS|TOTPOS|MATHSINT|SCI&|MAHT|GR\s*MAMES|GRAMCOMP/i.test(line);
}

function isHeadStartHeader(line) {
  return /GR\s*MAMES|GRAMCOMP|LUG\s*INS|HEADSTART|HEAD START/i.test(line);
}

function preprocessMultilineStreamRows(rawText = "") {
  const lines = rawText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const next = lines[i + 1] || "";
    const third = lines[i + 2] || "";
    const fourth = lines[i + 3] || "";
    if (
      /^[BYOV]$/.test(line) &&
      /^[A-Z][A-Z\s\-'\.]+$/.test(next) &&
      !/\d/.test(next) &&
      /^\d{4,}$/.test(third)
    ) {
      out.push(`${line}${next}${third}`);
      i += 2;
      continue;
    }
    if (
      /^[BYOV]$/.test(line) &&
      /^[A-Z][A-Z\s\-'\.]+$/.test(next) &&
      !/\d/.test(next) &&
      /^[A-Z][A-Z\s\-'\.]+$/.test(third) &&
      !/\d/.test(third) &&
      /^\d{4,}$/.test(fourth)
    ) {
      out.push(`${line}${next} ${third}${fourth}`);
      i += 3;
      continue;
    }
    if (
      /^[BYOV][A-Z][A-Z\s\-'\.]+$/.test(line) &&
      !/\d/.test(line) &&
      /^\d{4,}$/.test(next)
    ) {
      out.push(`${line}${next}`);
      i += 1;
      continue;
    }
    const nameDigits = line.match(/^([A-Z][A-Z\s\-'\.]+?)(\d{10,})$/);
    if (nameDigits && !/^[BYOV]/i.test(nameDigits[1].charAt(0))) {
      out.push(line);
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function parseGradeText(gradeNum, rawText, options = {}) {
  const normalizedText = preprocessMultilineStreamRows(rawText);
  const lines = normalizedText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const headStart = Boolean(options.head_start);
  let currentSubjects = headStart && gradeNum === 9
    ? [...GRADE_9_HEADSTART_SUBJECTS]
    : subjectsForSection(gradeNum, "");
  let currentHeader = "";
  let lastStreamLetter = "";
  const pending = { stream: "", name: "" };
  const rows = [];

  function flushRow(streamLetter, name, digits, sectionSubjects) {
    const stream = parseStreamLetters(streamLetter);
    const fullName = normalizeName(recoverStreamEatenInitial(streamLetter, name));
    if (!fullName || fullName.length < 3) return;
    const gradeLabel = `Grade ${gradeNum}`;
    const useCompositeParser = !headStart && gradeNum >= 7 && gradeNum <= 9;
    const parsed = headStart && gradeNum === 9
      ? parseHeadStartScoresFromDigits(digits, sectionSubjects.length)
      : useCompositeParser
        ? parseCompositeGradeScoresFromDigits(digits, sectionSubjects.length, gradeLabel, sectionSubjects)
        : parseScoresFromDigits(digits, [sectionSubjects.length, sectionSubjects.length - 1, sectionSubjects.length + 1]);
    const subjectMarks = {};
    if (parsed) {
      parsed.marks.forEach((mark, idx) => {
        const label = sectionSubjects[idx] || `Subject ${idx + 1}`;
        if (!parsed.complete && mark === 0) {
          subjectMarks[label] = "X";
        } else {
          subjectMarks[label] = mark;
        }
      });
      if (!parsed.complete) {
        for (let idx = parsed.marks.length; idx < sectionSubjects.length; idx += 1) {
          subjectMarks[sectionSubjects[idx]] = "X";
        }
      }
    }
    rows.push({
      grade: `Grade ${gradeNum}`,
      grade_num: gradeNum,
      stream,
      stream_letter: streamLetter,
      full_name: fullName,
      ...splitNameParts(fullName),
      digits,
      section: currentHeader,
      subjects: sectionSubjects,
      subject_marks: subjectMarks,
      total: parsed?.total ?? null,
      position: parsed?.position ?? null,
      mean: parsed && parsed.marks.length
        ? Math.round(((parsed.total ?? parsed.marks.reduce((a, b) => a + b, 0)) / sectionSubjects.length) * 10) / 10
        : null,
      parsed: Boolean(parsed),
      partial: parsed ? !parsed.complete : false
    });
  }

  for (const line of lines) {
    if (isSkipLine(line)) continue;
    if (detectHeaderLine(line) || (headStart && isHeadStartHeader(line))) {
      currentHeader = line;
      currentSubjects = headStart && gradeNum === 9
        ? [...GRADE_9_HEADSTART_SUBJECTS]
        : subjectsForSection(gradeNum, line);
      pending.stream = "";
      pending.name = "";
      continue;
    }

    const inline = parseInlineStreamNameDigits(line);
    if (inline) {
      lastStreamLetter = inline.streamLetter;
      flushRow(inline.streamLetter, inline.name, inline.digits, currentSubjects);
      pending.stream = "";
      pending.name = "";
      continue;
    }

    const bareNameDigits = line.match(/^([A-Z][A-Z\s\-'\.]+?)(\d{10,})$/);
    if (bareNameDigits && headStart && gradeNum === 9) {
      const streamLetter = lastStreamLetter || "B";
      flushRow(streamLetter, bareNameDigits[1].trim(), bareNameDigits[2], currentSubjects);
      pending.stream = "";
      pending.name = "";
      continue;
    }

    if (isStreamOnly(line)) {
      pending.stream = line;
      lastStreamLetter = line.charAt(0);
      pending.name = "";
      continue;
    }

    if (pending.stream && isNameOnly(line)) {
      pending.name = line;
      continue;
    }

    if (pending.stream && pending.name && /^\d{4,}$/.test(line)) {
      flushRow(pending.stream, pending.name, line, currentSubjects);
      pending.stream = "";
      pending.name = "";
      continue;
    }

    const nameDigits = line.match(/^([A-Z][A-Z\s\-'\.]+?)(\d{4,})$/);
    if (nameDigits && pending.stream) {
      flushRow(pending.stream, nameDigits[1], nameDigits[2], currentSubjects);
      pending.stream = "";
      pending.name = "";
    }
  }

  return mergeLearnerRows(rows, gradeNum);
}

function mergeLearnerRows(rows, gradeNum) {
  const map = new Map();
  for (const row of rows) {
    const key = `${row.grade}|${row.stream}|${row.full_name}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        grade: row.grade,
        grade_num: gradeNum,
        stream: row.stream,
        full_name: row.full_name,
        first_name: row.first_name,
        middle_name: row.middle_name,
        last_name: row.last_name,
        subject_marks: { ...row.subject_marks },
        total: row.total,
        position: row.position,
        mean: row.mean,
        sections: [row.section]
      });
      continue;
    }
    Object.assign(existing.subject_marks, row.subject_marks);
    if (row.section) existing.sections.push(row.section);
    if (row.total != null && (existing.total == null || Object.keys(row.subject_marks).length >= Object.keys(existing.subject_marks).length)) {
      existing.total = row.total;
      existing.position = row.position;
      existing.mean = row.mean;
    }
  }

  const merged = Array.from(map.values());

  // Fill missing positions by ranking on total within grade (then stream).
  const byGrade = new Map();
  merged.forEach((learner) => {
    const key = learner.grade;
    if (!byGrade.has(key)) byGrade.set(key, []);
    byGrade.get(key).push(learner);
  });
  byGrade.forEach((group) => {
    const ranked = [...group].sort((a, b) => {
      const ta = Number(a.total || 0);
      const tb = Number(b.total || 0);
      if (tb !== ta) return tb - ta;
      const sa = STREAM_ORDER[a.stream] || 9;
      const sb = STREAM_ORDER[b.stream] || 9;
      if (sa !== sb) return sa - sb;
      return a.full_name.localeCompare(b.full_name);
    });
    ranked.forEach((learner, idx) => {
      if (!learner.position) learner.position = idx + 1;
      if (!learner.mean && learner.total && Object.keys(learner.subject_marks).length) {
        learner.mean = Math.round((learner.total / Object.keys(learner.subject_marks).length) * 10) / 10;
      }
    });
  });

  merged.sort((a, b) => {
    const g = a.grade_num - b.grade_num;
    if (g) return g;
    const s = (STREAM_ORDER[a.stream] || 9) - (STREAM_ORDER[b.stream] || 9);
    if (s) return s;
    return a.full_name.localeCompare(b.full_name);
  });
  return merged;
}

async function extractPdfText(filePath) {
  const buf = fs.readFileSync(filePath);
  const data = await pdf(buf);
  return data.text || "";
}

async function parseAllGradePdfs(options = {}) {
  const files = options.files || GRADE_FILES;
  const out = { grades: {}, summary: { total_learners: 0, by_grade: {}, parse_warnings: [] } };

  for (const [gradeKey, filePath] of Object.entries(files)) {
    const gradeNum = Number(gradeKey);
    if (!fs.existsSync(filePath)) {
      out.summary.parse_warnings.push(`Missing file for grade ${gradeNum}: ${filePath}`);
      continue;
    }
    const text = await extractPdfText(filePath);
    const learners = parseGradeText(gradeNum, text, { head_start: Boolean(options.head_start) });
    out.grades[gradeNum] = { grade: `Grade ${gradeNum}`, file: filePath, learners };
    out.summary.by_grade[gradeNum] = learners.length;
    out.summary.total_learners += learners.length;
  }
  return out;
}

async function parseHeadStartPdf(gradeNum = 9, filePath = HEADSTART_FILES[9]) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Head Start PDF not found: ${filePath}`);
  }
  const text = await extractPdfText(filePath);
  const learners = parseGradeText(gradeNum, text, { head_start: true });
  return {
    grades: {
      [gradeNum]: {
        grade: `Grade ${gradeNum}`,
        file: filePath,
        learners,
        exam_session: "Head Start",
        term: "Term 2",
        academic_year: "2026/2027"
      }
    },
    summary: {
      total_learners: learners.length,
      by_grade: { [gradeNum]: learners.length },
      parse_warnings: []
    },
    meta: {
      exam_session: "Head Start",
      term: "Term 2",
      academic_year: "2026/2027",
      grade_num: gradeNum
    }
  };
}

module.exports = {
  STREAM_MAP,
  STREAM_ORDER,
  GRADE_FILES,
  HEADSTART_FILES,
  GRADE_9_HEADSTART_SUBJECTS,
  GRADE_9_END_TERM_SUBJECTS,
  normalizeName,
  splitNameParts,
  parseGradeText,
  parseAllGradePdfs,
  parseHeadStartPdf,
  parseScoresFromDigits,
  splitMarksVariableWidth,
  parseCompositeGradeScoresFromDigits,
  mergeLearnerRows
};
