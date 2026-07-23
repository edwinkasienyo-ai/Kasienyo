"use strict";
const { query } = require("../src/config/db");

(async () => {
  const inst = await query(
    "SELECT * FROM institutions WHERE id=3 OR institution_code=? LIMIT 1",
    ["042/CS/001"]
  );
  console.log("INST:", JSON.stringify(inst[0], null, 2));

  const learners = await query(
    "SELECT grade, stream, COUNT(*) c FROM learners WHERE institution_id=3 GROUP BY grade, stream ORDER BY grade, stream"
  );
  console.log("LEARNERS_BY_STREAM:", JSON.stringify(learners));

  const totalLearners = await query(
    "SELECT COUNT(*) c FROM learners WHERE institution_id=3"
  );
  console.log("TOTAL_LEARNERS:", totalLearners[0]?.c);

  const batches = await query(
    "SELECT id, batch_number, grade, term, exam_session, status FROM exam_batch_numbers WHERE institution_id=3 ORDER BY grade, exam_session"
  );
  console.log("BATCHES:", JSON.stringify(batches, null, 2));

  const marks = await query(
    `SELECT l.grade, COUNT(DISTINCT l.id) learners, COUNT(*) marks, ROUND(AVG(am.percentage),1) avg_pct,
            ROUND(MAX(am.percentage),1) highest, ROUND(MIN(am.percentage),1) lowest
     FROM academic_marks am JOIN learners l ON l.id=am.learner_id
     WHERE am.institution_id=3 AND am.exam_type='End Term' AND am.term='Term 1'
     GROUP BY l.grade ORDER BY l.grade`
  );
  console.log("END_TERM_T1:", JSON.stringify(marks, null, 2));

  const hs = await query(
    `SELECT l.grade, COUNT(DISTINCT l.id) learners, COUNT(*) marks, ROUND(AVG(am.percentage),1) avg_pct,
            ROUND(MAX(am.percentage),1) highest, ROUND(MIN(am.percentage),1) lowest
     FROM academic_marks am JOIN learners l ON l.id=am.learner_id
     WHERE am.institution_id=3 AND am.exam_type='Head Start'
     GROUP BY l.grade`
  );
  console.log("HEAD_START:", JSON.stringify(hs, null, 2));

  const topG9 = await query(
    `SELECT l.full_name, l.stream, l.admission_number, ROUND(AVG(am.percentage),1) mean_pct, SUM(am.marks) total
     FROM academic_marks am JOIN learners l ON l.id=am.learner_id
     WHERE am.institution_id=3 AND l.grade='Grade 9' AND am.exam_type='End Term' AND am.term='Term 1'
     GROUP BY l.id ORDER BY mean_pct DESC LIMIT 5`
  );
  console.log("TOP_G9_ET:", JSON.stringify(topG9, null, 2));

  const topG9hs = await query(
    `SELECT l.full_name, l.stream, l.admission_number, ROUND(AVG(am.percentage),1) mean_pct, SUM(am.marks) total
     FROM academic_marks am JOIN learners l ON l.id=am.learner_id
     WHERE am.institution_id=3 AND l.grade='Grade 9' AND am.exam_type='Head Start'
     GROUP BY l.id ORDER BY mean_pct DESC LIMIT 5`
  );
  console.log("TOP_G9_HS:", JSON.stringify(topG9hs, null, 2));

  const streams = await query(
    "SELECT COUNT(DISTINCT CONCAT(grade,'|',stream)) c FROM learners WHERE institution_id=3"
  );
  console.log("STREAMS:", streams[0]?.c);

  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
