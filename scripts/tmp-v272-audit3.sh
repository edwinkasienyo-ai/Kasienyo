#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== July 25 marks by hour batch 56 ==="
$MYSQL -e "
SELECT DATE_FORMAT(created_at, '%Y-%m-%d %H:00') hr, COUNT(*) mark_rows, COUNT(DISTINCT learner_id) learners
FROM exam_marks_records WHERE institution_id=3 AND batch_id=56 AND created_at >= '2026-07-25'
GROUP BY hr ORDER BY hr;
"

echo "=== July 24 marks by grade ==="
$MYSQL -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g, m.learning_area, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND DATE(m.created_at)='2026-07-24'
GROUP BY g, m.learning_area ORDER BY g, mark_rows DESC;
"
