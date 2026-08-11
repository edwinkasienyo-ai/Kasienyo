#!/bin/sh
set -eu
APP=imis_app
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 "$APP" \
  node scripts/audit-joel-composite-full.js --dry-run --batch-id=56 2>&1 | tail -30

echo "=== Daniel Philips PP1/PP2 ==="
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT m.learning_area, m.marks FROM exam_marks_records m
JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.full_name LIKE '%Daniel%Philip%'
ORDER BY m.learning_area;
"
