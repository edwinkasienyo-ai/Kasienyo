"use strict";

/** Abbreviations on Joel Omino paper timetables → IMIS learning area names. */
const SUBJECT_LABELS = Object.freeze({
  MATH: "Mathematics",
  KISW: "Kiswahili",
  ENG: "English",
  SCIE: "Science & Technology",
  SST: "Social Studies",
  SSTRE: "SSTRE",
  AGRIC: "Agriculture and Nutrition",
  CRE: "Christian Religious Education",
  CAS: "Creative Arts & Sports",
  PPI: "Pastoral Programme of Instruction",
  "PRE-TEC": "Pre-Technical Studies",
  "INT/SCI": "Integrated Science"
});

const STREAM_LETTER = Object.freeze({
  O: "Orange",
  Y: "Yellow",
  V: "Violet",
  B: "Blue"
});

const JS_STREAMS = ["O", "Y", "V", "B"];
const UP_STREAMS = ["Y", "O"];

function padTeacherCode(code) {
  const n = String(code || "").replace(/\D/g, "");
  if (!n) return "";
  return n.padStart(3, "0");
}

function expandGrid(level, grade, streamLetters, entries) {
  const rows = [];
  Object.entries(entries || {}).forEach(([abbr, codes]) => {
    const subject = SUBJECT_LABELS[abbr] || abbr;
    (Array.isArray(codes) ? codes : [codes]).forEach((code) => {
      streamLetters.forEach((letter) => {
        rows.push({
          teacher_code: padTeacherCode(code),
          subject,
          level,
          grade: String(grade),
          stream: STREAM_LETTER[letter] || letter
        });
      });
    });
  });
  return rows;
}

/** Upper Primary timetable — Grades 4–6, streams Yellow & Orange (2026 chart). */
const UPPER_PRIMARY_GRID = [
  { grade: "4", stream: "Y", entries: { MATH: ["21"], KISW: ["3"], ENG: ["15"], SCIE: ["2", "31"], SST: ["8", "31"], AGRIC: ["16", "31"], CRE: ["6"], CAS: ["11"], PPI: ["21"] } },
  { grade: "4", stream: "O", entries: { MATH: ["1", "20"], KISW: ["23"], ENG: ["10"], SCIE: ["8"], SST: ["21"], AGRIC: ["9"], CRE: ["21"], CAS: ["1"], PPI: ["1"] } },
  { grade: "5", stream: "Y", entries: { MATH: ["7"], KISW: ["22", "16"], ENG: ["14"], SCIE: ["21"], SST: ["8"], AGRIC: ["15"], CRE: ["12"], CAS: ["5"], PPI: ["17"] } },
  { grade: "5", stream: "O", entries: { MATH: ["9", "7"], KISW: ["16"], ENG: ["18"], SCIE: ["12"], SST: ["22"], AGRIC: ["36"], CRE: ["12"], CAS: ["15"], PPI: ["23"] } },
  { grade: "6", stream: "Y", entries: { MATH: ["6", "22"], KISW: ["16"], ENG: ["13", "10"], SCIE: ["14"], SST: ["23", "4"], AGRIC: ["15"], CRE: ["13", "22"], CAS: ["36"], PPI: ["13"] } },
  { grade: "6", stream: "O", entries: { MATH: ["22"], KISW: ["13"], ENG: ["10"], SCIE: ["2"], SST: ["21"], AGRIC: ["12"], CRE: ["19"], CAS: ["17"], PPI: ["22"] } }
];

/** Junior Secondary timetable — Grades 7–9, streams Orange/Yellow/Violet/Blue. */
const JUNIOR_SECONDARY_ROWS = [
  { teacher_code: "001", subject: "Social Studies", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "002", subject: "Agriculture and Nutrition", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "003", subject: "Agriculture and Nutrition", grades: ["7"], streams: JS_STREAMS },
  { teacher_code: "004", subject: "Creative Arts & Sports", grades: ["8", "9"], streams: JS_STREAMS },
  { teacher_code: "004", subject: "Christian Religious Education", grades: ["8"], streams: ["B"] },
  { teacher_code: "005", subject: "Kiswahili", grades: ["8", "9"], streams: JS_STREAMS },
  { teacher_code: "005", subject: "Integrated Science", grades: ["8"], streams: ["B"] },
  { teacher_code: "006", subject: "Kiswahili", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "007", subject: "Mathematics", grades: ["8", "9"], streams: JS_STREAMS },
  { teacher_code: "007", subject: "Integrated Science", grades: ["9"], streams: ["V", "B"] },
  { teacher_code: "008", subject: "Pre-Technical Studies", grades: ["8"], streams: ["V", "B"] },
  { teacher_code: "010", subject: "Agriculture and Nutrition", grades: ["8"], streams: JS_STREAMS },
  { teacher_code: "011", subject: "English", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "012", subject: "Agriculture and Nutrition", grades: ["9"], streams: ["V", "B"] },
  { teacher_code: "013", subject: "Christian Religious Education", grades: ["8"], streams: ["Y", "V", "B"] },
  { teacher_code: "013", subject: "Christian Religious Education", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "015", subject: "Integrated Science", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "016", subject: "Kiswahili", grades: ["8"], streams: JS_STREAMS },
  { teacher_code: "017", subject: "Creative Arts & Sports", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "018", subject: "Agriculture and Nutrition", grades: ["8", "9"], streams: JS_STREAMS },
  { teacher_code: "019", subject: "Social Studies", grades: ["7"], streams: JS_STREAMS },
  { teacher_code: "020", subject: "Creative Arts & Sports", grades: ["7", "8", "9"], streams: JS_STREAMS },
  { teacher_code: "020", subject: "Kiswahili", grades: ["9"], streams: ["V", "B"] },
  { teacher_code: "020", subject: "Christian Religious Education", grades: ["9"], streams: ["O"] },
  { teacher_code: "021", subject: "Mathematics", grades: ["8"], streams: JS_STREAMS },
  { teacher_code: "022", subject: "English", grades: ["8"], streams: JS_STREAMS },
  { teacher_code: "022", subject: "Mathematics", grades: ["8"], streams: ["Y"] },
  { teacher_code: "023", subject: "Kiswahili", grades: ["8"], streams: JS_STREAMS },
  { teacher_code: "024", subject: "Pre-Technical Studies", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "025", subject: "Kiswahili", grades: ["7", "8", "9"], streams: JS_STREAMS },
  { teacher_code: "026", subject: "Social Studies", grades: ["7"], streams: JS_STREAMS },
  { teacher_code: "027", subject: "Social Studies", grades: ["7", "8", "9"], streams: JS_STREAMS },
  { teacher_code: "027", subject: "Christian Religious Education", grades: ["7", "9"], streams: JS_STREAMS },
  { teacher_code: "028", subject: "Mathematics", grades: ["7"], streams: JS_STREAMS },
  { teacher_code: "029", subject: "Creative Arts & Sports", grades: ["7"], streams: ["O"] },
  { teacher_code: "029", subject: "English", grades: ["7", "9"], streams: JS_STREAMS },
  { teacher_code: "029", subject: "Christian Religious Education", grades: ["7"], streams: ["Y"] },
  { teacher_code: "030", subject: "Mathematics", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "031", subject: "Mathematics", grades: ["8"], streams: JS_STREAMS },
  { teacher_code: "031", subject: "English", grades: ["7"], streams: ["Y"] },
  { teacher_code: "031", subject: "Science & Technology", grades: ["4", "5", "6"], streams: UP_STREAMS },
  { teacher_code: "031", subject: "Social Studies", grades: ["4"], streams: UP_STREAMS },
  { teacher_code: "031", subject: "Pre-Technical Studies", grades: ["4", "5", "6"], streams: UP_STREAMS },
  { teacher_code: "032", subject: "Mathematics", grades: ["7", "9"], streams: JS_STREAMS },
  { teacher_code: "033", subject: "Integrated Science", grades: ["7", "8", "9"], streams: JS_STREAMS },
  { teacher_code: "034", subject: "English", grades: ["8", "9"], streams: JS_STREAMS },
  { teacher_code: "035", subject: "English", grades: ["9"], streams: JS_STREAMS },
  { teacher_code: "035", subject: "Mathematics", grades: ["7"], streams: ["Y"] },
  { teacher_code: "035", subject: "Kiswahili", grades: ["7"], streams: ["V", "B"] },
  { teacher_code: "036", subject: "Creative Arts & Sports", grades: ["7", "8"], streams: ["V", "B"] },
  { teacher_code: "036", subject: "Mathematics", grades: ["7", "8"], streams: JS_STREAMS },
  { teacher_code: "036", subject: "Agriculture and Nutrition", grades: ["5"], streams: ["O"] },
  { teacher_code: "036", subject: "Creative Arts & Sports", grades: ["6"], streams: ["Y"] },
  { teacher_code: "037", subject: "Pre-Technical Studies", grades: ["8", "9"], streams: JS_STREAMS }
];

function expandJuniorRows() {
  const rows = [];
  JUNIOR_SECONDARY_ROWS.forEach((row) => {
    const level =
      row.grades.some((g) => Number(g) >= 7) ? "junior_secondary" : "upper_primary";
    row.grades.forEach((grade) => {
      row.streams.forEach((letter) => {
        rows.push({
          teacher_code: row.teacher_code,
          subject: row.subject,
          level,
          grade: String(grade),
          stream: STREAM_LETTER[letter] || letter
        });
      });
    });
  });
  return rows;
}

function aggregateAssignmentRows(rawRows) {
  const map = new Map();
  rawRows.forEach((row) => {
    const teacher_code = padTeacherCode(row.teacher_code);
    if (!teacher_code) return;
    const key = `${teacher_code}::${row.subject}::${row.level}`;
    if (!map.has(key)) {
      map.set(key, {
        teacher_code,
        subject: row.subject,
        level: row.level,
        grades: new Set(),
        streams: new Set()
      });
    }
    const bucket = map.get(key);
    if (row.grade) bucket.grades.add(String(row.grade));
    if (row.stream) bucket.streams.add(String(row.stream));
  });
  return [...map.values()].map((row) => ({
    teacher_code: row.teacher_code,
    subject: row.subject,
    level: row.level,
    grades: [...row.grades].sort((a, b) => Number(a) - Number(b)),
    streams: [...row.streams].sort()
  }));
}

function buildJoelOminoAssignmentRows() {
  const upRows = UPPER_PRIMARY_GRID.flatMap((block) =>
    expandGrid("upper_primary", block.grade, [block.stream], block.entries)
  );
  return [...upRows, ...expandJuniorRows()];
}

const TIMETABLE_ASSIGNMENT_ROWS = buildJoelOminoAssignmentRows();
const DEFAULT_ASSIGNMENTS = aggregateAssignmentRows(TIMETABLE_ASSIGNMENT_ROWS);

function matchAssignments({ subject = "", grade = "", stream = "" } = {}) {
  const gradeNum = String(grade).match(/(\d+)/)?.[1] || "";
  const streamNorm = String(stream || "").trim();
  const subjectNorm = String(subject || "").toLowerCase();
  return TIMETABLE_ASSIGNMENT_ROWS.filter((row) => {
    const sub = String(row.subject || "").toLowerCase();
    const subjectOk =
      !subjectNorm ||
      sub === subjectNorm ||
      sub.includes(subjectNorm) ||
      subjectNorm.includes(sub);
    const gradeOk = !gradeNum || String(row.grade) === gradeNum;
    const streamOk =
      !streamNorm ||
      !row.stream ||
      row.stream.toLowerCase() === streamNorm.toLowerCase() ||
      streamNorm.toLowerCase().startsWith(String(row.stream || "").slice(0, 1).toLowerCase());
    return subjectOk && gradeOk && streamOk;
  });
}

module.exports = {
  SUBJECT_LABELS,
  STREAM_LETTER,
  TIMETABLE_ASSIGNMENT_ROWS,
  DEFAULT_ASSIGNMENTS,
  buildJoelOminoAssignmentRows,
  matchAssignments,
  aggregateAssignmentRows
};
