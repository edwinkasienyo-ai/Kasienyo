#!/bin/sh
set -eu
APP=imis_app
# Kill stuck full-school import if any
docker exec "$APP" pkill -f "reconcile-g9-et-sel" 2>/dev/null || true
docker exec "$APP" pkill -f "import-joel-handwritten" 2>/dev/null || true
sleep 2

docker cp /tmp/reconcile-g9-et-sel-authoritative.js "$APP:/app/scripts/"
docker cp /tmp/import-g9-from-whole-school-pdf.js "$APP:/app/scripts/"
docker cp /tmp/import-joel-handwritten-marks-batch83.js "$APP:/app/scripts/"
docker cp /tmp/vps-g9-process-moderation-batch56.js "$APP:/app/scripts/"
docker cp /tmp/marks-grade9.pdf "$APP:/tmp/marks-grade9.pdf"

echo "=== Fast G9 reconcile (PDF + photo G9 only) ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/reconcile-g9-et-sel-authoritative.js --pdf=/tmp/marks-grade9.pdf 2>&1 | tail -35

PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9';
"
