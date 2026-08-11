#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== G8 Pre-Technical batch 56 ==="
$MYSQL -e "
SELECT m.learning_area, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows,
  MIN(m.created_at) first_at, MAX(m.updated_at) last_at
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id AND l.institution_id=3
WHERE m.institution_id=3 AND m.batch_id=56
  AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%')
  AND m.learning_area LIKE '%Pre-Technical%'
GROUP BY m.learning_area;
"

echo "=== Uploaders batch 56 ==="
$MYSQL -e "
SELECT COALESCE(m.entered_by, 0) entered_by, COUNT(*) mark_rows, MIN(created_at) first_at, MAX(updated_at) last_at
FROM exam_marks_records m WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY COALESCE(m.entered_by, 0) ORDER BY mark_rows DESC LIMIT 10;
"

echo "=== Grade summary batch 56 ==="
$MYSQL -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g,
  COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY g ORDER BY g DESC;
"

echo "=== Other ET batches marks ==="
$MYSQL -e "
SELECT b.id, b.batch_number, COUNT(DISTINCT m.learner_id) learners, COUNT(m.id) mark_rows
FROM exam_batch_numbers b
LEFT JOIN exam_marks_records m ON m.batch_id=b.id AND m.institution_id=3
WHERE b.institution_id=3 AND b.batch_number LIKE '%-02-ET-%'
GROUP BY b.id, b.batch_number ORDER BY b.id;
"
