#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "Before:"
$MYSQL -N -e "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;"

echo "Deleting CSV reconcile marks..."
$MYSQL -e "
DELETE FROM exam_marks_records
WHERE institution_id=3 AND batch_id=56
  AND JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) = 'reconcile-csv-marks-joel';
"

echo "After:"
$MYSQL -N -e "SELECT COUNT(*) FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;"
$MYSQL -e "
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g, COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56
GROUP BY g ORDER BY g DESC;
"

echo "G8 Pre-Technical remaining:"
$MYSQL -N -e "
SELECT COUNT(*) FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND m.learning_area LIKE '%Pre-Technical%'
  AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%');
"

echo "Clear moderation for batch 56"
$MYSQL -e "DELETE FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56;"
