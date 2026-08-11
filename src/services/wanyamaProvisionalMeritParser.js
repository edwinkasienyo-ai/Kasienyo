"use strict";

const fs = require("fs");
const pdf = require("pdf-parse");

const WANYAMA_SUBJECTS = [
  "English/KSL",
  "Kiswahili/KSL",
  "Mathematics",
  "Integrated Science",
  "Social Studies",
  "Religious Education",
  "Agriculture and Nutrition",
  "Pre-Technical Studies",
  "Creative Arts and Sports"
];

function normalizeName(name) {
  return String(name || "").replace(/\s+/g, " ").trim().toUpperCase();
}

function parseMarksDigits(digits) {
  const s = String(digits || "");
  if (s.length !== 18) return null;
  const marks = [];
  for (let i = 0; i < 18; i += 2) {
    marks.push(Number.parseInt(s.slice(i, i + 2), 10));
  }
  if (marks.some((m) => Number.isNaN(m) || m < 0 || m > 100)) return null;
  return marks;
}

/** Split mark tail allowing 1–2 digit marks and X (9 subjects). */
function parseFlexibleMarkTail(tail) {
  const s = String(tail || "").trim().toUpperCase();
  if (!s) return null;

  if (/^\d{18}$/.test(s)) return parseMarksDigits(s);

  if (/X/.test(s) || /—/.test(s) || /--/.test(s)) {
    const normalized = s.replace(/—+/g, "X").replace(/-+/g, "X");
    const marks = [];
    let i = 0;
    while (i < normalized.length && marks.length < 9) {
      if (normalized[i] === "X") {
        marks.push("X");
        i += 1;
        continue;
      }
      if (i + 1 < normalized.length && /\d/.test(normalized[i + 1])) {
        marks.push(Number.parseInt(normalized.slice(i, i + 2), 10));
        i += 2;
      } else if (/\d/.test(normalized[i])) {
        marks.push(Number.parseInt(normalized[i], 10));
        i += 1;
      } else {
        i += 1;
      }
    }
    if (marks.length !== 9) return null;
    if (marks.some((m) => m !== "X" && (Number.isNaN(m) || m < 0 || m > 100))) return null;
    return marks;
  }

  function dfs(idx, acc) {
    if (acc.length === 9) return idx === s.length ? acc : null;
    if (idx >= s.length) return null;
    if (idx + 1 < s.length) {
      const two = Number.parseInt(s.slice(idx, idx + 2), 10);
      if (!Number.isNaN(two) && two >= 0 && two <= 100) {
        const hit = dfs(idx + 2, acc.concat(two));
        if (hit) return hit;
      }
    }
    const one = Number.parseInt(s[idx], 10);
    if (!Number.isNaN(one) && one >= 0 && one <= 9) {
      const hit = dfs(idx + 1, acc.concat(one));
      if (hit) return hit;
    }
    return null;
  }
  return dfs(0, []);
}

function parseLearnerLine(line, totalLine) {
  const raw = String(line || "").trim();
  const totalMatch = String(totalLine || "").match(/^(\d{2,4})(EE|ME|AE|BE)/i);
  const paperTotal = totalMatch ? Number(totalMatch[1]) : null;
  const m = raw.match(/^(\d{1,2})([A-Z][A-Z\s\-'\.]+?)(\d{18})$/);
  if (m) {
    const marks = parseMarksDigits(m[3]);
    if (!marks) return null;
    const total = paperTotal ?? marks.reduce((a, b) => a + b, 0);
    const plMatch = String(totalLine || "").match(/^(EE|ME|AE|BE)(\d)/i);
    return {
      position: Number(m[1]),
      name: normalizeName(m[2]),
      marks,
      total,
      pl: plMatch ? `${plMatch[1].toUpperCase()}${plMatch[2]}` : null,
      points: plMatch ? Number(plMatch[2]) : null
    };
  }
  return parseSingleLineLearner(raw, totalLine);
}

function parseSingleLineLearner(raw, totalLine) {
  const inlineTotal = String(raw || "").match(/(\d{2,4})(EE|ME|AE|BE)(\d)?$/i);
  let body = raw;
  let paperTotal = null;
  let pl = null;
  let points = null;
  if (inlineTotal) {
    paperTotal = Number(inlineTotal[1]);
    pl = `${inlineTotal[2].toUpperCase()}${inlineTotal[3] || ""}`.replace(/(\d)$/, (_, d) => {
      points = Number(d);
      return inlineTotal[2].toUpperCase() + d;
    });
    body = raw.slice(0, raw.length - inlineTotal[0].length);
  } else if (totalLine) {
    const totalMatch = String(totalLine).match(/^(\d{2,4})(EE|ME|AE|BE)(\d)?/i);
    if (totalMatch) {
      paperTotal = Number(totalMatch[1]);
      pl = `${totalMatch[1].toUpperCase()}${totalMatch[2] || ""}`;
      if (totalMatch[3]) points = Number(totalMatch[3]);
    }
  }

  const m = body.match(/^(\d{1,2})([A-Z][A-Z\s\-'\.O']+?)([\dX]+)$/i);
  if (!m) return null;
  const marks = parseFlexibleMarkTail(m[3]);
  if (!marks) return null;
  const numericMarks = marks.filter((x) => x !== "X");
  const total = paperTotal ?? numericMarks.reduce((a, b) => a + Number(b), 0);
  const plMatch = String(totalLine || raw).match(/(EE|ME|AE|BE)(\d)/i);
  return {
    position: Number(m[1]),
    name: normalizeName(m[2]),
    marks,
    total,
    pl: pl || (plMatch ? `${plMatch[1].toUpperCase()}${plMatch[2]}` : null),
    points: points ?? (plMatch ? Number(plMatch[2]) : null)
  };
}

function parseGradeSection(text, gradeNum) {
  const marker = `▸ GRADE ${gradeNum} — All Learners`;
  const start = text.indexOf(marker);
  if (start < 0) return [];
  const nextGrade = text.slice(start + marker.length).search(/▸ GRADE \d+ — All Learners/);
  const chunk = nextGrade >= 0
    ? text.slice(start, start + marker.length + nextGrade)
    : text.slice(start);
  const lines = chunk.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const learners = [];
  const seen = new Set();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!/^\d{1,2}[A-Z]/i.test(line)) continue;
    const next = lines[i + 1] || "";
    let row = null;
    if (/^\d{2,4}(EE|ME|AE|BE)/i.test(next)) {
      row = parseLearnerLine(line, next);
      if (row) i += 1;
    } else {
      row = parseSingleLineLearner(line, "");
    }
    if (!row) continue;
    const key = normalizeName(row.name);
    if (seen.has(key)) continue;
    seen.add(key);
    learners.push(row);
  }
  return learners;
}

async function parseWanyamaProvisionalPdf(filePath) {
  if (!fs.existsSync(filePath)) throw new Error(`PDF not found: ${filePath}`);
  const text = (await pdf(fs.readFileSync(filePath))).text || "";
  const meanMatch = text.match(/(\d{2}\.\d{2})%\s*\nSCHOOL MEAN/i);
  const enrolledMatch = text.match(/TOTAL ENROLLED\s*\n(\d+)\s*Learners/i);
  const out = {
    source: filePath,
    institution_code: "043/CS/001",
    batch_number: "26-27-02-ET-SEL-001",
    school_mean_pct: meanMatch ? Number(meanMatch[1]) : null,
    total_enrolled: enrolledMatch ? Number(enrolledMatch[1]) : null,
    subjects: [...WANYAMA_SUBJECTS],
    grades: {}
  };
  for (const g of [9, 8, 7]) {
    const learners = parseGradeSection(text, g);
    out.grades[g] = {
      grade: `Grade ${g}`,
      grade_num: g,
      learners,
      learner_count: learners.length
    };
  }
  out.summary = {
    total_learners: Object.values(out.grades).reduce((a, gr) => a + (gr.learners?.length || 0), 0),
    by_grade: Object.fromEntries(Object.entries(out.grades).map(([k, v]) => [k, v.learner_count]))
  };
  return out;
}

module.exports = {
  WANYAMA_SUBJECTS,
  parseWanyamaProvisionalPdf,
  parseGradeSection,
  parseSingleLineLearner,
  parseFlexibleMarkTail
};
