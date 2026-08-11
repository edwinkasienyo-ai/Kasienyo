#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== 10:00 hour by grade ==="
$MYSQL -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
  AND m.created_at >= '2026-07-25 10:00:00' AND m.created_at < '2026-07-25 11:00:00'
GROUP BY g ORDER BY g DESC;
"

echo "=== 10:00 hour G8 LAs ==="
$MYSQL -e "
SELECT m.learning_area, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
  AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%')
  AND m.created_at >= '2026-07-25 10:00:00' AND m.created_at < '2026-07-25 11:00:00'
GROUP BY m.learning_area ORDER BY learners DESC;
"

echo "=== metadata sample bulk rows ==="
$MYSQL -e "
SELECT m.metadata_json, COUNT(*) c FROM exam_marks_records m
WHERE m.institution_id=3 AND m.batch_id=56 AND m.created_at >= '2026-07-25 11:00:00'
GROUP BY m.metadata_json ORDER BY c DESC LIMIT 5;
"
