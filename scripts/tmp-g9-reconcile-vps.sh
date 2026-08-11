#!/bin/sh
set -eu
APP=imis_app
PDF=/tmp/marks-grade9.pdf

echo "=== Upload reconcile script ==="
docker cp /tmp/reconcile-g9-et-sel-authoritative.js "$APP:/app/scripts/"
docker cp /tmp/import-g9-from-whole-school-pdf.js "$APP:/app/scripts/"
docker cp /tmp/import-joel-handwritten-marks-batch83.js "$APP:/app/scripts/"
docker cp /tmp/vps-g9-process-moderation-batch56.js "$APP:/app/scripts/"
test -f /tmp/marks-grade9.pdf && docker cp /tmp/marks-grade9.pdf "$APP:/tmp/marks-grade9.pdf"
for f in /tmp/joel-handwritten*.json; do
  test -f "$f" && docker cp "$f" "$APP:/app/scripts/data/$(basename "$f")"
done
test -f /tmp/joel-handwritten-marks-batch83-wave9-images.json && \
  docker cp /tmp/joel-handwritten-marks-batch83-wave9-images.json "$APP:/app/scripts/data/"

echo "=== G9 authoritative reconcile ==="
docker exec -w /app -e JOEL_OMINO_INSTITUTION_ID=3 -e IMIS_SYSTEM_USER_ID=1 "$APP" \
  node scripts/reconcile-g9-et-sel-authoritative.js --pdf=/tmp/marks-grade9.pdf 2>&1 | tail -40

echo "=== Verify ==="
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -e "
SELECT COUNT(DISTINCT m.learner_id) learners, COUNT(*) mark_rows
FROM exam_marks_records m JOIN learners l ON l.id=m.learner_id
WHERE m.institution_id=3 AND m.batch_id=56 AND l.grade='Grade 9';
SELECT COUNT(*) active_g9 FROM learners WHERE institution_id=3 AND grade='Grade 9' AND status='Active';
"
