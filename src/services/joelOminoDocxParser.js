"use strict";

const mammoth = require("mammoth");
const { buildJoelMeritRow, fillAbsentSubjects } = require("./joelOminoLearningAreaGroups");
const {
  normalizeName,
  splitNameParts,
  STREAM_MAP,
  GRADE_9_HEADSTART_SUBJECTS
} = require("./joelOminoPdfParser");

/** Docx table columns 2–14 map to Joel Grade 9 Head Start learning areas (SCI→INT, NUT→AGR, LS→SST, SPTS→CA, TECH→PRE). */
const DOCX_MARK_COLUMN_OFFSET = 2;

function cellText(td) {
  return String(td || "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseMarkCell(raw) {
  const v = String(raw || "").trim();
  if (!v || v === "—" || v === "-") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeSparseSubjectMarks(subjectMarks) {
  const sm = { ...subjectMarks };
  if ((sm["Kiswahili Lugha"] == null || sm["Kiswahili Lugha"] === "X") && sm["Kiswahili Insha"] != null && sm["Kiswahili Insha"] !== "X") {
    sm["Kiswahili Lugha"] = 0;
  }
  if ((sm["Kiswahili Insha"] == null || sm["Kiswahili Insha"] === "X") && sm["Kiswahili Lugha"] != null && sm["Kiswahili Lugha"] !== "X") {
    sm["Kiswahili Insha"] = 0;
  }
  if ((sm["English Grammar"] == null || sm["English Grammar"] === "X")
    && (sm["English Composition"] == null || sm["English Composition"] === "X")
    && sm["English Literature"] != null && sm["English Literature"] !== "X") {
    sm["English Grammar"] = 0;
    sm["English Composition"] = 0;
  }
  if ((sm["Kiswahili Lugha"] == null || sm["Kiswahili Lugha"] === "X")
    && (sm["Kiswahili Insha"] == null || sm["Kiswahili Insha"] === "X")
    && sm["Kiswahili Jumla"] != null && sm["Kiswahili Jumla"] !== "X") {
    sm["Kiswahili Lugha"] = 0;
    sm["Kiswahili Insha"] = 0;
  }
  return sm;
}

function isHeaderRow(cols) {
  const gr = cellText(cols[0]).toUpperCase();
  const name = cellText(cols[1]).toUpperCase();
  if (name === "NAMES" || gr === "GR") return true;
  if (/ENGLISH|KISWAHILI|MATS/.test(cellText(cols[2]))) return true;
  return false;
}

function isDataRow(cols) {
  if (!cols || cols.length < 16) return false;
  const streamLetter = cellText(cols[0]).toUpperCase();
  if (!STREAM_MAP[streamLetter]) return false;
  const fullName = normalizeName(cellText(cols[1]));
  if (!fullName || fullName.length < 2) return false;
  if (/^(GR|NAMES|GRM|ENGLISH|KISWAHILI)$/.test(fullName)) return false;
  if (/GRADE NINE/i.test(fullName)) return false;
  const paperTotal = Number(cellText(cols[cols.length - 2]));
  const position = Number(cellText(cols[cols.length - 1]));
  return Number.isFinite(paperTotal) && Number.isFinite(position) && position >= 1 && position <= 400;
}

function mapRowCells(cols) {
  const subjectMarks = {};
  GRADE_9_HEADSTART_SUBJECTS.forEach((subject, idx) => {
    const n = parseMarkCell(cellText(cols[idx + DOCX_MARK_COLUMN_OFFSET]));
    subjectMarks[subject] = n == null ? "X" : n;
  });
  const normalized = normalizeSparseSubjectMarks(subjectMarks);
  const filled = fillAbsentSubjects(normalized, "Grade 9", "X");
  const joel = buildJoelMeritRow(filled, "Grade 9");
  const paperTotal = Number(cellText(cols[cols.length - 2]));
  const position = Number(cellText(cols[cols.length - 1]));
  return { filled, joel, paperTotal, position };
}

function parseHeadStartTableHtml(tableHtml, gradeNum = 9) {
  const learners = [];
  const rows = [...String(tableHtml || "").matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => m[1]);
  for (const row of rows) {
    const cols = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (isHeaderRow(cols) || !isDataRow(cols)) continue;
    const streamLetter = cellText(cols[0]).toUpperCase();
    const fullName = normalizeName(cellText(cols[1]));

    const { filled, joel, paperTotal, position } = mapRowCells(cols);
    if (joel.grandTotal !== paperTotal) continue;

    const parts = splitNameParts(fullName);
    learners.push({
      grade: `Grade ${gradeNum}`,
      grade_num: gradeNum,
      stream: STREAM_MAP[streamLetter],
      stream_letter: streamLetter,
      full_name: fullName,
      ...parts,
      subject_marks: filled,
      total: paperTotal,
      position,
      mean: joel.meanPct,
      parsed: true,
      source: "joel_omino_docx_headstart_2026_term2_grade9"
    });
  }
  return learners;
}

async function parseHeadStartDocx(filePath, gradeNum = 9) {
  const result = await mammoth.convertToHtml({ path: filePath });
  const tables = result.value.match(/<table[\s\S]*?<\/table>/gi) || [];
  const byKey = new Map();

  for (const table of tables) {
    for (const learner of parseHeadStartTableHtml(table, gradeNum)) {
      const key = `${learner.stream}|${learner.full_name}`;
      const existing = byKey.get(key);
      if (!existing || learner.total > existing.total) {
        byKey.set(key, learner);
      }
    }
  }

  const learners = [...byKey.values()].sort(
    (a, b) => a.position - b.position || a.full_name.localeCompare(b.full_name)
  );

  return {
    source_file: filePath,
    parsed_at: new Date().toISOString(),
    grades: {
      [gradeNum]: {
        grade: `Grade ${gradeNum}`,
        file: filePath,
        learners
      }
    },
    summary: {
      total_learners: learners.length,
      positions_covered: new Set(learners.map((l) => l.position)).size,
      rank_5_ties: learners.filter((l) => l.position === 5).map((l) => l.full_name),
      last_rank: learners.length ? Math.max(...learners.map((l) => l.position)) : 0
    }
  };
}

module.exports = {
  parseHeadStartDocx,
  parseHeadStartTableHtml,
  mapRowCells,
  normalizeSparseSubjectMarks,
  DOCX_MARK_COLUMN_OFFSET
};
