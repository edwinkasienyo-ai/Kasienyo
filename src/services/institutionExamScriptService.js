"use strict";

/**
 * EXAM MARK DISPLAY RULES (assessment report + merit list must match)
 * -----------------------------------------------------------------
 * 1. Display marks are percentages in the range 0–100 (rounded); never >100.
 * 2. Joel composite learning areas (G7–9 English/Kiswahili, etc.) use canonical
 *    TOT/JUM totals from resolveJoelLaDisplayMark() — not raw component sums.
 * 3. Band codes for Joel G7–9 use band8FromPct(); other grades use four-level bands.
 * 4. Merit list and assessment report MUST call the same resolveJoelLaDisplayMark().
 * 5. Marks load by batch exam_type + term (and workflow batch when batch_number set).
 * 6. Batch isolation: when batch_number is set, marks come only from exam_marks_records
 *    for that batch_id — academic_marks fallback is disabled (batchScopeGuard).
 */

const { sqlMarkFilled, isSpecialMarkCode } = require("../utils/examMarksSpecialCodes");

const { learningAreasForGrade, bandFromPct, band8FromPct, JOEL_OMINO_CODE, meritPointsFromBand8 } = require("./institutionMeritReportService");

const {
  buildJoelMeritRow,
  resolveJoelLaDisplayMark,
  reconcileJoelCompositeMarksInMap,
  normalizeDisplayPct,
  gradeNum: joelGradeNum
} = require("./joelOminoLearningAreaGroups");

const { joelOminoBatchList } = require("./joelOminoBatchRegistry");

const { resolveClassTeacherForGradeStream } = require("./classTeacherRegisterService");



const STANDARD_ASSESSMENT_SLOTS = Object.freeze([
  { key: "a1", label: "1st Assessment", exam: "End Term", term: "Term 1" },
  { key: "a2", label: "2nd Assessment", exam: "Mid Term", term: "Term 2" },
  { key: "a3", label: "3rd Assessment", exam: "End Term", term: "Term 2" }
]);

/** @deprecated Use buildAssessmentColumnPlan — kept for callers expecting static slots. */
const ASSESSMENT_COLUMNS = STANDARD_ASSESSMENT_SLOTS;

const EXAM_TYPE_ALIASES = Object.freeze({
  midterm: "Mid Term",
  "mid-term": "Mid Term",
  "mid term": "Mid Term",
  headstart: "Head Start",
  "head start": "Head Start"
});

function normalizeExamType(exam) {
  const s = String(exam || "").trim();
  if (!s) return "End Term";
  return EXAM_TYPE_ALIASES[s.toLowerCase()] || s;
}

function normalizeTerm(term) {
  const s = String(term || "").trim();
  return s || "Term 1";
}

function assessmentLabelFor(examType, slotNum) {
  const known = normalizeExamType(examType);
  const abbrev = {
    "Head Start": "HS",
    "Mid Term": "MT",
    "End Term": "ET"
  }[known] || String(known || "Asmt").replace(/\s+/g, "").slice(0, 4).toUpperCase();
  if (known === "End Term" && slotNum === 1) return `1st Asmt-${abbrev}`;
  if (known === "Mid Term" && slotNum === 2) return `2nd Asmt-${abbrev}`;
  if (known === "End Term" && slotNum === 3) return `3rd Asmt-${abbrev}`;
  if (known === "Head Start") return `1st Asmt-${abbrev}`;
  if (slotNum === 1) return `1st Asmt-${abbrev}`;
  if (slotNum === 2) return `2nd Asmt-${abbrev}`;
  if (slotNum === 3) return `3rd Asmt-${abbrev}`;
  return `${abbrev} Asmt`;
}

function meritRemarkFromPct(pct) {
  const p = Number(pct);
  if (Number.isNaN(p)) return "—";
  if (p >= 75) return "Outstanding";
  if (p >= 65) return "Excellent";
  if (p >= 55) return "Very Good";
  if (p >= 50) return "Good";
  return "Fair";
}

function resolveJoelBatchForAssessment(examType, term) {
  const exam = normalizeExamType(examType);
  const t = normalizeTerm(term);
  const hit = joelOminoBatchList().find(
    (b) => normalizeExamType(b.exam_type || b.exam_session) === exam && normalizeTerm(b.term) === t
  );
  return hit?.batch_number || null;
}

function buildAssessmentColumnPlan(options = {}) {
  const examType = normalizeExamType(options.exam_type || "End Term");
  const term = normalizeTerm(options.term || "Term 1");
  const columns = STANDARD_ASSESSMENT_SLOTS.map((c) => ({ ...c }));

  let primaryKey = columns.find((c) => c.exam === examType && c.term === term)?.key;
  if (!primaryKey) {
    if (term === "Term 1") {
      columns[0] = { key: "a1", label: assessmentLabelFor(examType, 1), exam: examType, term };
      primaryKey = "a1";
    } else if (term === "Term 2") {
      columns[1] = { key: "a2", label: assessmentLabelFor(examType, 2), exam: examType, term };
      primaryKey = "a2";
    } else if (/term\s*3/i.test(term)) {
      columns[2] = { key: "a3", label: assessmentLabelFor(examType, 3), exam: examType, term };
      primaryKey = "a3";
    } else {
      columns[0] = { key: "a1", label: assessmentLabelFor(examType, 1), exam: examType, term };
      primaryKey = "a1";
    }
  }
  return { columns, primaryKey, examType, term };
}



function gradeNum(grade) {

  const m = String(grade || "").match(/(\d+)/);

  return m ? Number(m[1]) : 0;

}



function summativeReportTitle(grade) {

  const g = String(grade || "").toLowerCase();

  const n = gradeNum(grade);

  if (/pp|pre.?primary|play group/i.test(g) || n === 0) {

    return "SCHOOL TERM SUMMATIVE REPORT FOR PRE-PRIMARY EDUCATION";

  }

  if (n >= 1 && n <= 3) return "SCHOOL TERM SUMMATIVE REPORT FOR LOWER PRIMARY EDUCATION";

  if (n >= 4 && n <= 6) return "SCHOOL TERM SUMMATIVE REPORT FOR UPPER PRIMARY EDUCATION";

  return "SCHOOL TERM SUMMATIVE REPORT FOR J.S.S EDUCATION";

}



function cbcRubricFromPct(pct, useEightLevel = false) {

  if (pct == null || Number.isNaN(Number(pct))) return null;

  if (useEightLevel) {

    const b8 = band8FromPct(pct);

    return { score: b8.score, code: b8.code, label: b8.label };

  }

  const p = Number(pct);

  if (p >= 75) return { score: 4, code: "EE", label: "Exceeding Expectation" };

  if (p >= 50) return { score: 3, code: "ME", label: "Meeting Expectation" };

  if (p >= 25) return { score: 2, code: "AE", label: "Approaching Expectation" };

  return { score: 1, code: "BE", label: "Below Expectation" };

}



async function loadLearner(query, learnerId, institutionId) {

  const rows = await query(

    `SELECT l.*, i.institution_name, i.institution_code, i.postal_address, i.county

     FROM learners l JOIN institutions i ON i.id = l.institution_id

     WHERE l.id = ? AND l.institution_id = ? LIMIT 1`,

    [learnerId, institutionId]

  );

  return rows[0] || null;

}



async function loadLearnerMarks(query, learnerId, institutionId, examType, term) {

  return query(

    `SELECT subject, ROUND(COALESCE(marks, percentage), 0) AS marks

     FROM academic_marks

     WHERE learner_id = ? AND institution_id = ? AND exam_type = ? AND term = ?`,

    [learnerId, institutionId, examType, term]

  );

}



function marksRowsToMap(rows) {

  const map = {};

  (rows || []).forEach((m) => {

    const n = m.marks != null ? Number(m.marks) : null;

    map[m.subject] = {

      marks: n,

      pct: n

    };

  });

  return map;

}



async function loadLearnerMarksFromWorkflowBatch(query, institutionId, learnerId, batchNumber) {
  const batchNumberClean = String(batchNumber || "").trim();
  if (!batchNumberClean) return null;
  const batchRows = await query(
    `SELECT id FROM exam_batch_numbers WHERE institution_id = ? AND batch_number = ? LIMIT 1`,
    [institutionId, batchNumberClean]
  ).catch(() => []);
  if (!batchRows.length) return null;
  const rows = await query(
    `SELECT learning_area AS subject, ROUND(marks, 0) AS marks, special_code
     FROM exam_marks_records
     WHERE institution_id = ? AND batch_id = ? AND learner_id = ?
       AND ${sqlMarkFilled()}`,
    [institutionId, batchRows[0].id, learnerId]
  ).catch(() => []);
  if (!rows.length) return null;
  const map = {};
  rows.forEach((m) => {
    const code = String(m.special_code || "").toUpperCase();
    if (isSpecialMarkCode(code)) {
      map[m.subject] = { marks: null, pct: null, code };
      return;
    }
    const n = m.marks != null ? Number(m.marks) : null;
    map[m.subject] = { marks: n, pct: n };
  });
  return map;
}

function marksMapToDisplayMarks(marksMap) {
  const out = {};
  Object.entries(marksMap || {}).forEach(([subject, val]) => {
    if (isSpecialMarkCode(val?.code)) {
      out[subject] = val.code;
      return;
    }
    const raw = val?.marks != null && !Number.isNaN(Number(val.marks)) ? val.marks : val?.pct;
    if (raw == null || Number.isNaN(Number(raw))) return;
    out[subject] = Number(raw);
  });
  return out;
}



function matchSubjectMark(marksMap, la) {

  const marks = Object.keys(marksMap || {});

  const hitKey = marks.find((sub) => {

    if (sub === la) return true;

    const base = la.split(" ")[0];

    return sub.startsWith(base) || la.startsWith(sub.split(" ")[0]);

  });

  if (!hitKey) return null;

  return marksMap[hitKey];

}



function resolveLaAssessment(marksMap, la, grade, useComposite) {

  if (useComposite) {

    const subjectMarks = marksMapToDisplayMarks(marksMap);

    const total = resolveJoelLaDisplayMark(subjectMarks, la, grade);

    if (total == null || total === "") return { score: "", pct: null, code: "—", comment: "—" };

    if (typeof total === "string") return { score: total, pct: null, code: total, comment: total };

    return { score: total, pct: total, code: null, comment: null };

  }

  const hit = matchSubjectMark(marksMap, la);

  if (!hit) return { score: "", pct: null, code: "—", comment: "—" };

  const markVal = hit.marks != null && !Number.isNaN(hit.marks) ? hit.marks : null;

  const pctRaw = hit.pct != null && !Number.isNaN(hit.pct) ? hit.pct : markVal;

  const pct = pctRaw != null ? normalizeDisplayPct(pctRaw) : null;

  return { score: pct != null ? pct : "", pct, code: null, comment: null };

}



function usesCompositeLaLogic(grade, isJoel) {

  if (isJoel) return true;

  const n = joelGradeNum(grade);

  return n >= 7 || n === 2;

}



const { formatEatPrintDate, formatEatPrintTime } = require("../utils/kenyaTime");
const { isBatchScoped } = require("../utils/batchScopeGuard");

function formatPrintDate(date = new Date()) {
  return formatEatPrintDate(date);
}

function formatPrintTime(date = new Date()) {
  return formatEatPrintTime(date);
}



async function buildLearnerExamScript(query, institutionId, learnerId, options = {}) {

  const learner = await loadLearner(query, learnerId, institutionId);

  if (!learner) return { error: "Learner not found", status: 404 };



  const examType = normalizeExamType(options.exam_type || "End Term");

  const term = normalizeTerm(options.term || "Term 1");

  const academicYear = options.academic_year || "2026/2027";

  const batchNumber = String(options.batch_number || "").trim();

  const columnPlan = buildAssessmentColumnPlan({ exam_type: examType, term });

  const assessmentColumns = columnPlan.columns;

  const primaryCol = assessmentColumns.find((c) => c.key === columnPlan.primaryKey) || assessmentColumns[0];

  const las = learningAreasForGrade(learner.grade);

  const gNum = gradeNum(learner.grade);

  const isJoel = String(learner.institution_code || "") === JOEL_OMINO_CODE

    || String(learner.institution_name || "").toLowerCase().includes("joel omino");

  const useEightLevel = isJoel ? gNum >= 7 : gNum === 9;

  const useComposite = usesCompositeLaLogic(learner.grade, isJoel);



  const marksByColumn = {};

  for (const col of assessmentColumns) {
    let map = null;

    if (isJoel || isBatchScoped(batchNumber)) {
      const colBatch = isJoel
        ? resolveJoelBatchForAssessment(col.exam, col.term)
        : (col.key === primaryCol.key ? batchNumber : null);
      if (colBatch) {
        map = await loadLearnerMarksFromWorkflowBatch(query, institutionId, learnerId, colBatch);
      } else {
        map = {};
      }
    } else {
      const rows = await loadLearnerMarks(query, learnerId, institutionId, col.exam, col.term);
      map = marksRowsToMap(rows);
    }

    if (isJoel && map && Object.keys(map).length) {
      const subjectMarks = reconcileJoelCompositeMarksInMap(marksMapToDisplayMarks(map), learner.grade);
      const reconciledMap = {};
      Object.entries(subjectMarks).forEach(([subject, val]) => {
        if (typeof val === "string") {
          reconciledMap[subject] = { marks: null, pct: null, code: val };
        } else {
          reconciledMap[subject] = { marks: val, pct: val };
        }
      });
      map = reconciledMap;
    }

    marksByColumn[col.key] = map || {};
  }



  const learningAreas = las.map((la) => {

    const assessments = assessmentColumns.map((col) => {

      const resolved = resolveLaAssessment(marksByColumn[col.key] || {}, la, learner.grade, useComposite);

      const rubric = resolved.pct != null ? cbcRubricFromPct(resolved.pct, useEightLevel) : null;
      const band8 = resolved.pct != null && useEightLevel ? band8FromPct(resolved.pct) : null;

      return {

        key: col.key,

        label: col.label,

        score: resolved.score,

        pct: resolved.pct ?? "",

        code: rubric?.code ?? resolved.code ?? "—",

        points: band8 ? meritPointsFromBand8(band8.code) : (rubric?.score ?? "—"),

        comment: resolved.pct != null ? meritRemarkFromPct(resolved.pct) : (resolved.comment ?? "—")

      };

    });

    return { learning_area: la, assessments };

  });



  const primaryMarksMap = marksByColumn[primaryCol.key] || {};

  let avg = null;

  let averageBand = "—";



  if (useComposite) {

    const subjectMarks = marksMapToDisplayMarks(primaryMarksMap);

    const joelRow = buildJoelMeritRow(subjectMarks, learner.grade);

    const nums = (joelRow.canonicalTotals || []).filter((v) => typeof v === "number" && !Number.isNaN(v));

    if (nums.length) {

      avg = Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;

      averageBand = useEightLevel ? band8FromPct(avg).code : bandFromPct(avg);

    }

  } else {

    const validPcts = Object.values(primaryMarksMap)

      .map((m) => Number(m.pct))

      .filter((v) => !Number.isNaN(v));

    avg = validPcts.length

      ? Math.round((validPcts.reduce((a, b) => a + b, 0) / validPcts.length) * 10) / 10

      : null;

    averageBand = avg != null ? (useEightLevel ? band8FromPct(avg).code : bandFromPct(avg)) : "—";

  }



  const classTeacher = await resolveClassTeacherForGradeStream(

    query,

    institutionId,

    learner.grade,

    learner.stream

  );



  const printedAt = new Date();

  return {

    header: {

      ministry: "MINISTRY OF EDUCATION",

      department: "STATE DEPARTMENT FOR BASIC EDUCATION",

      title: summativeReportTitle(learner.grade)

    },

    batch_number: batchNumber || options.batch_number || "",

    print_date: formatPrintDate(printedAt),

    print_time: formatPrintTime(printedAt),

    learner: {

      name: learner.full_name,

      school: learner.institution_name,

      grade: learner.grade,

      stream: learner.stream,

      term,

      year: academicYear,

      assessment_no: learner.assessment_number || "",

      assessment_number: learner.assessment_number || "",

      upi: learner.upi_number || "",

      upi_number: learner.upi_number || "",

      lsin: learner.lsin || learner.admission_number || "",

      lin: learner.lsin || learner.admission_number || "",

      facilitator: classTeacher || options.facilitator || "Class Teacher"

    },

    exam: { exam_type: columnPlan.examType, term: columnPlan.term, academic_year: academicYear },

    assessments: assessmentColumns.map((c) => ({ key: c.key, label: c.label })),

    learningAreas,

    averageScore: avg != null ? avg : "—",

    averagePct: avg,

    averageBand,

    institution: {

      name: learner.institution_name,

      motto: isJoel ? "Aspire For Excellence" : "",

      address: isJoel ? "P.O. Box 4286-40100, Kisumu" : learner.postal_address

    },

    rubricKey: [

      { score: 4, code: "EE", label: "Exceeding Expectation" },

      { score: 3, code: "ME", label: "Meeting Expectation" },

      { score: 2, code: "AE", label: "Approaching Expectation" },

      { score: 1, code: "BE", label: "Below Expectation" }

    ],

    band8Key: useEightLevel ? [

      { code: "EE1", range: "90–99", pts: "4.0" },

      { code: "EE2", range: "75–89", pts: "3.5" },

      { code: "ME1", range: "58–74", pts: "3.0" },

      { code: "ME2", range: "41–57", pts: "2.5" },

      { code: "AE1", range: "31–40", pts: "2.0" },

      { code: "AE2", range: "21–30", pts: "1.5" },

      { code: "BE1", range: "11–20", pts: "1.0" },

      { code: "BE2", range: "1–10", pts: "0.5" }

    ] : null

  };

}



module.exports = {

  buildLearnerExamScript,

  summativeReportTitle,

  ASSESSMENT_COLUMNS,

  STANDARD_ASSESSMENT_SLOTS,

  buildAssessmentColumnPlan,
  resolveJoelBatchForAssessment,

  cbcRubricFromPct,

  usesCompositeLaLogic,

  formatPrintDate,

  formatPrintTime

};

