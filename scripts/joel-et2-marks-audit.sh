#!/bin/sh
# Joel Omino (institution_id=3) End Term 2 marks audit — manual + uploaded marks in DB.
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system -e"

echo "=== ET-SEL batch #56 (26-27-02-ET-SEL-001) — marks by learner register grade ==="
$MYSQL "
SELECT COALESCE(NULLIF(TRIM(l.form_name), ''), NULLIF(TRIM(l.grade), ''), '—') AS register_grade,
       COUNT(DISTINCT m.learner_id) AS learners_with_marks,
       COUNT(*) AS mark_rows,
       COUNT(DISTINCT m.learning_area) AS learning_areas
FROM exam_marks_records m
JOIN learners l ON l.id = m.learner_id AND l.institution_id = 3
WHERE m.batch_id = 56 AND m.institution_id = 3
GROUP BY COALESCE(NULLIF(TRIM(l.form_name), ''), NULLIF(TRIM(l.grade), ''), '—')
ORDER BY register_grade DESC;
"

echo ""
echo "=== ET-SEL batch #56 — marks by stream (Grade 8 learners only) ==="
$MYSQL "
SELECT COALESCE(l.stream, '—') AS stream,
       COUNT(DISTINCT m.learner_id) AS learners,
       COUNT(*) AS mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id = m.learner_id AND l.institution_id = 3
WHERE m.batch_id = 56 AND m.institution_id = 3
  AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%')
GROUP BY COALESCE(l.stream, '—')
ORDER BY stream;
"

echo ""
echo "=== ET-SEL batch #56 — source breakdown (manual vs upload if column exists) ==="
$MYSQL "
SELECT COALESCE(m.entry_source, m.source, 'unknown') AS entry_source,
       COUNT(*) AS mark_rows
FROM exam_marks_records m
WHERE m.batch_id = 56 AND m.institution_id = 3
GROUP BY COALESCE(m.entry_source, m.source, 'unknown');
" 2>/dev/null || echo "(entry_source column not present — all marks counted above)"

echo ""
echo "=== MT-ALL batch #51 (26-27-02-MT-ALL-001) — marks by grade G9→G1 ==="
$MYSQL "
SELECT COALESCE(NULLIF(TRIM(l.form_name), ''), NULLIF(TRIM(l.grade), ''), '—') AS register_grade,
       COUNT(DISTINCT m.learner_id) AS learners,
       COUNT(*) AS mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id = m.learner_id AND l.institution_id = 3
WHERE m.batch_id = 51 AND m.institution_id = 3
GROUP BY COALESCE(NULLIF(TRIM(l.form_name), ''), NULLIF(TRIM(l.grade), ''), '—')
ORDER BY register_grade DESC;
"

echo ""
echo "=== Batch #56 — register grade vs admission number pattern (G8 misfiled as G9?) ==="
$MYSQL "
SELECT l.id, l.admission_number,
       COALESCE(l.form_name, l.grade) AS register_grade,
       l.stream,
       COUNT(m.id) AS mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id = m.learner_id AND l.institution_id = 3
WHERE m.batch_id = 56 AND m.institution_id = 3
  AND l.admission_number REGEXP '/G8/'
GROUP BY l.id, l.admission_number, COALESCE(l.form_name, l.grade), l.stream
LIMIT 20;
"

echo ""
echo "=== All active ET Term 2 batches — summary ==="
$MYSQL "
SELECT b.id, b.batch_number, b.status,
       COUNT(DISTINCT m.learner_id) AS learners,
       COUNT(m.id) AS mark_rows
FROM exam_batch_numbers b
LEFT JOIN exam_marks_records m ON m.batch_id = b.id AND m.institution_id = 3
WHERE b.institution_id = 3 AND b.batch_number LIKE '%-02-ET-%'
GROUP BY b.id, b.batch_number, b.status
ORDER BY b.id;
"
