"use strict";
const { query } = require("../src/config/db");

function bandFromPct(p) {
  const n = Number(p);
  if (n >= 75) return "EE";
  if (n >= 50) return "ME";
  if (n >= 25) return "AE";
  return "BE";
}

(async () => {
  const instId = 3;
  const examType = "End Term";
  const term = "Term 1";

  const learnerMeans = await query(
    `SELECT l.id, l.full_name, l.admission_number, l.grade, l.stream, l.gender,
            ROUND(AVG(am.percentage),1) mean_pct, SUM(am.marks) total, COUNT(*) subject_count
     FROM learners l
     JOIN academic_marks am ON am.learner_id = l.id AND am.institution_id = l.institution_id
     WHERE l.institution_id = ? AND am.exam_type = ? AND am.term = ?
     GROUP BY l.id
     ORDER BY l.grade, mean_pct DESC`,
    [instId, examType, term]
  );

  const byGrade = {};
  learnerMeans.forEach((r) => {
    if (!byGrade[r.grade]) byGrade[r.grade] = [];
    byGrade[r.grade].push(r);
  });

  Object.keys(byGrade).forEach((g) => {
    byGrade[g].forEach((r, i) => { r.grade_pos = i + 1; });
  });

  console.log("GRADE_COUNTS:", Object.fromEntries(Object.entries(byGrade).map(([g, arr]) => [g, arr.length])));

  const schoolMean = learnerMeans.length
    ? Math.round((learnerMeans.reduce((a, r) => a + Number(r.mean_pct), 0) / learnerMeans.length) * 10) / 10
    : 0;
  console.log("SCHOOL_MEAN:", schoolMean);

  const bands = { EE: 0, ME: 0, AE: 0, BE: 0 };
  learnerMeans.forEach((r) => { bands[bandFromPct(r.mean_pct)] += 1; });
  console.log("BANDS:", bands);

  const laMeans = await query(
    `SELECT l.grade, am.subject, ROUND(AVG(am.percentage),1) avg_pct
     FROM academic_marks am JOIN learners l ON l.id=am.learner_id
     WHERE am.institution_id=? AND am.exam_type=? AND am.term=?
     GROUP BY l.grade, am.subject ORDER BY am.subject, l.grade`,
    [instId, examType, term]
  );
  console.log("LA_SAMPLE:", JSON.stringify(laMeans.slice(0, 15)));

  const subjects = [...new Set(laMeans.map((r) => r.subject))];
  console.log("SUBJECTS:", subjects);

  const g9hs = await query(
    `SELECT l.full_name, l.stream, ROUND(AVG(am.percentage),1) mean_pct
     FROM learners l JOIN academic_marks am ON am.learner_id=l.id
     WHERE l.institution_id=3 AND l.grade='Grade 9' AND am.exam_type='Head Start'
     GROUP BY l.id ORDER BY mean_pct DESC LIMIT 3`,
    []
  );
  console.log("G9_HS_TOP:", g9hs);

  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
