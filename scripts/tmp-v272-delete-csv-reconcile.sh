#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
MYSQL="docker exec imis_db mysql -uroot -p$PW iims_school_system"

echo "=== Count CSV reconcile marks to delete ==="
$MYSQL -e "
SELECT COUNT(*) mark_rows, COUNT(DISTINCT learner_id) learners
FROM exam_marks_records
WHERE institution_id=3 AND batch_id=56
  AND JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) = 'reconcile-csv-marks-joel';
"

echo "=== Remaining after delete (preview) ==="
$MYSQL -e "
SELECT COUNT(*) mark_rows FROM exam_marks_records
WHERE institution_id=3 AND batch_id=56
  AND (JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) IS NULL
       OR JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) != 'reconcile-csv-marks-joel');
"

if [ "${1:-}" = "--apply" ]; then
  echo "=== DELETING CSV reconcile marks ==="
  $MYSQL -e "
  DELETE FROM exam_marks_records
  WHERE institution_id=3 AND batch_id=56
    AND JSON_UNQUOTE(JSON_EXTRACT(metadata_json, '$.source')) = 'reconcile-csv-marks-joel';
  "
  echo "=== Post-delete totals ==="
  $MYSQL -e "
  SELECT COUNT(DISTINCT learner_id) learners, COUNT(*) mark_rows
  FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;
  "
  echo "=== G8 Pre-Technical remaining ==="
  $MYSQL -e "
  SELECT COUNT(*) c FROM exam_marks_records m
  JOIN learners l ON l.id=m.learner_id
  WHERE m.institution_id=3 AND m.batch_id=56
    AND m.learning_area LIKE '%Pre-Technical%'
    AND (l.form_name LIKE '%8%' OR l.grade LIKE '%8%');
  "
fi
