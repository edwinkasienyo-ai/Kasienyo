#!/bin/sh
set -eu
APP=imis_app
BATCH="26-27-02-ET-SEL-001"
CSV="/app/scripts/data/whole-school-marks-26-27-02-MT-ALL-001.csv"

echo "=== CSV reconcile ET-SEL ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/reconcile-csv-marks-joel.js --batch "$BATCH" --csv "$CSV" 2>&1 | tail -20

echo "=== Moderation rebuild ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/vps-g9-process-moderation-batch56.js 2>&1 | tail -10

PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
echo "=== Counts ==="
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COUNT(DISTINCT learner_id) learners, COUNT(*) mark_rows FROM exam_marks_records WHERE institution_id=3 AND batch_id=56;
SELECT COALESCE(NULLIF(TRIM(l.form_name),''), l.grade) g, COUNT(DISTINCT m.learner_id) l, COUNT(*) r
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 GROUP BY g ORDER BY g DESC;
SELECT id, grade, status, JSON_LENGTH(JSON_EXTRACT(marks_json,'$.entries')) ent
FROM exam_moderation_batches WHERE institution_id=3 AND batch_id=56;
"
