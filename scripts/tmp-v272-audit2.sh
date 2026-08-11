#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== Marks by created_at date (batch 56) ==="
$MYSQL -e "
SELECT DATE(created_at) d, COUNT(*) mark_rows, COUNT(DISTINCT learner_id) learners
FROM exam_marks_records WHERE institution_id=3 AND batch_id=56
GROUP BY DATE(created_at) ORDER BY d;
"

echo "=== G8 marks by LA and date ==="
$MYSQL -e "
SELECT m.learning_area, DATE(m.created_at) d, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id AND l.institution_id=3
WHERE m.institution_id=3 AND m.batch_id=56 AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%')
GROUP BY m.learning_area, DATE(m.created_at)
ORDER BY m.learning_area, d;
"

echo "=== Bulk import window 2026-07-25 11:00-11:15 by grade ==="
$MYSQL -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g, m.learning_area,
  COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
  AND m.created_at >= '2026-07-25 11:00:00' AND m.created_at < '2026-07-25 11:15:00'
GROUP BY g, m.learning_area
ORDER BY g DESC, learners DESC;
"
